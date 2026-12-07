/**
 * The store's own data on its things: metafields on a product, variant,
 * collection, blog, post or order, and the entries of its metaobjects.
 */

import { defineEndpoint, type Expression } from "initiative-plugin-sdk/manifest";

import { ID_OUT, METAOBJECT_IDENTITY, out, OWNER_ID, param, READ, text } from "../vocabulary.js";
import { graphql, needs, NEEDS, NEEDS_ID, NEEDS_OWNER, PER_ACTOR, PUBLIC_WRITE, WRITE_ERRORS } from "./support.js";

/** A metafield, as its definitions list names it: its namespace and key, joined by a dot. */
const KEY_IN = {
  key: param("string", text("Metafield", "Metafeld", "Metacampo", "Métachamp"), {
    required: true,
    options_from: { endpoint: READ.listMetafieldDefinitions, key: "keys", label_key: "names", needs: { owner_id: "owner_id" } },
  }),
};

/** Whether `key` is a namespace and a key joined by one dot. */
const NEEDS_KEY: [Expression, string] = [
  `$not($type(params.key) = "string" and $contains(params.key, /^[A-Za-z0-9_$:-]+\\.[A-Za-z0-9_-]+$/))`,
  "metafield-required",
];

/** The owner, namespace and key a metafield write names. */
const METAFIELD = `{
  "ownerId": params.owner_id,
  "namespace": $substringBefore(params.key, "."),
  "key": $substringAfter(params.key, ".")
}`;

const METAFIELD_OUT = {
  owner_id: ID_OUT(text("On", "An", "En", "Sur")),
  key: out("string", { label: text("Metafield", "Metafeld", "Metacampo", "Métachamp") }),
};

export const setMetafield = defineEndpoint({
  direction: "write",
  label: text("Set a metafield", "Metafeld setzen", "Fijar un metacampo", "Définir un métachamp"),
  description: text(
    "Sets a metafield of a product, variant, collection, blog, post or order. A metafield the store does not define needs its type, such as single_line_text_field.",
    "Setzt ein Metafeld eines Produkts, einer Variante, Kollektion, eines Blogs, Beitrags oder einer Bestellung. Ein Metafeld, das der Shop nicht definiert, braucht seinen Typ, etwa single_line_text_field.",
    "Fija un metacampo de un producto, variante, colección, blog, entrada o pedido. Un metacampo que la tienda no define necesita su tipo, como single_line_text_field.",
    "Définit un métachamp d'un produit, d'une variante, d'une collection, d'un blog, d'un article ou d'une commande. Un métachamp que la boutique ne définit pas demande son type, comme single_line_text_field."
  ),
  group: "metadata",
  ...PUBLIC_WRITE,
  params: {
    ...OWNER_ID,
    ...KEY_IN,
    value: param("string", text("Value", "Wert", "Valor", "Valeur"), { required: true }),
    type: param("string", text("Type", "Typ", "Tipo", "Type")),
  },
  returns: METAFIELD_OUT,
  request: graphql(
    `mutation ($metafields: [MetafieldsSetInput!]!) {
       metafieldsSet(metafields: $metafields) { metafields { id } userErrors { field message } }
     }`,
    `{"metafields": [$merge([${METAFIELD}, {"value": params.value}, params.type ? {"type": params.type} : {}])]}`,
    { connection: PER_ACTOR }
  ),
  ...needs(WRITE_ERRORS, NEEDS_OWNER, NEEDS_KEY, NEEDS("value", "value-required")),
  map: `{"owner_id": params.owner_id, "key": params.key}`,
});

export const clearMetafield = defineEndpoint({
  direction: "write",
  label: text("Clear a metafield", "Metafeld leeren", "Vaciar un metacampo", "Vider un métachamp"),
  description: text(
    "Removes a metafield's value from a product, variant, collection, blog, post or order.",
    "Entfernt den Wert eines Metafelds von einem Produkt, einer Variante, Kollektion, einem Blog, Beitrag oder einer Bestellung.",
    "Quita el valor de un metacampo de un producto, variante, colección, blog, entrada o pedido.",
    "Retire la valeur d'un métachamp d'un produit, d'une variante, d'une collection, d'un blog, d'un article ou d'une commande."
  ),
  group: "metadata",
  ...PUBLIC_WRITE,
  params: { ...OWNER_ID, ...KEY_IN },
  returns: METAFIELD_OUT,
  request: graphql(
    `mutation ($metafields: [MetafieldIdentifierInput!]!) {
       metafieldsDelete(metafields: $metafields) { deletedMetafields { key } userErrors { field message } }
     }`,
    `{"metafields": [${METAFIELD}]}`,
    { connection: PER_ACTOR }
  ),
  ...needs(WRITE_ERRORS, NEEDS_OWNER, NEEDS_KEY),
  map: `{"owner_id": params.owner_id, "key": params.key}`,
});

export const updateMetaobject = defineEndpoint({
  direction: "write",
  label: text("Change a metaobject", "Metaobjekt ändern", "Cambiar un metaobjeto", "Modifier un métaobjet"),
  description: text(
    "Changes one field of a metaobject entry.",
    "Ändert ein Feld eines Metaobjekt-Eintrags.",
    "Cambia un campo de una entrada de metaobjeto.",
    "Modifie un champ d'une entrée de métaobjet."
  ),
  group: "metadata",
  ...PUBLIC_WRITE,
  params: {
    type: param("string", text("Type", "Typ", "Tipo", "Type"), {
      options_from: { endpoint: READ.listMetaobjectDefinitions, key: "types", label_key: "names" },
    }),
    metaobject_id: param("string", text("Entry", "Eintrag", "Entrada", "Entrée"), {
      required: true,
      options_from: { endpoint: READ.listMetaobjects, key: "ids", label_key: "names", needs: { type: "type" } },
    }),
    field: param("string", text("Field", "Feld", "Campo", "Champ"), { required: true }),
    value: param("string", text("Value", "Wert", "Valor", "Valeur"), { required: true }),
  },
  returns: { metaobject_id: ID_OUT(text("Entry", "Eintrag", "Entrada", "Entrée")) },
  identity: METAOBJECT_IDENTITY,
  request: graphql(
    `mutation ($id: ID!, $metaobject: MetaobjectUpdateInput!) {
       metaobjectUpdate(id: $id, metaobject: $metaobject) { metaobject { id } userErrors { field message } }
     }`,
    `{"id": params.metaobject_id, "metaobject": {"fields": [{"key": params.field, "value": params.value}]}}`,
    { connection: PER_ACTOR }
  ),
  ...needs(
    WRITE_ERRORS,
    NEEDS_ID("metaobject_id", "Metaobject", "metaobject-required"),
    NEEDS("field", "field-required"),
    NEEDS("value", "value-required")
  ),
  map: `{"metaobject_id": response.body.data.metaobjectUpdate.metaobject.id}`,
});
