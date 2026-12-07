/**
 * The store's stock: what is running low, at one location or across them all,
 * and setting or adjusting what a variant has available at a location.
 */

import { defineEndpoint, type Expression } from "initiative-plugin-sdk/manifest";

import { COUNT_OUT, ID_OUT, LIMIT_IN, LOCATION, many, out, param, PRODUCT, STOCK_IDENTITY, text, UNAVAILABLE, VARIANT } from "../vocabulary.js";
import { graphql, isId, limit, needs, NEEDS_ID, NEW_KEY, PER_ACTOR, PUBLIC_READ, PUBLIC_WRITE, tail, WRITE_ERRORS, SHOPIFY_ERRORS } from "./support.js";

/** Whether the call names one location. */
const HERE = `$exists(params.location_id) and ${isId("location_id", "Location")}`;

/**
 * Whether the call names a location, and the threshold below which a variant
 * is low (5 when not given), bound for the expressions below: a path inside a
 * variant's node reads the node, not the call.
 */
const BOUND = `$here := ${HERE}; $below := $exists(params.below) ? params.below : 5`;

/** What a variant node has available: at the location named, or in all. */
const AVAILABLE = `($here ? inventoryItem.inventoryLevel.quantities[name = "available"].quantity : inventoryQuantity)`;

/**
 * Variants are read lowest stock first, a hundred a page, and the pages stop
 * once one ends at or above the threshold: every variant after it has more.
 */
export const lowStock = defineEndpoint({
  direction: "read",
  label: text("Running low", "Wird knapp", "Quedan pocas", "Bientôt épuisé"),
  description: text(
    "Variants of active products with less available than a threshold, at one location or across all, lowest first. Only stock the store tracks counts.",
    "Varianten aktiver Produkte mit weniger Bestand als eine Schwelle, an einem Standort oder über alle, die knappsten zuerst. Nur Bestand, den der Shop verfolgt, zählt.",
    "Variantes de productos activos con menos disponible que un umbral, en una ubicación o en todas, las más escasas primero. Solo cuenta el inventario que la tienda controla.",
    "Variantes de produits actifs dont le disponible est sous un seuil, à un emplacement ou sur tous, les plus basses d'abord. Seul compte le stock que la boutique suit."
  ),
  group: "stock",
  ...PUBLIC_READ,
  cache_ttl_seconds: 300,
  params: {
    ...LOCATION,
    below: param("int", text("Fewer than", "Weniger als", "Menos de", "Moins de")),
    ...LIMIT_IN,
  },
  returns: {
    variant_ids: many(ID_OUT(text("Variant", "Variante", "Variante", "Variante"))),
    products: many(out("string", { label: text("Product", "Produkt", "Producto", "Produit") })),
    variants: many(out("string", { label: text("Variant", "Variante", "Variante", "Variante") })),
    skus: many(out("string", { label: text("SKU", "SKU", "SKU", "SKU") })),
    available: many(out("int", { label: text("Available", "Verfügbar", "Disponible", "Disponible") })),
    ...COUNT_OUT,
    ...UNAVAILABLE,
  },
  request: graphql(
    `query ($q: String, $sort: ProductVariantSortKeys!, $here: Boolean!, $loc: ID!, $after: String) {
       productVariants(first: 100, after: $after, query: $q, sortKey: $sort) {
         pageInfo { hasNextPage endCursor }
         nodes {
           id title sku inventoryQuantity
           product { title status }
           inventoryItem {
             tracked
             inventoryLevel(locationId: $loc) @include(if: $here) { quantities(names: ["available"]) { name quantity } }
           }
         }
       }
     }`,
    // Without a location the level is not asked for, and $loc names none.
    `(
      $here := ${HERE};
      {
        "here": $here,
        "loc": $here ? params.location_id : "gid://shopify/Location/0",
        "q": $here ? "location_id:" & ${tail("params.location_id")} : null,
        "sort": $here ? "INVENTORY_LEVELS_AVAILABLE" : "INVENTORY_QUANTITY"
      }
    )`,
    {
      paging: {
        kind: "cursor",
        variable: "after",
        next: "response.body.data.productVariants.pageInfo.endCursor",
        more: `(
          ${BOUND};
          $page := response.body.data.productVariants;
          $last := $page.nodes[-1].${AVAILABLE};
          $page.pageInfo.hasNextPage = true and ($type($last) != "number" or $last < $below)
        )`,
        items: "[response.body.data.productVariants.nodes]",
        max_pages: 10,
        on_limit: "truncate",
      },
    }
  ),
  ...needs(SHOPIFY_ERRORS, [`$exists(params.location_id) and $not(${isId("location_id", "Location")})`, "location-required"]),
  map: `(
    ${BOUND};
    $most := ${limit(100, 25)};
    $low := response.body[
      $type($) = "object" and inventoryItem.tracked = true and product.status = "ACTIVE"
      and $type(${AVAILABLE}) = "number" and ${AVAILABLE} < $below
    ];
    $rows := $filter($sort($low, function($l, $r) { $l.${AVAILABLE} > $r.${AVAILABLE} }), function($v, $i) { $i < $most });
    {
      "variant_ids": [$rows.id],
      "products": [$rows.product.title],
      "variants": [$rows.($type(title) = "string" ? title : "")],
      "skus": [$rows.($type(sku) = "string" ? sku : "")],
      "available": [$rows.${AVAILABLE}],
      "count": $count($rows)
    }
  )`,
});

