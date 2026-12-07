/**
 * The store's catalog: products and their variants, collections, product
 * images, and where products and collections are sold. Each write runs on the
 * member's own Shopify account when made as a member, held to their staff
 * permissions, and on the store's when made as the community.
 */

import { defineEndpoint, type Expression } from "initiative-plugin-sdk/manifest";

import {
  BODY_IN,
  COLLECTION,
  COLLECTION_IDENTITY,
  ID_OUT,
  out,
  param,
  PRODUCT,
  PRODUCT_IDENTITY,
  READ,
  TAGS_IN,
  text,
  TITLE_IN,
  VARIANT,
  VARIANT_IDENTITY,
} from "../vocabulary.js";
import { given, graphql, missing, needs, NEEDS, NEEDS_ID, PER_ACTOR, PUBLIC_WRITE, tail, WRITE_ERRORS } from "./support.js";

const PRODUCT_OUT = { product_id: ID_OUT(text("Product", "Produkt", "Producto", "Produit")) };
const VARIANT_OUT = { variant_id: ID_OUT(text("Variant", "Variante", "Variante", "Variante")) };
const COLLECTION_OUT = { collection_id: ID_OUT(text("Collection", "Kollektion", "Colección", "Collection")) };

const STATUSES = ["active", "draft", "archived", "unlisted"];

/** What a product is described by, each changed only when given. */
const PRODUCT_PARAMS = {
  ...BODY_IN,
  product_type: param("string", text("Product type", "Produkttyp", "Tipo de producto", "Type de produit"), {
    options_from: { endpoint: READ.listProductTypes, key: "types" },
  }),
  vendor: param("string", text("Vendor", "Hersteller", "Proveedor", "Fournisseur"), {
    options_from: { endpoint: READ.listVendors, key: "vendors" },
  }),
  tags: { ...TAGS_IN.tags, options_from: { endpoint: READ.listTags, key: "tags" } },
  status: param("select", text("Status", "Status", "Estado", "Statut"), { options: STATUSES }),
};

/** A product's input from the call: what it gives of the product's own fields. */
const PRODUCT_INPUT = given({
  title: "params.title",
  descriptionHtml: "params.body",
  productType: "params.product_type",
  vendor: "params.vendor",
  tags: "params.tags ? [params.tags]",
  status: `params.status in ${JSON.stringify(STATUSES)} ? $uppercase(params.status)`,
});

const PRICE_PARAMS = {
  price: param("string", text("Price", "Preis", "Precio", "Prix")),
  sku: param("string", text("SKU", "SKU", "SKU", "SKU")),
};

/** A variant's input from the call: its price and its SKU, which Shopify keeps on its inventory item. */
const VARIANT_INPUT = `$merge([
  ${given({ price: "params.price", compareAtPrice: "params.compare_at_price" })},
  params.sku ? {"inventoryItem": {"sku": params.sku}} : {}
])`;

/** A product's page in the store's admin. */
const productUrl = (id: Expression): Expression => `"https://" & connections.store.domain & "/admin/products/" & ${tail(id)}`;

