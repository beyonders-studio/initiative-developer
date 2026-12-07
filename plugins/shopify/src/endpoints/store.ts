/**
 * What the store holds, for a step or a form to offer rather than ask for: its
 * locations, collections, blogs and posts, sales channels, product types,
 * vendors and tags, its products and their variants, and the metafields and
 * metaobjects it defines. Each runs on the store's connection.
 */

import { defineEndpoint } from "initiative-plugin-sdk/manifest";

import { BLOG, COUNT_OUT, many, out, OWNER_ID, param, PRODUCT, READ, text, UNAVAILABLE } from "../vocabulary.js";
import { graphql, needs, NEEDS, NEEDS_ID, NEEDS_OWNER, OWNER_TYPES, PUBLIC_READ, SHOPIFY_ERRORS } from "./support.js";

/** The most an option list holds: one page of Shopify's. */
const MOST = 250;

const IDS = many(out("string", { label: text("Id", "ID", "ID", "Identifiant") }));
const TITLES = many(out("string", { label: text("Title", "Titel", "Título", "Titre") }));
const NAMES = many(out("string", { label: text("Name", "Name", "Nombre", "Nom") }));

/** `{"<column>": [<path> of each node], "count": …}`, from the nodes at `nodes`. */
const columns = (nodes: string, shape: Record<string, string>): string => `(
  $nodes := [${nodes}][$type($) = "object"];
  {
    ${Object.entries(shape)
      .map(([column, path]) => `"${column}": [$nodes.($type(${path}) = "string" ? ${path} : "")]`)
      .join(",\n    ")},
    "count": $count($nodes)
  }
)`;

export const listLocations = defineEndpoint({
  direction: "read",
  label: text("Locations", "Standorte", "Ubicaciones", "Emplacements"),
  description: text(
    "The store's active locations.",
    "Die aktiven Standorte des Shops.",
    "Las ubicaciones activas de la tienda.",
    "Les emplacements actifs de la boutique."
  ),
  group: "store",
  ...PUBLIC_READ,
  cache_ttl_seconds: 300,
  returns: { ids: IDS, names: NAMES, ...COUNT_OUT, ...UNAVAILABLE },
  request: graphql(`query { locations(first: ${MOST}) { nodes { id name } } }`, "{}"),
  errors: SHOPIFY_ERRORS,
  map: columns("response.body.data.locations.nodes", { ids: "id", names: "name" }),
});

export const listCollections = defineEndpoint({
  direction: "read",
  label: text("Collections", "Kollektionen", "Colecciones", "Collections"),
  description: text(
    "The store's collections, by title.",
    "Die Kollektionen des Shops, nach Titel.",
    "Las colecciones de la tienda, por título.",
    "Les collections de la boutique, par titre."
  ),
  group: "catalog",
  ...PUBLIC_READ,
  cache_ttl_seconds: 300,
  returns: { ids: IDS, titles: TITLES, ...COUNT_OUT, ...UNAVAILABLE },
  request: graphql(`query { collections(first: ${MOST}, sortKey: TITLE) { nodes { id title } } }`, "{}"),
  errors: SHOPIFY_ERRORS,
  map: columns("response.body.data.collections.nodes", { ids: "id", titles: "title" }),
});

export const listBlogs = defineEndpoint({
  direction: "read",
  label: text("Blogs", "Blogs", "Blogs", "Blogs"),
  description: text("The store's blogs.", "Die Blogs des Shops.", "Los blogs de la tienda.", "Les blogs de la boutique."),
  group: "content",
  ...PUBLIC_READ,
  cache_ttl_seconds: 300,
  returns: { ids: IDS, titles: TITLES, ...COUNT_OUT, ...UNAVAILABLE },
  request: graphql(`query { blogs(first: ${MOST}) { nodes { id title } } }`, "{}"),
  errors: SHOPIFY_ERRORS,
  map: columns("response.body.data.blogs.nodes", { ids: "id", titles: "title" }),
});

export const listArticles = defineEndpoint({
  direction: "read",
  label: text("Blog posts", "Blogbeiträge", "Entradas del blog", "Articles de blog"),
  description: text(
    "A blog's posts.",
    "Die Beiträge eines Blogs.",
    "Las entradas de un blog.",
    "Les articles d'un blog."
  ),
  group: "content",
  ...PUBLIC_READ,
  cache_ttl_seconds: 300,
  params: { blog_id: { ...BLOG.blog_id, required: true } },
  returns: { ids: IDS, titles: TITLES, ...COUNT_OUT, ...UNAVAILABLE },
  request: graphql(
    `query ($id: ID!) { blog(id: $id) { articles(first: ${MOST}) { nodes { id title } } } }`,
    `{"id": params.blog_id}`
  ),
  ...needs(SHOPIFY_ERRORS, NEEDS_ID("blog_id", "Blog", "blog-required")),
  map: `response.body.data.blog ? ${columns("response.body.data.blog.articles.nodes", { ids: "id", titles: "title" })} : {"unavailable": "not-found"}`,
});