/** Where a stock write lands, and what is available there after it. */
const STOCK_OUT = {
  inventory_item_id: ID_OUT(text("Inventory item", "Inventarartikel", "Artículo de inventario", "Article d'inventaire")),
  location_id: ID_OUT(text("Location", "Standort", "Ubicación", "Emplacement")),
  available: out("int", { label: text("Available after", "Danach verfügbar", "Disponible después", "Disponible après") }),
};

const STOCK_PARAMS = {
  product_id: { ...PRODUCT.product_id },
  variant_id: { ...VARIANT.variant_id, required: true },
  location_id: { ...LOCATION.location_id, required: true },
};

/** The variant's inventory item, read first: stock is kept on it. */
const ITEM_STEP = {
  name: "item",
  request: graphql(
    `query ($id: ID!) { productVariant(id: $id) { inventoryItem { id } } }`,
    `{"id": params.variant_id}`,
    { connection: PER_ACTOR }
  ),
};

/**
 * One of Shopify's stock mutations on the variant's item at the location, of
 * what is available, under a fresh idempotency key. `entry` is the rest of
 * the one entry it changes; `changeFromQuantity` is null, so the write does
 * not compare what it changes with a count read before.
 */
function stockWrite(mutation: string, input: string, list: string, entry: Expression, more: Expression) {
  return {
    steps: [
      ITEM_STEP,
      {
        name: "change",
        request: graphql(
          `mutation ($input: ${input}!, $key: String!) {
             ${mutation}(input: $input) @idempotent(key: $key) {
               inventoryAdjustmentGroup { changes { name quantityAfterChange } }
               userErrors { field message code }
             }
           }`,
          `{
            "key": ${NEW_KEY},
            "input": $merge([{"name": "available"}, ${more}, {"${list}": [$merge([{
              "inventoryItemId": steps.item.body.data.productVariant.inventoryItem.id,
              "locationId": params.location_id
            }, ${entry}, {"changeFromQuantity": null}])]}])
          }`,
          { connection: PER_ACTOR }
        ),
      },
    ],
    ...needs(
      WRITE_ERRORS,
      NEEDS_ID("variant_id", "ProductVariant", "variant-required"),
      NEEDS_ID("location_id", "Location", "location-required"),
      [`$exists(response.body.data.productVariant) and $not($boolean(response.body.data.productVariant))`, "variant-not-found"]
    ),
    map: `{
      "inventory_item_id": steps.item.body.data.productVariant.inventoryItem.id,
      "location_id": params.location_id,
      "available": response.body.data.${mutation}.inventoryAdjustmentGroup.changes[name = "available"].quantityAfterChange
    }`,
  };
}

export const setStock = defineEndpoint({
  direction: "write",
  label: text("Set stock", "Bestand setzen", "Fijar inventario", "Fixer le stock"),
  description: text(
    "Sets how many of a variant are available at a location, as a correction.",
    "Setzt, wie viele einer Variante an einem Standort verfügbar sind, als Korrektur.",
    "Fija cuántas unidades de una variante hay disponibles en una ubicación, como corrección.",
    "Fixe combien d'une variante sont disponibles à un emplacement, comme correction."
  ),
  group: "stock",
  ...PUBLIC_WRITE,
  params: {
    ...STOCK_PARAMS,
    quantity: param("int", text("Available", "Verfügbar", "Disponible", "Disponible"), { required: true }),
  },
  returns: STOCK_OUT,
  identity: STOCK_IDENTITY,
  ...stockWrite("inventorySetQuantities", "InventorySetQuantitiesInput", "quantities", `{"quantity": params.quantity}`, `{"reason": "correction"}`),
});

/** Why stock moved, as Shopify records it. */
const REASONS = ["correction", "received", "restock", "damaged", "shrinkage", "promotion", "other"];

export const adjustStock = defineEndpoint({
  direction: "write",
  label: text("Adjust stock", "Bestand anpassen", "Ajustar inventario", "Ajuster le stock"),
  description: text(
    "Adds to or takes from what a variant has available at a location, with the reason Shopify records.",
    "Erhöht oder verringert den verfügbaren Bestand einer Variante an einem Standort, mit dem Grund, den Shopify festhält.",
    "Suma o resta a lo disponible de una variante en una ubicación, con el motivo que registra Shopify.",
    "Ajoute ou retire au disponible d'une variante à un emplacement, avec la raison que Shopify enregistre."
  ),
  group: "stock",
  ...PUBLIC_WRITE,
  params: {
    ...STOCK_PARAMS,
    change: param("int", text("Change by", "Ändern um", "Cambiar en", "Modifier de"), { required: true }),
    reason: param("select", text("Reason", "Grund", "Motivo", "Raison"), { options: REASONS }),
  },
  returns: STOCK_OUT,
  identity: STOCK_IDENTITY,
  ...stockWrite(
    "inventoryAdjustQuantities",
    "InventoryAdjustQuantitiesInput",
    "changes",
    `{"delta": params.change}`,
    `{"reason": params.reason in ${JSON.stringify(REASONS)} ? params.reason : "correction"}`
  ),
});