export const createProduct = defineEndpoint({
  direction: "write",
  label: text("Create a product", "Produkt anlegen", "Crear un producto", "Créer un produit"),
  description: text(
    "Creates a product with one variant, at a price and SKU when given. Shopify creates it unpublished: publish it to a sales channel to sell it.",
    "Legt ein Produkt mit einer Variante an, mit Preis und SKU, wenn angegeben. Shopify legt es unveröffentlicht an: Veröffentliche es in einem Verkaufskanal, um es zu verkaufen.",
    "Crea un producto con una variante, con precio y SKU si se indican. Shopify lo crea sin publicar: publícalo en un canal de venta para venderlo.",
    "Crée un produit avec une variante, avec prix et SKU s'ils sont donnés. Shopify le crée non publié : publiez-le sur un canal de vente pour le vendre."
  ),
  group: "catalog",
  ...PUBLIC_WRITE,
  params: { title: { ...TITLE_IN.title, required: true }, ...PRODUCT_PARAMS, ...PRICE_PARAMS },
  returns: { ...PRODUCT_OUT, ...VARIANT_OUT, url: out("url") },
  identity: PRODUCT_IDENTITY,
  steps: [
    {
      name: "product",
      request: graphql(
        `mutation ($product: ProductCreateInput!) {
           productCreate(product: $product) {
             product { id variants(first: 1) { nodes { id } } }
             userErrors { field message }
           }
         }`,
        `{"product": ${PRODUCT_INPUT}}`,
        { connection: PER_ACTOR }
      ),
    },
    {
      name: "variant",
      request: graphql(
        `mutation ($id: ID!, $variants: [ProductVariantsBulkInput!]!) {
           productVariantsBulkUpdate(productId: $id, variants: $variants) { productVariants { id } userErrors { field message } }
         }`,
        `(
          $product := steps.product.body.data.productCreate.product;
          {"id": $product.id, "variants": [$merge([{"id": $product.variants.nodes[0].id}, ${VARIANT_INPUT}])]}
        )`,
        { connection: PER_ACTOR }
      ),
    },
  ],
  ...needs(WRITE_ERRORS, NEEDS("title", "title-required")),
  map: `(
    $product := steps.product.body.data.productCreate.product;
    {"product_id": $product.id, "variant_id": $product.variants.nodes[0].id, "url": ${productUrl("$product.id")}}
  )`,
});

export const updateProduct = defineEndpoint({
  direction: "write",
  label: text("Change a product", "Produkt ändern", "Cambiar un producto", "Modifier un produit"),
  description: text(
    "Changes a product's title, description, type, vendor, tags or status, leaving what is not given. Tags given replace its tags; archived hides it.",
    "Ändert Titel, Beschreibung, Typ, Hersteller, Tags oder Status eines Produkts und lässt, was nicht angegeben ist. Angegebene Tags ersetzen seine Tags; archiviert blendet es aus.",
    "Cambia el título, la descripción, el tipo, el proveedor, las etiquetas o el estado de un producto, y deja lo que no se indica. Las etiquetas indicadas sustituyen las suyas; archivado lo oculta.",
    "Modifie le titre, la description, le type, le fournisseur, les étiquettes ou le statut d'un produit, sans toucher au reste. Les étiquettes données remplacent les siennes ; archivé le masque."
  ),
  group: "catalog",
  ...PUBLIC_WRITE,
  params: { product_id: { ...PRODUCT.product_id, required: true }, ...TITLE_IN, ...PRODUCT_PARAMS },
  returns: PRODUCT_OUT,
  identity: PRODUCT_IDENTITY,
  request: graphql(
    `mutation ($product: ProductUpdateInput!) { productUpdate(product: $product) { product { id } userErrors { field message } } }`,
    `{"product": $merge([{"id": params.product_id}, ${PRODUCT_INPUT}])}`,
    { connection: PER_ACTOR }
  ),
  ...needs(WRITE_ERRORS, NEEDS_ID("product_id", "Product", "product-required")),
  map: `{"product_id": response.body.data.productUpdate.product.id}`,
});