export const listChannels = defineEndpoint({
  direction: "read",
  label: text("Sales channels", "Verkaufskanäle", "Canales de venta", "Canaux de vente"),
  description: text(
    "Where the store sells: its online store, its point of sale and the other channels it has added.",
    "Wo der Shop verkauft: sein Onlineshop, seine Kasse und die anderen Kanäle, die er hinzugefügt hat.",
    "Dónde vende la tienda: su tienda online, su punto de venta y los demás canales que ha añadido.",
    "Où la boutique vend : sa boutique en ligne, son point de vente et les autres canaux qu'elle a ajoutés."
  ),
  group: "catalog",
  ...PUBLIC_READ,
  cache_ttl_seconds: 300,
  returns: { ids: IDS, names: NAMES, ...COUNT_OUT, ...UNAVAILABLE },
  request: graphql(`query { publications(first: ${MOST}) { nodes { id catalog { title } } } }`, "{}"),
  errors: SHOPIFY_ERRORS,
  map: columns("response.body.data.publications.nodes", { ids: "id", names: "catalog.title" }),
});

/** One of the store's lists of words its products use, all on one page. */
function words(
  root: "productTypes" | "productVendors" | "productTags",
  column: string,
  label: ReturnType<typeof text>,
  description: ReturnType<typeof text>
) {
  return defineEndpoint({
    direction: "read",
    label,
    description,
    group: "catalog",
    ...PUBLIC_READ,
    cache_ttl_seconds: 300,
    returns: { [column]: many(out("string", { label })), ...COUNT_OUT, ...UNAVAILABLE },
    request: graphql(`query { ${root}(first: ${MOST}) { nodes } }`, "{}"),
    errors: SHOPIFY_ERRORS,
    map: `(
      $words := [response.body.data.${root}.nodes][$type($) = "string" and $ != ""];
      {"${column}": [$words], "count": $count($words)}
    )`,
  });
}

export const listProductTypes = words(
  "productTypes",
  "types",
  text("Product types", "Produkttypen", "Tipos de producto", "Types de produit"),
  text(
    "The product types the store's products use.",
    "Die Produkttypen, die die Produkte des Shops verwenden.",
    "Los tipos de producto que usan los productos de la tienda.",
    "Les types de produit qu'utilisent les produits de la boutique."
  )
);

export const listVendors = words(
  "productVendors",
  "vendors",
  text("Vendors", "Hersteller", "Proveedores", "Fournisseurs"),
  text(
    "The vendors the store's products name.",
    "Die Hersteller, die die Produkte des Shops nennen.",
    "Los proveedores que nombran los productos de la tienda.",
    "Les fournisseurs que nomment les produits de la boutique."
  )
);

export const listTags = words(
  "productTags",
  "tags",
  text("Product tags", "Produkt-Tags", "Etiquetas de producto", "Étiquettes de produit"),
  text(
    "The tags the store's products carry.",
    "Die Tags, die die Produkte des Shops tragen.",
    "Las etiquetas que llevan los productos de la tienda.",
    "Les étiquettes que portent les produits de la boutique."
  )
);

export const findProducts = defineEndpoint({
  direction: "read",
  label: text("Products", "Produkte", "Productos", "Produits"),
  description: text(
    "The store's products by title, or those whose title, type, vendor or tags match a search.",
    "Die Produkte des Shops nach Titel, oder die, deren Titel, Typ, Hersteller oder Tags zu einer Suche passen.",
    "Los productos de la tienda por título, o los cuyo título, tipo, proveedor o etiquetas coinciden con una búsqueda.",
    "Les produits de la boutique par titre, ou ceux dont le titre, le type, le fournisseur ou les étiquettes correspondent à une recherche."
  ),
  group: "catalog",
  ...PUBLIC_READ,
  cache_ttl_seconds: 60,
  params: { search: param("string", text("Search", "Suche", "Búsqueda", "Recherche")) },
  returns: {
    ids: IDS,
    titles: TITLES,
    statuses: many(out("string", { label: text("Status", "Status", "Estado", "Statut") })),
    ...COUNT_OUT,
    ...UNAVAILABLE,
  },
  request: graphql(
    `query ($q: String) { products(first: ${MOST}, sortKey: TITLE, query: $q) { nodes { id title status } } }`,
    `{"q": $type(params.search) = "string" and params.search != "" ? params.search : null}`
  ),
  errors: SHOPIFY_ERRORS,
  map: `(
    $nodes := [response.body.data.products.nodes][$type($) = "object"];
    {
      "ids": [$nodes.id],
      "titles": [$nodes.($type(title) = "string" ? title : "")],
      "statuses": [$nodes.($type(status) = "string" ? $lowercase(status) : "")],
      "count": $count($nodes)
    }
  )`,
});

