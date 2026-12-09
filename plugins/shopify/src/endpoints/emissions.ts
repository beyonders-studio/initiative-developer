/**
 * The announcements: the declaration a subscriber reads before any arrives,
 * and which of Shopify's webhooks become each. Initiative reads the webhook's
 * `headers` (names in lowercase) and `payload`, Shopify's REST shape of what
 * changed. An order's announcement carries its number, total, state and items,
 * never its customer.
 */

import { defineEndpoint, type EmittedEndpoint, type Expression } from "initiative-plugin-sdk/manifest";

import { REFRESH_ORDER, RETURN_REQUESTED, topic } from "../linking.js";
import {
  EMIT,
  FULFILMENT_LABEL,
  many,
  ORDER_IDENTITY,
  out,
  PAYMENT_LABEL,
  PRODUCT_IDENTITY,
  STOCK_IDENTITY,
  text,
} from "../vocabulary.js";
import { gid, TEXT } from "./support.js";

const ORDER_SUBJECT = {
  order_id: out("string"),
  name: out("string", { label: text("Order number", "Bestellnummer", "Número de pedido", "Numéro de commande") }),
  total: out("string", { label: text("Total", "Summe", "Total", "Total") }),
  currency: out("string", { label: text("Currency", "Währung", "Moneda", "Devise") }),
  payment: out("string", { label: PAYMENT_LABEL }),
  fulfilment: out("string", { label: FULFILMENT_LABEL }),
  placed_at: out("datetime", { label: text("Placed", "Aufgegeben", "Realizado", "Passée") }),
  test: out("bool", { label: text("Test order", "Testbestellung", "Pedido de prueba", "Commande de test") }),
  items: many(out("string", { label: text("Items", "Artikel", "Artículos", "Articles") })),
  quantities: many(out("int", { label: text("Quantities", "Mengen", "Cantidades", "Quantités") })),
  skus: many(out("string", { label: text("SKUs", "SKUs", "SKU", "SKU") })),
};

const PRODUCT_SUBJECT = {
  product_id: out("string"),
  title: out("string", { label: text("Title", "Titel", "Título", "Titre") }),
  product_type: out("string", { label: text("Product type", "Produkttyp", "Tipo de producto", "Type de produit") }),
  vendor: out("string", { label: text("Vendor", "Hersteller", "Proveedor", "Fournisseur") }),
  status: out("string", { label: text("Status", "Status", "Estado", "Statut") }),
  tags: many(out("string", { label: text("Tags", "Tags", "Etiquetas", "Étiquettes") })),
};

interface Announcement {
  declaration: EmittedEndpoint<object>;
  /** Which webhooks it announces. */
  when: Expression;
  /** Its payload. */
  map: Expression;
  /** What the same webhooks change of the links tasks hold, when they change any. */
  write?: Expression;
}

/** An order webhook, which carries the whole order. */
const orderEvent = (shopifyTopic: string) => ({
  when: `${topic(shopifyTopic)} and $type(payload.admin_graphql_api_id) = "string"`,
  map: `(
    ${TEXT};
    $items := payload.line_items[$type($) = "object"];
    {
      "order_id": payload.admin_graphql_api_id,
      "name": $text(payload.name),
      "total": $text(payload.current_total_price),
      "currency": $text(payload.currency),
      "payment": $text(payload.financial_status),
      "fulfilment": $type(payload.fulfillment_status) = "string" ? payload.fulfillment_status : "unfulfilled",
      "placed_at": $text(payload.created_at),
      "test": payload.test = true,
      "items": [$items.($type(title) = "string" ? title : "")],
      "quantities": [$items.($type(quantity) = "number" ? quantity : 0)],
      "skus": [$items.($type(sku) = "string" ? sku : "")]
    }
  )`,
  write: REFRESH_ORDER,
});

/** A product webhook, which carries the whole product. */
const productEvent = (shopifyTopic: string) => ({
  when: `${topic(shopifyTopic)} and $type(payload.admin_graphql_api_id) = "string"`,
  map: `(
    ${TEXT};
    {
      "product_id": payload.admin_graphql_api_id,
      "title": $text(payload.title),
      "product_type": $text(payload.product_type),
      "vendor": $text(payload.vendor),
      "status": $text(payload.status),
      "tags": $type(payload.tags) = "string" and payload.tags != "" ? [$split(payload.tags, ",").$trim($)] : []
    }
  )`,
});

/** An order announcement's declaration. */
const orderDeclaration = (label: ReturnType<typeof text>, description: ReturnType<typeof text>) =>
  defineEndpoint({ direction: "emit", label, description, group: "orders", returns: ORDER_SUBJECT, identity: ORDER_IDENTITY });

/** A product announcement's declaration. */
const productDeclaration = (label: ReturnType<typeof text>, description: ReturnType<typeof text>) =>
  defineEndpoint({ direction: "emit", label, description, group: "catalog", returns: PRODUCT_SUBJECT, identity: PRODUCT_IDENTITY });