export const addVariant = defineEndpoint({
  direction: "write",
  label: text("Add a variant", "Variante hinzufügen", "Añadir una variante", "Ajouter une variante"),
  description: text(
    "Adds a variant to a product by its option values, such as Size Large and Color Red, with a price and SKU. A product's first variant with options takes the place of the one it was created with.",
    "Fügt einem Produkt eine Variante nach ihren Optionswerten hinzu, etwa Größe Large und Farbe Rot, mit Preis und SKU. Die erste Variante mit Optionen ersetzt die, mit der das Produkt angelegt wurde.",
    "Añade una variante a un producto por sus valores de opción, como Talla Grande y Color Rojo, con precio y SKU. La primera variante con opciones sustituye a la que se creó con el producto.",
    "Ajoute une variante à un produit par ses valeurs d'option, comme Taille Grande et Couleur Rouge, avec prix et SKU. La première variante avec options remplace celle créée avec le produit."
  ),
  group: "catalog",
  ...PUBLIC_WRITE,
  params: {
    product_id: { ...PRODUCT.product_id, required: true },
    options: param("string", text("Options, such as Size", "Optionen, etwa Größe", "Opciones, como Talla", "Options, comme Taille"), {
      list: true,
      required: true,
    }),
    values: param(
      "string",
      text("Values, in the options' order", "Werte, in der Reihenfolge der Optionen", "Valores, en el orden de las opciones", "Valeurs, dans l'ordre des options"),
      { list: true, required: true }
    ),
    ...PRICE_PARAMS,
  },
  returns: { ...PRODUCT_OUT, ...VARIANT_OUT },
  identity: VARIANT_IDENTITY,
  request: graphql(
    `mutation ($id: ID!, $variants: [ProductVariantsBulkInput!]!) {
       productVariantsBulkCreate(productId: $id, variants: $variants, strategy: REMOVE_STANDALONE_VARIANT) {
         productVariants { id }
         userErrors { field message }
       }
     }`,
    `(
      $values := [params.values];
      {
        "id": params.product_id,
        "variants": [$merge([
          {"optionValues": $map([params.options], function($option, $i) { {"optionName": $option, "name": $values[$i]} })},
          ${VARIANT_INPUT}
        ])]
      }
    )`,
    { connection: PER_ACTOR }
  ),
  ...needs(
    WRITE_ERRORS,
    NEEDS_ID("product_id", "Product", "product-required"),
    [`${missing("options")} or $count(params.options) > 3 or $count(params.options) != $count(params.values)`, "options-required"]
  ),
  map: `{"product_id": params.product_id, "variant_id": response.body.data.productVariantsBulkCreate.productVariants[0].id}`,
});

export const updateVariant = defineEndpoint({
  direction: "write",
  label: text("Change a variant", "Variante ändern", "Cambiar una variante", "Modifier une variante"),
  description: text(
    "Changes a variant's price, compare-at price or SKU, leaving what is not given.",
    "Ändert Preis, Vergleichspreis oder SKU einer Variante und lässt, was nicht angegeben ist.",
    "Cambia el precio, el precio de comparación o el SKU de una variante, y deja lo que no se indica.",
    "Modifie le prix, le prix barré ou le SKU d'une variante, sans toucher au reste."
  ),
  group: "catalog",
  ...PUBLIC_WRITE,
  params: {
    product_id: { ...PRODUCT.product_id, required: true },
    variant_id: { ...VARIANT.variant_id, required: true },
    ...PRICE_PARAMS,
    compare_at_price: param("string", text("Compare-at price", "Vergleichspreis", "Precio de comparación", "Prix barré")),
  },
  returns: { ...PRODUCT_OUT, ...VARIANT_OUT },
  identity: VARIANT_IDENTITY,
  request: graphql(
    `mutation ($id: ID!, $variants: [ProductVariantsBulkInput!]!) {
       productVariantsBulkUpdate(productId: $id, variants: $variants) { productVariants { id } userErrors { field message } }
     }`,
    `{"id": params.product_id, "variants": [$merge([{"id": params.variant_id}, ${VARIANT_INPUT}])]}`,
    { connection: PER_ACTOR }
  ),
  ...needs(
    WRITE_ERRORS,
    NEEDS_ID("product_id", "Product", "product-required"),
    NEEDS_ID("variant_id", "ProductVariant", "variant-required")
  ),
  map: `{"product_id": params.product_id, "variant_id": params.variant_id}`,
});

