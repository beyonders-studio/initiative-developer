/**
 * Names shared by the manifest, the endpoints and the widgets: the public id,
 * the endpoint ids, the connection ids, and the parameters and returns several
 * endpoints have in common, each labelled in the four languages the manifest
 * ships.
 */

import type { LocalizedText, ParamSpec, ParamType, ReturnSpec, ReturnValueType } from "initiative-plugin-sdk/manifest";

export const PUBLIC_ID = "beyonders-studio.shopify";

/** The catalog listing's uid, issued by initiative-packages, and the bundled dashboard's. Immutable. */
export const LISTING_UID = "VMKDKVZJYVEWYS";
export const DASHBOARD_UID = "GQTVJ95WT6KYS6";

/** The community's store, which Initiative connects with the store's offline token. */
export const STORE = "store";
/** Each member's own Shopify staff account, Shopify's online token for them. */
export const ACCOUNT = "account";

/** The install's setting naming the store, as in `<shop>.myshopify.com`. */
export const SHOP = "shop";

export function declare(name: string): string {
  return `plugin.${PUBLIC_ID}.${name}`;
}

/** The endpoints, by the names the plug-in's definition keys them by. */
export const READ = {
  listLocations: "list-locations",
  listCollections: "list-collections",
  listBlogs: "list-blogs",
  listArticles: "list-posts",
  listChannels: "list-sales-channels",
  listProductTypes: "list-product-types",
  listVendors: "list-vendors",
  listTags: "list-tags",
  findProducts: "find-products",
  listVariants: "list-variants",
  listMetafieldDefinitions: "list-metafield-definitions",
  listMetafields: "list-metafields",
  listMetaobjectDefinitions: "list-metaobject-definitions",
  listMetaobjects: "list-metaobjects",
  salesByDay: "sales-by-day",
  ordersToFulfil: "orders-to-fulfil",
  fulfilAtLocation: "fulfil-at-location",
  returnsWaiting: "returns-waiting",
  lowStock: "low-stock",
  bestSellers: "best-sellers",
  getOrder: "get-order",
  updatedOrders: "updated-orders",
} as const;

export const WRITE = {
  createProduct: "create-product",
  updateProduct: "update-product",
  addVariant: "add-variant",
  updateVariant: "update-variant",
  createCollection: "create-collection",
  updateCollection: "update-collection",
  addToCollection: "add-to-collection",
  removeFromCollection: "remove-from-collection",
  createBlog: "create-blog",
  updateBlog: "update-blog",
  createArticle: "create-post",
  updateArticle: "update-post",
  addImage: "add-image",
  setMetafield: "set-metafield",
  clearMetafield: "clear-metafield",
  updateMetaobject: "update-metaobject",
  publish: "publish",
  setStock: "set-stock",
  adjustStock: "adjust-stock",
  tagOrder: "tag-order",
  noteOrder: "note-order",
} as const;

export const EMIT = {
  orderPlaced: "order-placed",
  orderUpdated: "order-updated",
  orderPaid: "order-paid",
  orderFulfilled: "order-fulfilled",
  orderCancelled: "order-cancelled",
  orderRefunded: "order-refunded",
  returnRequested: "return-requested",
  productCreated: "product-created",
  productChanged: "product-changed",
  productDeleted: "product-deleted",
  stockChanged: "stock-changed",
} as const;

/** What a task holds of Shopify's, by metadata key. */
export const FIELD = {
  orders: "shopify.orders",
} as const;

/**
 * The store's domain, kept on each task that links one of its orders, which
 * no field shows: uninstalling the app unlinks every order of the store from
 * every task holding it.
 */
export const STORE_KEY = "shopify.store";

/** What a reader runs on a task. */
export const ACTION = {
  linkOrder: "link-order",
  unlink: "unlink",
} as const;

export function text(en: string, de: string, es: string, fr: string): LocalizedText {
  return { en, de, es, fr };
}

export function param<const T extends ParamType, const X extends Partial<ParamSpec> = {}>(
  type: T,
  label: LocalizedText,
  extra?: X
): { type: T; label: LocalizedText } & X {
  return { type, label, ...(extra as X) };
}

export function out<const T extends ReturnValueType, const X extends Partial<Exclude<ReturnSpec, string>> = {}>(
  type: T,
  extra?: X
): { type: T } & X {
  return { type, ...(extra as X) };
}

export function many<const V extends object>(value: V): V & { list: true } {
  return { ...value, list: true };
}