export const ANNOUNCEMENTS = {
  [EMIT.orderPlaced]: {
    ...orderEvent("orders/create"),
    declaration: orderDeclaration(
      text("An order was placed", "Eine Bestellung wurde aufgegeben", "Se realizó un pedido", "Une commande a été passée"),
      text(
        "When the store takes a new order, from any sales channel.",
        "Wenn der Shop eine neue Bestellung erhält, aus jedem Verkaufskanal.",
        "Cuando la tienda recibe un pedido nuevo, desde cualquier canal de venta.",
        "Quand la boutique reçoit une nouvelle commande, depuis n'importe quel canal de vente."
      )
    ),
  },
  // Any change to an order: its items, payment, fulfilment, notes or tags.
  [EMIT.orderUpdated]: {
    ...orderEvent("orders/updated"),
    declaration: orderDeclaration(
      text("An order changed", "Eine Bestellung wurde geändert", "Cambió un pedido", "Une commande a changé"),
      text(
        "When anything about an order changes: its items, payment, fulfilment, notes or tags.",
        "Wenn sich etwas an einer Bestellung ändert: Artikel, Zahlung, Versand, Notizen oder Tags.",
        "Cuando cambia algo de un pedido: sus artículos, el pago, la preparación, las notas o las etiquetas.",
        "Quand quelque chose change dans une commande : ses articles, le paiement, le traitement, les notes ou les étiquettes."
      )
    ),
  },
  [EMIT.orderPaid]: {
    ...orderEvent("orders/paid"),
    declaration: orderDeclaration(
      text("An order was paid", "Eine Bestellung wurde bezahlt", "Se pagó un pedido", "Une commande a été payée"),
      text(
        "When an order is paid in full.",
        "Wenn eine Bestellung vollständig bezahlt ist.",
        "Cuando un pedido se paga por completo.",
        "Quand une commande est payée en entier."
      )
    ),
  },
  [EMIT.orderFulfilled]: {
    ...orderEvent("orders/fulfilled"),
    declaration: orderDeclaration(
      text("An order was fulfilled", "Eine Bestellung wurde versendet", "Se preparó un pedido", "Une commande a été traitée"),
      text(
        "When every item of an order has been fulfilled.",
        "Wenn alle Artikel einer Bestellung versendet sind.",
        "Cuando todos los artículos de un pedido están preparados.",
        "Quand tous les articles d'une commande ont été traités."
      )
    ),
  },
  [EMIT.orderCancelled]: {
    ...orderEvent("orders/cancelled"),
    declaration: orderDeclaration(
      text("An order was cancelled", "Eine Bestellung wurde storniert", "Se canceló un pedido", "Une commande a été annulée"),
      text(
        "When an order is cancelled.",
        "Wenn eine Bestellung storniert wird.",
        "Cuando se cancela un pedido.",
        "Quand une commande est annulée."
      )
    ),
  },
  // Shopify's refund webhook names the order by its number alone; the order's
  // own webhook, which follows, brings its links up to date.
  [EMIT.orderRefunded]: {
    when: `${topic("refunds/create")} and $type(payload.order_id) = "number"`,
    map: `(
      ${TEXT};
      $items := payload.refund_line_items[$type($) = "object"];
      {
        "order_id": ${gid("Order", "payload.order_id")},
        "refund_id": $text(payload.admin_graphql_api_id),
        "refunded_at": $text(payload.created_at),
        "items": [$items.($type(line_item.title) = "string" ? line_item.title : "")],
        "quantities": [$items.($type(quantity) = "number" ? quantity : 0)],
        "skus": [$items.($type(line_item.sku) = "string" ? line_item.sku : "")]
      }
    )`,
    declaration: defineEndpoint({
      direction: "emit",
      label: text("An order was refunded", "Eine Bestellung wurde erstattet", "Se reembolsó un pedido", "Une commande a été remboursée"),
      description: text(
        "When some or all of an order is refunded, with the items refunded.",
        "Wenn eine Bestellung ganz oder teilweise erstattet wird, mit den erstatteten Artikeln.",
        "Cuando se reembolsa un pedido en todo o en parte, con los artículos reembolsados.",
        "Quand une commande est remboursée en tout ou en partie, avec les articles remboursés."
      ),
      group: "orders",
      returns: {
        order_id: out("string"),
        refund_id: out("string"),
        refunded_at: out("datetime", { label: text("Refunded", "Erstattet", "Reembolsado", "Remboursé") }),
        items: ORDER_SUBJECT.items,
        quantities: ORDER_SUBJECT.quantities,
        skus: ORDER_SUBJECT.skus,
      },
      identity: ORDER_IDENTITY,
    }),
  },
  [EMIT.returnRequested]: {
    when: `${topic("returns/request")} and $type(payload.order.admin_graphql_api_id) = "string"`,
    map: `(
      ${TEXT};
      {"order_id": payload.order.admin_graphql_api_id, "return_id": $text(payload.admin_graphql_api_id)}
    )`,
    write: RETURN_REQUESTED,
    declaration: defineEndpoint({
      direction: "emit",
      label: text("A return was requested", "Eine Rücksendung wurde angefragt", "Se solicitó una devolución", "Un retour a été demandé"),
      description: text(
        "When a customer asks to return items of an order.",
        "Wenn jemand Artikel einer Bestellung zurücksenden möchte.",
        "Cuando un cliente pide devolver artículos de un pedido.",
        "Quand un client demande à retourner des articles d'une commande."
      ),
      group: "orders",
      returns: { order_id: out("string"), return_id: out("string") },
      identity: ORDER_IDENTITY,
    }),
  },
  [EMIT.productCreated]: {
    ...productEvent("products/create"),
    declaration: productDeclaration(
      text("A product was created", "Ein Produkt wurde angelegt", "Se creó un producto", "Un produit a été créé"),
      text(
        "When a product is added to the store.",
        "Wenn dem Shop ein Produkt hinzugefügt wird.",
        "Cuando se añade un producto a la tienda.",
        "Quand un produit est ajouté à la boutique."
      )
    ),
  },
  [EMIT.productChanged]: {
    ...productEvent("products/update"),
    declaration: productDeclaration(
      text("A product changed", "Ein Produkt wurde geändert", "Cambió un producto", "Un produit a changé"),
      text(
        "When a product, or one of its variants, changes.",
        "Wenn sich ein Produkt oder eine seiner Varianten ändert.",
        "Cuando cambia un producto o una de sus variantes.",
        "Quand un produit, ou l'une de ses variantes, change."
      )
    ),
  },
  [EMIT.productDeleted]: {
    when: `${topic("products/delete")} and $type(payload.id) = "number"`,
    map: `{"product_id": ${gid("Product", "payload.id")}}`,
    declaration: defineEndpoint({
      direction: "emit",
      label: text("A product was deleted", "Ein Produkt wurde gelöscht", "Se eliminó un producto", "Un produit a été supprimé"),
      description: text(
        "When a product is deleted from the store. Shopify says only which product it was.",
        "Wenn ein Produkt aus dem Shop gelöscht wird. Shopify nennt nur, welches Produkt es war.",
        "Cuando se elimina un producto de la tienda. Shopify solo dice qué producto era.",
        "Quand un produit est supprimé de la boutique. Shopify dit seulement de quel produit il s'agit."
      ),
      group: "catalog",
      returns: { product_id: out("string") },
      identity: PRODUCT_IDENTITY,
    }),
  },
  // The level's own id names its item: `gid://shopify/InventoryLevel/<location>?inventory_item_id=<item>`.
  // The item's number is read from it, as its own field may be too long for
  // Initiative to write exactly.
  [EMIT.stockChanged]: {
    when: `${topic("inventory_levels/update")} and $type(payload.location_id) = "number" and $type(payload.admin_graphql_api_id) = "string"`,
    map: `(
      $item := $substringAfter(payload.admin_graphql_api_id, "inventory_item_id=");
      {
        "inventory_item_id": $contains($item, /^[0-9]+$/) ? "gid://shopify/InventoryItem/" & $item,
        "location_id": ${gid("Location", "payload.location_id")},
        "available": $type(payload.available) = "number" ? payload.available : null,
        "changed_at": $type(payload.updated_at) = "string" ? payload.updated_at : null
      }
    )`,
    declaration: defineEndpoint({
      direction: "emit",
      label: text("Stock changed", "Bestand geändert", "Cambió el inventario", "Le stock a changé"),
      description: text(
        "When what an item has available at a location changes.",
        "Wenn sich der verfügbare Bestand eines Artikels an einem Standort ändert.",
        "Cuando cambia lo disponible de un artículo en una ubicación.",
        "Quand le disponible d'un article à un emplacement change."
      ),
      group: "stock",
      returns: {
        inventory_item_id: out("string"),
        location_id: out("string"),
        available: out("int", { label: text("Available", "Verfügbar", "Disponible", "Disponible") }),
        changed_at: out("datetime", { label: text("Changed", "Geändert", "Cambiado", "Modifié") }),
      },
      identity: STOCK_IDENTITY,
    }),
  },
} satisfies Record<string, Announcement>;

/** The announcements' declarations, by name. */
export const EMIT_ENDPOINTS = Object.fromEntries(
  Object.entries(ANNOUNCEMENTS).map(([name, announcement]) => [name, announcement.declaration])
) as { [K in keyof typeof ANNOUNCEMENTS]: (typeof ANNOUNCEMENTS)[K]["declaration"] };

/** What Shopify's webhooks announce: the first row whose `when` holds. */
export const EVENTS = Object.entries(ANNOUNCEMENTS).map(([emit, announcement]: [string, Announcement]) => ({
  when: announcement.when,
  emit: emit as keyof typeof ANNOUNCEMENTS,
  map: announcement.map,
  ...(announcement.write ? { write: announcement.write } : {}),
}));

/** Every webhook topic the app subscribes to, as its listing's configuration names them. */
export const TOPICS = [
  "orders/create",
  "orders/paid",
  "orders/fulfilled",
  "orders/cancelled",
  "orders/updated",
  "refunds/create",
  "returns/request",
  "products/create",
  "products/update",
  "products/delete",
  "inventory_levels/update",
  "app/uninstalled",
];