export const addImage = defineEndpoint({
  direction: "write",
  label: text("Add a product image", "Produktbild hinzufügen", "Añadir una imagen de producto", "Ajouter une image de produit"),
  description: text(
    "Adds an image to a product from an address Shopify can fetch, with its alternative text.",
    "Fügt einem Produkt ein Bild von einer Adresse hinzu, die Shopify abrufen kann, mit Alternativtext.",
    "Añade una imagen a un producto desde una dirección que Shopify pueda descargar, con su texto alternativo.",
    "Ajoute une image à un produit depuis une adresse que Shopify peut récupérer, avec son texte alternatif."
  ),
  group: "catalog",
  ...PUBLIC_WRITE,
  params: {
    product_id: { ...PRODUCT.product_id, required: true },
    image_url: param("url", text("Image address", "Bildadresse", "Dirección de la imagen", "Adresse de l'image"), { required: true }),
    image_alt: param("string", text("Alternative text", "Alternativtext", "Texto alternativo", "Texte alternatif")),
  },
  returns: PRODUCT_OUT,
  identity: PRODUCT_IDENTITY,
  request: graphql(
    `mutation ($product: ProductUpdateInput!, $media: [CreateMediaInput!]) {
       productUpdate(product: $product, media: $media) { product { id } userErrors { field message } }
     }`,
    `{
      "product": {"id": params.product_id},
      "media": [$merge([{"originalSource": params.image_url, "mediaContentType": "IMAGE"}, ${given({ alt: "params.image_alt" })}])]
    }`,
    { connection: PER_ACTOR }
  ),
  ...needs(WRITE_ERRORS, NEEDS_ID("product_id", "Product", "product-required"), NEEDS("image_url", "image-required")),
  map: `{"product_id": response.body.data.productUpdate.product.id}`,
});

// --- collections -----------------------------------------------------------------

/** What a smart collection's rule may test, by the condition Shopify names for it. */
const MATCHES: Record<string, string> = {
  title: "productTitle",
  type: "productType",
  vendor: "productVendor",
  tag: "productTag",
};

const RELATIONS = ["equals", "not_equals", "contains", "does_not_contain", "starts_with", "ends_with"];

const IMAGE_PARAMS = {
  image_url: param("url", text("Image address", "Bildadresse", "Dirección de la imagen", "Adresse de l'image")),
  image_alt: param("string", text("Alternative text", "Alternativtext", "Texto alternativo", "Texte alternatif")),
};

/** A collection's own fields from the call, each changed only when given. */
const COLLECTION_INPUT = `$merge([
  ${given({ title: "params.title", descriptionHtml: "params.body" })},
  params.image_url ? {"image": $merge([{"src": params.image_url}, ${given({ altText: "params.image_alt" })}])} : {}
])`;

export const createCollection = defineEndpoint({
  direction: "write",
  label: text("Create a collection", "Kollektion anlegen", "Crear una colección", "Créer une collection"),
  description: text(
    "Creates a manual collection, or a smart one when given a rule: every product whose title, type, vendor or tag matches a value. Shopify creates it unpublished, and refuses on its Starter and Retail plans.",
    "Legt eine manuelle Kollektion an, oder eine automatische mit einer Regel: jedes Produkt, dessen Titel, Typ, Hersteller oder Tag zu einem Wert passt. Shopify legt sie unveröffentlicht an und lehnt in den Tarifen Starter und Retail ab.",
    "Crea una colección manual, o una inteligente si se indica una regla: cada producto cuyo título, tipo, proveedor o etiqueta coincide con un valor. Shopify la crea sin publicar y la rechaza en sus planes Starter y Retail.",
    "Crée une collection manuelle, ou automatique avec une règle : chaque produit dont le titre, le type, le fournisseur ou l'étiquette correspond à une valeur. Shopify la crée non publiée, et refuse sur ses forfaits Starter et Retail."
  ),
  group: "catalog",
  ...PUBLIC_WRITE,
  params: {
    title: { ...TITLE_IN.title, required: true },
    ...BODY_IN,
    ...IMAGE_PARAMS,
    match: param("select", text("Rule tests", "Regel prüft", "La regla mira", "La règle teste"), { options: Object.keys(MATCHES) }),
    relation: param("select", text("Rule", "Regel", "Regla", "Règle"), { options: RELATIONS }),
    values: param("string", text("Rule values", "Regelwerte", "Valores de la regla", "Valeurs de la règle"), { list: true }),
  },
  returns: COLLECTION_OUT,
  identity: COLLECTION_IDENTITY,
  request: graphql(
    `mutation ($collection: CollectionCreateInput!) {
       collectionCreate(collection: $collection) { collection { id } userErrors { field message } }
     }`,
    `(
      $condition := $lookup(${JSON.stringify(MATCHES)}, params.match);
      {"collection": $merge([
        ${COLLECTION_INPUT},
        $condition ? {"sources": [{"source": {"title": params.title, "inclusion": {"matchType": "ALL", "conditions": [{
          $condition: {"relation": $uppercase(params.relation), "values": [params.values], "matchType": "ANY"}
        }]}}}]} : {}
      ])}
    )`,
    { connection: PER_ACTOR }
  ),
  ...needs(
    WRITE_ERRORS,
    NEEDS("title", "title-required"),
    [`$exists(params.match) and ($not(params.relation in ${JSON.stringify(RELATIONS)}) or ${missing("values")})`, "rule-incomplete"]
  ),
  map: `{"collection_id": response.body.data.collectionCreate.collection.id}`,
});