// --- what several endpoints name ------------------------------------------------

/** An order is named by its id at Shopify, on a write and on an event alike. */
export const ORDER_IDENTITY = { kind: "order", key: ["order_id"] };
export const PRODUCT_IDENTITY = { kind: "product", key: ["product_id"] };
export const VARIANT_IDENTITY = { kind: "variant", key: ["variant_id"] };
export const COLLECTION_IDENTITY = { kind: "collection", key: ["collection_id"] };
export const BLOG_IDENTITY = { kind: "blog", key: ["blog_id"] };
export const ARTICLE_IDENTITY = { kind: "post", key: ["post_id"] };
export const METAOBJECT_IDENTITY = { kind: "metaobject", key: ["metaobject_id"] };
export const STOCK_IDENTITY = { kind: "stock", key: ["inventory_item_id", "location_id"] };

export const LOCATION = {
  location_id: param("string", text("Location", "Standort", "Ubicación", "Emplacement"), {
    options_from: { endpoint: READ.listLocations, key: "ids", label_key: "names" },
  }),
};

export const PRODUCT = {
  product_id: param("string", text("Product", "Produkt", "Producto", "Produit"), {
    options_from: { endpoint: READ.findProducts, key: "ids", label_key: "titles" },
  }),
};

export const VARIANT = {
  variant_id: param("string", text("Variant", "Variante", "Variante", "Variante"), {
    options_from: { endpoint: READ.listVariants, key: "ids", label_key: "titles", needs: { product_id: "product_id" } },
  }),
};

export const COLLECTION = {
  collection_id: param("string", text("Collection", "Kollektion", "Colección", "Collection"), {
    options_from: { endpoint: READ.listCollections, key: "ids", label_key: "titles" },
  }),
};

export const BLOG = {
  blog_id: param("string", text("Blog", "Blog", "Blog", "Blog"), {
    options_from: { endpoint: READ.listBlogs, key: "ids", label_key: "titles" },
  }),
};

export const ARTICLE = {
  post_id: param("string", text("Post", "Beitrag", "Entrada", "Article"), {
    options_from: { endpoint: READ.listArticles, key: "ids", label_key: "titles", needs: { blog_id: "blog_id" } },
  }),
};

export const ORDER = {
  order_id: param("string", text("Order", "Bestellung", "Pedido", "Commande"), { required: true }),
};

export const ORDER_NUMBER = {
  number: param("int", text("Order number", "Bestellnummer", "Número de pedido", "Numéro de commande"), { required: true }),
};

export const TITLE_IN = { title: param("string", text("Title", "Titel", "Título", "Titre")) };

export const BODY_IN = {
  body: param("string", text("Description", "Beschreibung", "Descripción", "Description")),
};

export const TAGS_IN = { tags: param("string", text("Tags", "Tags", "Etiquetas", "Étiquettes"), { list: true }) };

/** What a metafield is kept on: one of Shopify's ids of a kind that holds them. */
export const OWNER_ID = {
  owner_id: param(
    "string",
    text(
      "Product, variant, collection, blog, post or order",
      "Produkt, Variante, Kollektion, Blog, Beitrag oder Bestellung",
      "Producto, variante, colección, blog, entrada o pedido",
      "Produit, variante, collection, blog, article ou commande"
    ),
    { required: true }
  ),
};

export const LIMIT_IN = { limit: param("int", text("How many", "Wie viele", "Cuántos", "Combien")) };

export const DAYS_IN = {
  days: param("int", text("Days back", "Tage zurück", "Días atrás", "Jours en arrière")),
};

export const ID_OUT = (label: LocalizedText) => out("string", { label });

export const COUNT_OUT = { count: out("int", { label: text("How many", "Wie viele", "Cuántos", "Combien") }) };

/** Why a read has no answer, in a code a widget can put into words. */
export const UNAVAILABLE = {
  unavailable: out("string", {
    label: text(
      "Why there is no answer",
      "Warum es keine Antwort gibt",
      "Por qué no hay respuesta",
      "Pourquoi il n'y a pas de réponse"
    ),
  }),
};

/** An order's three facets, as its link and the reads that answer it name each. */
export const PAYMENT_LABEL = text("Payment", "Zahlung", "Pago", "Paiement");
export const FULFILMENT_LABEL = text("Fulfilment", "Versand", "Preparación", "Traitement");
export const RETURN_LABEL = text("Return", "Rücksendung", "Devolución", "Retour");