export const listVariants = defineEndpoint({
  direction: "read",
  label: text("Variants", "Varianten", "Variantes", "Variantes"),
  description: text(
    "A product's variants, with each one's SKU and price.",
    "Die Varianten eines Produkts, mit SKU und Preis jeder einzelnen.",
    "Las variantes de un producto, con el SKU y el precio de cada una.",
    "Les variantes d'un produit, avec le SKU et le prix de chacune."
  ),
  group: "catalog",
  ...PUBLIC_READ,
  cache_ttl_seconds: 60,
  params: { product_id: { ...PRODUCT.product_id, required: true } },
  returns: {
    ids: IDS,
    titles: TITLES,
    skus: many(out("string", { label: text("SKU", "SKU", "SKU", "SKU") })),
    prices: many(out("string", { label: text("Price", "Preis", "Precio", "Prix") })),
    ...COUNT_OUT,
    ...UNAVAILABLE,
  },
  request: graphql(
    `query ($id: ID!) { product(id: $id) { variants(first: 100) { nodes { id title sku price } } } }`,
    `{"id": params.product_id}`
  ),
  ...needs(SHOPIFY_ERRORS, NEEDS_ID("product_id", "Product", "product-required")),
  map: `response.body.data.product ? ${columns("response.body.data.product.variants.nodes", {
    ids: "id",
    titles: "title",
    skus: "sku",
    prices: "price",
  })} : {"unavailable": "not-found"}`,
});

export const listMetafieldDefinitions = defineEndpoint({
  direction: "read",
  label: text("Metafield definitions", "Metafeld-Definitionen", "Definiciones de metacampos", "Définitions de métachamps"),
  description: text(
    "The metafields the store defines for a kind of thing, with each one's name, type and the values it takes. Give any one thing of that kind.",
    "Die Metafelder, die der Shop für eine Art von Ding definiert, mit Name, Typ und erlaubten Werten. Gib ein beliebiges Ding dieser Art an.",
    "Los metacampos que la tienda define para un tipo de cosa, con el nombre, el tipo y los valores que admite cada uno. Indica cualquier cosa de ese tipo.",
    "Les métachamps que la boutique définit pour un type de chose, avec le nom, le type et les valeurs admises de chacun. Indiquez n'importe quelle chose de ce type."
  ),
  group: "metadata",
  ...PUBLIC_READ,
  cache_ttl_seconds: 300,
  params: OWNER_ID,
  returns: {
    keys: many(out("string", { label: text("Namespace and key", "Namespace und Schlüssel", "Espacio y clave", "Espace et clé") })),
    names: NAMES,
    types: many(out("string", { label: text("Type", "Typ", "Tipo", "Type") })),
    validations: many(out("string", { label: text("Allowed values", "Erlaubte Werte", "Valores admitidos", "Valeurs admises") })),
    ...COUNT_OUT,
    ...UNAVAILABLE,
  },
  request: graphql(
    `query ($type: MetafieldOwnerType!) {
       metafieldDefinitions(ownerType: $type, first: ${MOST}) {
         nodes { namespace key name type { name } validations { name value } }
       }
     }`,
    `{"type": $lookup(${JSON.stringify(OWNER_TYPES)}, $split($string(params.owner_id), "/")[-2])}`
  ),
  ...needs(SHOPIFY_ERRORS, NEEDS_OWNER),
  map: `(
    $nodes := [response.body.data.metafieldDefinitions.nodes][$type($) = "object"];
    {
      "keys": [$nodes.(namespace & "." & key)],
      "names": [$nodes.($type(name) = "string" ? name : key)],
      "types": [$nodes.($type(type.name) = "string" ? type.name : "")],
      "validations": [$nodes.($count(validations) ? $string(validations) : "")],
      "count": $count($nodes)
    }
  )`,
});