export const updateCollection = defineEndpoint({
  direction: "write",
  label: text("Change a collection", "Kollektion ändern", "Cambiar una colección", "Modifier une collection"),
  description: text(
    "Changes a collection's title, description or image, leaving what is not given.",
    "Ändert Titel, Beschreibung oder Bild einer Kollektion und lässt, was nicht angegeben ist.",
    "Cambia el título, la descripción o la imagen de una colección, y deja lo que no se indica.",
    "Modifie le titre, la description ou l'image d'une collection, sans toucher au reste."
  ),
  group: "catalog",
  ...PUBLIC_WRITE,
  params: { collection_id: { ...COLLECTION.collection_id, required: true }, ...TITLE_IN, ...BODY_IN, ...IMAGE_PARAMS },
  returns: COLLECTION_OUT,
  identity: COLLECTION_IDENTITY,
  request: graphql(
    `mutation ($collection: CollectionUpdateInput!) {
       collectionUpdate(collection: $collection) { collection { id } userErrors { field message } }
     }`,
    `{"collection": $merge([{"id": params.collection_id}, ${COLLECTION_INPUT}])}`,
    { connection: PER_ACTOR }
  ),
  ...needs(WRITE_ERRORS, NEEDS_ID("collection_id", "Collection", "collection-required")),
  map: `{"collection_id": response.body.data.collectionUpdate.collection.id}`,
});

const MANUAL_COLLECTION = {
  collection_id: { ...COLLECTION.collection_id, label: text("Manual collection", "Manuelle Kollektion", "Colección manual", "Collection manuelle"), required: true },
};

const PRODUCTS_IN = {
  product_ids: param("string", text("Products", "Produkte", "Productos", "Produits"), {
    list: true,
    required: true,
    options_from: { endpoint: READ.findProducts, key: "ids", label_key: "titles" },
  }),
};

/** Every product named is one of Shopify's product ids. */
const NEEDS_PRODUCTS: [Expression, string] = [
  `${missing("product_ids")} or $count([params.product_ids][$not($contains($string($), /^gid:\\/\\/shopify\\/Product\\/[0-9]+$/))]) > 0`,
  "products-required",
];

export const addToCollection = defineEndpoint({
  direction: "write",
  label: text("Add to a collection", "Zu einer Kollektion hinzufügen", "Añadir a una colección", "Ajouter à une collection"),
  description: text(
    "Adds products to a manual collection. Shopify refuses the whole call when one of them is in it already.",
    "Fügt Produkte einer manuellen Kollektion hinzu. Shopify lehnt den ganzen Aufruf ab, wenn eines davon schon darin ist.",
    "Añade productos a una colección manual. Shopify rechaza toda la llamada si alguno ya está en ella.",
    "Ajoute des produits à une collection manuelle. Shopify refuse tout l'appel si l'un d'eux y est déjà."
  ),
  group: "catalog",
  ...PUBLIC_WRITE,
  params: { ...MANUAL_COLLECTION, ...PRODUCTS_IN },
  returns: COLLECTION_OUT,
  identity: COLLECTION_IDENTITY,
  request: graphql(
    `mutation ($id: ID!, $products: [ID!]!) {
       collectionAddProducts(id: $id, productIds: $products) { collection { id } userErrors { field message } }
     }`,
    `{"id": params.collection_id, "products": [params.product_ids]}`,
    { connection: PER_ACTOR }
  ),
  ...needs(WRITE_ERRORS, NEEDS_ID("collection_id", "Collection", "collection-required"), NEEDS_PRODUCTS),
  map: `{"collection_id": response.body.data.collectionAddProducts.collection.id}`,
});