export const listMetafields = defineEndpoint({
  direction: "read",
  label: text("Metafields", "Metafelder", "Metacampos", "Métachamps"),
  description: text(
    "The metafields one product, variant, collection, blog, post or order holds now.",
    "Die Metafelder, die ein Produkt, eine Variante, Kollektion, ein Blog, Beitrag oder eine Bestellung gerade hat.",
    "Los metacampos que tiene ahora un producto, variante, colección, blog, entrada o pedido.",
    "Les métachamps que porte en ce moment un produit, une variante, une collection, un blog, un article ou une commande."
  ),
  group: "metadata",
  ...PUBLIC_READ,
  cache_ttl_seconds: 30,
  params: OWNER_ID,
  returns: {
    keys: many(out("string", { label: text("Namespace and key", "Namespace und Schlüssel", "Espacio y clave", "Espace et clé") })),
    types: many(out("string", { label: text("Type", "Typ", "Tipo", "Type") })),
    values: many(out("string", { label: text("Value", "Wert", "Valor", "Valeur") })),
    ...COUNT_OUT,
    ...UNAVAILABLE,
  },
  request: graphql(
    `query ($id: ID!) { node(id: $id) { ... on HasMetafields { metafields(first: ${MOST}) { nodes { namespace key type value } } } } }`,
    `{"id": params.owner_id}`
  ),
  ...needs(SHOPIFY_ERRORS, NEEDS_OWNER),
  map: `response.body.data.node ? (
    $nodes := [response.body.data.node.metafields.nodes][$type($) = "object"];
    {
      "keys": [$nodes.(namespace & "." & key)],
      "types": [$nodes.($type(type) = "string" ? type : "")],
      "values": [$nodes.($type(value) = "string" ? value : "")],
      "count": $count($nodes)
    }
  ) : {"unavailable": "not-found"}`,
});

export const listMetaobjectDefinitions = defineEndpoint({
  direction: "read",
  label: text("Metaobject definitions", "Metaobjekt-Definitionen", "Definiciones de metaobjetos", "Définitions de métaobjets"),
  description: text(
    "The kinds of metaobject the store defines, with the fields of each.",
    "Die Arten von Metaobjekten, die der Shop definiert, mit den Feldern jeder Art.",
    "Los tipos de metaobjeto que define la tienda, con los campos de cada uno.",
    "Les types de métaobjet que définit la boutique, avec les champs de chacun."
  ),
  group: "metadata",
  ...PUBLIC_READ,
  cache_ttl_seconds: 300,
  returns: {
    types: many(out("string", { label: text("Type", "Typ", "Tipo", "Type") })),
    names: NAMES,
    fields: many(out("string", { label: text("Fields", "Felder", "Campos", "Champs") })),
    ...COUNT_OUT,
    ...UNAVAILABLE,
  },
  request: graphql(
    `query { metaobjectDefinitions(first: ${MOST}) { nodes { type name fieldDefinitions { key } } } }`,
    "{}"
  ),
  errors: SHOPIFY_ERRORS,
  map: `(
    $nodes := [response.body.data.metaobjectDefinitions.nodes][$type($) = "object"];
    {
      "types": [$nodes.type],
      "names": [$nodes.($type(name) = "string" ? name : type)],
      "fields": [$nodes.$join([fieldDefinitions.key], ", ")],
      "count": $count($nodes)
    }
  )`,
});

export const listMetaobjects = defineEndpoint({
  direction: "read",
  label: text("Metaobjects", "Metaobjekte", "Metaobjetos", "Métaobjets"),
  description: text(
    "The entries of one kind of metaobject.",
    "Die Einträge einer Art von Metaobjekt.",
    "Las entradas de un tipo de metaobjeto.",
    "Les entrées d'un type de métaobjet."
  ),
  group: "metadata",
  ...PUBLIC_READ,
  cache_ttl_seconds: 60,
  params: {
    type: param("string", text("Type", "Typ", "Tipo", "Type"), {
      required: true,
      options_from: { endpoint: READ.listMetaobjectDefinitions, key: "types", label_key: "names" },
    }),
  },
  returns: { ids: IDS, names: NAMES, ...COUNT_OUT, ...UNAVAILABLE },
  request: graphql(
    `query ($type: String!) { metaobjects(type: $type, first: ${MOST}) { nodes { id displayName } } }`,
    `{"type": params.type}`
  ),
  ...needs(SHOPIFY_ERRORS, NEEDS("type", "type-required")),
  map: columns("response.body.data.metaobjects.nodes", { ids: "id", names: "displayName" }),
});