export const removeFromCollection = defineEndpoint({
  direction: "write",
  label: text("Take from a collection", "Aus einer Kollektion nehmen", "Quitar de una colección", "Retirer d'une collection"),
  description: text(
    "Takes products out of a manual collection. Shopify finishes it a moment after answering.",
    "Nimmt Produkte aus einer manuellen Kollektion. Shopify erledigt es einen Moment nach der Antwort.",
    "Quita productos de una colección manual. Shopify lo termina un momento después de responder.",
    "Retire des produits d'une collection manuelle. Shopify le termine un instant après avoir répondu."
  ),
  group: "catalog",
  ...PUBLIC_WRITE,
  params: { ...MANUAL_COLLECTION, ...PRODUCTS_IN },
  returns: COLLECTION_OUT,
  identity: COLLECTION_IDENTITY,
  request: graphql(
    `mutation ($id: ID!, $products: [ID!]!) {
       collectionRemoveProducts(id: $id, productIds: $products) { job { id } userErrors { field message } }
     }`,
    `{"id": params.collection_id, "products": [params.product_ids]}`,
    { connection: PER_ACTOR }
  ),
  ...needs(WRITE_ERRORS, NEEDS_ID("collection_id", "Collection", "collection-required"), NEEDS_PRODUCTS),
  map: `{"collection_id": params.collection_id}`,
});

// --- selling ---------------------------------------------------------------------

export const publish = defineEndpoint({
  direction: "write",
  label: text("Publish", "Veröffentlichen", "Publicar", "Publier"),
  description: text(
    "Makes a product or a collection available on sales channels.",
    "Macht ein Produkt oder eine Kollektion in Verkaufskanälen verfügbar.",
    "Pone un producto o una colección a la venta en canales de venta.",
    "Rend un produit ou une collection disponible sur des canaux de vente."
  ),
  group: "catalog",
  ...PUBLIC_WRITE,
  params: {
    ...PRODUCT,
    ...COLLECTION,
    channel_ids: param("string", text("Sales channels", "Verkaufskanäle", "Canales de venta", "Canaux de vente"), {
      list: true,
      required: true,
      options_from: { endpoint: READ.listChannels, key: "ids", label_key: "names" },
    }),
  },
  returns: {
    published_id: ID_OUT(text("Product or collection", "Produkt oder Kollektion", "Producto o colección", "Produit ou collection")),
  },
  request: graphql(
    `mutation ($id: ID!, $input: [PublicationInput!]!) {
       publishablePublish(id: $id, input: $input) { userErrors { field message } }
     }`,
    `{
      "id": params.product_id ? params.product_id : params.collection_id,
      "input": [[params.channel_ids].{"publicationId": $}]
    }`,
    { connection: PER_ACTOR }
  ),
  ...needs(
    WRITE_ERRORS,
    [
      `$not(($exists(params.product_id) and $not($exists(params.collection_id)) and $contains($string(params.product_id), /^gid:\\/\\/shopify\\/Product\\/[0-9]+$/))
        or ($exists(params.collection_id) and $not($exists(params.product_id)) and $contains($string(params.collection_id), /^gid:\\/\\/shopify\\/Collection\\/[0-9]+$/)))`,
      "product-or-collection-required",
    ],
    NEEDS("channel_ids", "channels-required")
  ),
  map: `{"published_id": params.product_id ? params.product_id : params.collection_id}`,
});
