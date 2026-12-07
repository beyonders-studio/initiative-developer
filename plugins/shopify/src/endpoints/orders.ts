/**
 * The store's orders: its sales by day, what waits to be fulfilled or
 * returned, its best sellers, one order by its number, the orders changed
 * lately, and the tags and note an order carries. Nothing here asks for a
 * customer's name, email, phone or address.
 */

import { defineEndpoint, type Expression } from "initiative-plugin-sdk/manifest";

import {
  COUNT_OUT,
  DAYS_IN,
  FULFILMENT_LABEL,
  ID_OUT,
  LIMIT_IN,
  LOCATION,
  many,
  ORDER,
  ORDER_IDENTITY,
  ORDER_NUMBER,
  out,
  param,
  PAYMENT_LABEL,
  RETURN_LABEL,
  text,
  UNAVAILABLE,
} from "../vocabulary.js";
import {
  days,
  graphql,
  limit,
  needs,
  NEEDS,
  NEEDS_ID,
  orderUrl,
  pages,
  PER_ACTOR,
  PUBLIC_READ,
  PUBLIC_WRITE,
  quote,
  SEARCH_TIME,
  SHOPIFY_ERRORS,
  STATE,
  tail,
  WRITE_ERRORS,
} from "./support.js";

/** What every read of one order or a list of them asks for. */
const ORDER_FIELDS = `id name createdAt cancelledAt displayFinancialStatus displayFulfillmentStatus returnStatus
  currentTotalPriceSet { shopMoney { amount currencyCode } }`;

const ORDER_IDS = many(ID_OUT(text("Order", "Bestellung", "Pedido", "Commande")));
const ORDER_NAMES = many(out("string", { label: text("Order number", "Bestellnummer", "Número de pedido", "Numéro de commande") }));
const PLACED = many(out("datetime", { label: text("Placed", "Aufgegeben", "Realizado", "Passée") }));
const TOTAL_OUT = {
  total: out("int", { label: text("How many in all", "Wie viele insgesamt", "Cuántos en total", "Combien en tout") }),
};
const URLS = many(out("url"));

/** The columns a list of orders answers with, from its nodes and the store's domain. */
function orderRows(nodes: Expression, extra: Record<string, Expression> = {}): string {
  return `(
    $rows := [${nodes}][$type($) = "object" and $type(id) = "string"];
    {
      "order_ids": [$rows.id],
      "names": [$rows.($type(name) = "string" ? name : "")],
      "placed_at": [$rows.createdAt],
      "urls": [$rows.(${orderUrl("$$.connections.store.domain", "id")})],
      ${Object.entries(extra)
        .map(([column, value]) => `"${column}": [$rows.(${value})]`)
        .join(",\n      ")}${Object.keys(extra).length ? "," : ""}
      "count": $count($rows)
    }
  )`;
}

/**
 * The store's day boundaries, from its offset from UTC as Shopify reports it
 * (`$offset`, in minutes): `$start($back)` is the start of the day `$back`
 * days before today there, in milliseconds since the epoch, and `$day($at)`
 * the date a time falls on there.
 */
const STORE_DAYS = `
  $shift := $offset * 60000;
  $start := function($back) { $floor(($millis() + $shift) / 86400000) * 86400000 - $back * 86400000 - $shift };
  $day := function($at) { $fromMillis($toMillis($at) + $shift, "[Y0001]-[M01]-[D01]") }`;

/** The store's offset from UTC, read first by the reads that count by the store's days. */
const SHOP_CLOCK = {
  name: "shop",
  request: graphql(`query { shop { timezoneOffsetMinutes currencyCode } }`, "{}"),
};

const OFFSET = `($o := steps.shop.body.data.shop.timezoneOffsetMinutes; $type($o) = "number" ? $o : 0)`;

export const salesByDay = defineEndpoint({
  direction: "read",
  label: text("Sales by day", "Umsatz pro Tag", "Ventas por día", "Ventes par jour"),
  description: text(
    "Each day's sales and orders over the last days, by the store's own calendar, after refunds. Test and cancelled orders do not count; a day past the first thousand orders is cut short.",
    "Umsatz und Bestellungen jedes Tages der letzten Tage, nach dem Kalender des Shops, nach Erstattungen. Test- und stornierte Bestellungen zählen nicht; nach den ersten tausend Bestellungen wird abgeschnitten.",
    "Las ventas y los pedidos de cada día de los últimos días, según el calendario de la tienda, tras los reembolsos. Los pedidos de prueba y cancelados no cuentan; pasados los primeros mil pedidos se corta.",
    "Les ventes et commandes de chaque jour des derniers jours, selon le calendrier de la boutique, après remboursements. Les commandes de test et annulées ne comptent pas ; au-delà des mille premières commandes, le compte s'arrête."
  ),
  group: "orders",
  ...PUBLIC_READ,
  cache_ttl_seconds: 300,
  params: { ...DAYS_IN },
  returns: {
    days: many(out("string", { label: text("Day", "Tag", "Día", "Jour") })),
    sales: many(out("string", { label: text("Sales", "Umsatz", "Ventas", "Ventes") })),
    orders: many(out("int", { label: text("Orders", "Bestellungen", "Pedidos", "Commandes") })),
    total_sales: out("string", { label: text("Sales in all", "Umsatz insgesamt", "Ventas en total", "Ventes en tout") }),
    total_orders: out("int", { label: text("Orders in all", "Bestellungen insgesamt", "Pedidos en total", "Commandes en tout") }),
    currency: out("string", { label: text("Currency", "Währung", "Moneda", "Devise") }),
    ...UNAVAILABLE,
  },
  steps: [
    SHOP_CLOCK,
    {
      name: "orders",
      request: graphql(
        `query ($q: String!, $after: String) {
           orders(first: 100, after: $after, query: $q, sortKey: CREATED_AT) {
             pageInfo { hasNextPage endCursor }
             nodes { createdAt cancelledAt currentTotalPriceSet { shopMoney { amount } } }
           }
         }`,
        `(
          $offset := ${OFFSET};
          ${STORE_DAYS};
          {"q": "test:false created_at:>=" & $fromMillis($start(${days(31, 7)} - 1), "${SEARCH_TIME}")}
        )`,
        { paging: pages("orders") }
      ),
    },
  ],
  errors: SHOPIFY_ERRORS,
  map: `(
    $offset := ${OFFSET};
    ${STORE_DAYS};
    $span := ${days(31, 7)};
    $placed := steps.orders.body[$type($) = "object" and $not($exists(cancelledAt) and cancelledAt)].{
      "day": $day(createdAt),
      "amount": $number(currentTotalPriceSet.shopMoney.amount)
    };
    $days := [0..($span - 1)].$fromMillis($start($span - 1 - $) + $shift, "[Y0001]-[M01]-[D01]");
    $money := function($amounts) { $string($round($sum([$amounts]), 2)) };
    {
      "days": [$days],
      "sales": [$days.($d := $; $money($placed[day = $d].amount))],
      "orders": [$days.($d := $; $count($placed[day = $d]))],
      "total_sales": $money($placed.amount),
      "total_orders": $count($placed),
      "currency": steps.shop.body.data.shop.currencyCode
    }
  )`,
});

const WAITING_RETURNS = {
  order_ids: ORDER_IDS,
  names: ORDER_NAMES,
  placed_at: PLACED,
  urls: URLS,
  ...COUNT_OUT,
  ...TOTAL_OUT,
  ...UNAVAILABLE,
};

/** Orders the store's search finds, oldest first, with how many it finds in all. */
function ordersWaiting(search: string) {
  return {
    request: graphql(
      `query ($n: Int!, $q: String!) {
         orders(first: $n, query: $q, sortKey: CREATED_AT) { nodes { ${ORDER_FIELDS} } }
         ordersCount(query: $q) { count }
       }`,
      `{"n": ${limit(250, 50)}, "q": ${quote(search)}}`
    ),
    errors: SHOPIFY_ERRORS,
    map: `$merge([${orderRows("response.body.data.orders.nodes")}, {"total": response.body.data.ordersCount.count}])`,
  };
}

export const ordersToFulfil = defineEndpoint({
  direction: "read",
  label: text("Orders to fulfil", "Zu versendende Bestellungen", "Pedidos por preparar", "Commandes à traiter"),
  description: text(
    "Open orders not yet fulfilled, or fulfilled in part, across every location, oldest first.",
    "Offene Bestellungen, die noch nicht oder nur teilweise versendet sind, über alle Standorte, die ältesten zuerst.",
    "Pedidos abiertos aún sin preparar, o preparados en parte, en todas las ubicaciones, los más antiguos primero.",
    "Commandes ouvertes pas encore traitées, ou en partie, sur tous les emplacements, les plus anciennes d'abord."
  ),
  group: "orders",
  ...PUBLIC_READ,
  cache_ttl_seconds: 120,
  params: { ...LIMIT_IN },
  returns: WAITING_RETURNS,
  ...ordersWaiting("status:open (fulfillment_status:unfulfilled OR fulfillment_status:partial)"),
});

/**
 * One location's open fulfilment orders: what it has been assigned to send.
 * Shopify shows them only to an app the store has granted its fulfilment
 * order access, which it asks for apart from the rest; until then this
 * answers not authorized.
 */
export const fulfilAtLocation = defineEndpoint({
  direction: "read",
  label: text("Orders to fulfil at a location", "Zu versendende Bestellungen eines Standorts", "Pedidos por preparar en una ubicación", "Commandes à traiter d'un emplacement"),
  description: text(
    "The orders one location has been assigned to send and has not finished, oldest first. Needs the store to grant access to fulfilment orders.",
    "Die Bestellungen, die ein Standort versenden soll und noch nicht fertig hat, die ältesten zuerst. Der Shop muss Zugriff auf Versandaufträge gewähren.",
    "Los pedidos que una ubicación debe enviar y aún no ha terminado, los más antiguos primero. La tienda debe dar acceso a los pedidos de preparación.",
    "Les commandes qu'un emplacement doit expédier et n'a pas terminées, les plus anciennes d'abord. La boutique doit accorder l'accès aux ordres de traitement."
  ),
  group: "orders",
  ...PUBLIC_READ,
  cache_ttl_seconds: 120,
  params: { location_id: { ...LOCATION.location_id, required: true }, ...LIMIT_IN },
  returns: { order_ids: ORDER_IDS, names: ORDER_NAMES, placed_at: PLACED, urls: URLS, ...COUNT_OUT, ...UNAVAILABLE },
  request: graphql(
    `query ($n: Int!, $q: String!) {
       fulfillmentOrders(first: $n, query: $q) { nodes { order { ${ORDER_FIELDS} } } }
     }`,
    `{"n": ${limit(250, 50)}, "q": "assigned_location_id:" & ${tail("params.location_id")} & " (status:open OR status:in_progress)"}`
  ),
  ...needs(SHOPIFY_ERRORS, NEEDS_ID("location_id", "Location", "location-required")),
  map: `(
    $orders := response.body.data.fulfillmentOrders.nodes.order;
    $once := $orders[$type($) = "object" and $type(id) = "string"]{id: $[0]}.*;
    ${orderRows("$sort($once, function($l, $r) { $l.createdAt > $r.createdAt })")}
  )`,
});

export const returnsWaiting = defineEndpoint({
  direction: "read",
  label: text("Returns waiting", "Wartende Rücksendungen", "Devoluciones pendientes", "Retours en attente"),
  description: text(
    "Orders with a return requested and not yet approved or declined, oldest first.",
    "Bestellungen mit einer angefragten Rücksendung, die noch weder genehmigt noch abgelehnt ist, die ältesten zuerst.",
    "Pedidos con una devolución solicitada aún sin aprobar ni rechazar, los más antiguos primero.",
    "Commandes avec un retour demandé ni approuvé ni refusé, les plus anciennes d'abord."
  ),
  group: "orders",
  ...PUBLIC_READ,
  cache_ttl_seconds: 120,
  params: { ...LIMIT_IN },
  returns: WAITING_RETURNS,
  ...ordersWaiting("return_status:return_requested"),
});

/**
 * Summed from the line items of the window's orders, newest first: Shopify
 * reports no best sellers to an app without access to customers' details.
 * Two hundred and fifty orders are read, and twenty-five items of each, which
 * keeps every page within what one Shopify query may cost.
 */
export const bestSellers = defineEndpoint({
  direction: "read",
  label: text("Best sellers", "Bestseller", "Más vendidos", "Meilleures ventes"),
  description: text(
    "The products sold most in the last days, by units after returns, from up to the 250 latest orders.",
    "Die in den letzten Tagen meistverkauften Produkte, nach Stück nach Rücksendungen, aus bis zu den 250 neuesten Bestellungen.",
    "Los productos más vendidos en los últimos días, por unidades tras devoluciones, de hasta los 250 pedidos más recientes.",
    "Les produits les plus vendus ces derniers jours, en unités après retours, sur au plus les 250 dernières commandes."
  ),
  group: "orders",
  ...PUBLIC_READ,
  cache_ttl_seconds: 900,
  params: { ...DAYS_IN, ...LIMIT_IN },
  returns: {
    titles: many(out("string", { label: text("Product", "Produkt", "Producto", "Produit") })),
    units: many(out("int", { label: text("Units", "Stück", "Unidades", "Unités") })),
    orders_read: out("int", { label: text("Orders read", "Gelesene Bestellungen", "Pedidos leídos", "Commandes lues") }),
    ...COUNT_OUT,
    ...UNAVAILABLE,
  },
  request: graphql(
    `query ($q: String!, $after: String) {
       orders(first: 25, after: $after, query: $q, sortKey: CREATED_AT, reverse: true) {
         pageInfo { hasNextPage endCursor }
         nodes { cancelledAt lineItems(first: 25) { nodes { title currentQuantity } } }
       }
     }`,
    `{"q": "test:false created_at:>=" & $fromMillis($millis() - ${days(90, 30)} * 86400000, "${SEARCH_TIME}")}`,
    { paging: pages("orders") }
  ),
  errors: SHOPIFY_ERRORS,
  map: `(
    $orders := response.body[$type($) = "object"];
    $items := $orders[$not($exists(cancelledAt) and cancelledAt)].lineItems.nodes[$type(title) = "string" and currentQuantity > 0];
    $by := $items{title: $sum(currentQuantity)};
    $most := ${limit(50, 10)};
    $top := $filter(
      $sort($keys($by), function($l, $r) { $lookup($by, $l) < $lookup($by, $r) }),
      function($v, $i) { $i < $most }
    );
    {
      "titles": [$top],
      "units": [$top.$lookup($by, $)],
      "orders_read": $count($orders),
      "count": $count($top)
    }
  )`,
});

/** What one order answers, and what a task's link to it is made from. */
const ORDER_OUT = {
  order_id: ID_OUT(text("Order", "Bestellung", "Pedido", "Commande")),
  name: out("string", { label: text("Order number", "Bestellnummer", "Número de pedido", "Numéro de commande") }),
  payment: out("string", { label: PAYMENT_LABEL }),
  fulfilment: out("string", { label: FULFILMENT_LABEL }),
  return: out("string", { label: RETURN_LABEL }),
  cancelled: out("bool", { label: text("Cancelled", "Storniert", "Cancelado", "Annulée") }),
  total: out("string", { label: text("Total", "Summe", "Total", "Total") }),
  currency: out("string", { label: text("Currency", "Währung", "Moneda", "Devise") }),
  placed_at: out("datetime", { label: text("Placed", "Aufgegeben", "Realizado", "Passée") }),
  url: out("url"),
  store: out("string", { label: text("Store", "Shop", "Tienda", "Boutique") }),
};

export const getOrder = defineEndpoint({
  direction: "read",
  label: text("An order", "Eine Bestellung", "Un pedido", "Une commande"),
  description: text(
    "One order by its number, with its payment, fulfilment and return.",
    "Eine Bestellung nach ihrer Nummer, mit Zahlung, Versand und Rücksendung.",
    "Un pedido por su número, con su pago, su preparación y su devolución.",
    "Une commande par son numéro, avec son paiement, son traitement et son retour."
  ),
  group: "orders",
  ...PUBLIC_READ,
  cache_ttl_seconds: 30,
  params: ORDER_NUMBER,
  returns: { ...ORDER_OUT, ...UNAVAILABLE },
  request: graphql(
    `query ($q: String!) { orders(first: 5, query: $q) { nodes { ${ORDER_FIELDS} } } }`,
    `{"q": "name:" & $string(params.number)}`
  ),
  ...needs(SHOPIFY_ERRORS, [`$not($type(params.number) = "number" and params.number > 0)`, "number-required"]),
  // Shopify's search may find more than the one order: the order kept is the
  // one whose number, without the store's own prefix and suffix, is the one
  // asked for.
  map: `(
    ${STATE};
    $wanted := $string(params.number);
    $order := response.body.data.orders.nodes[$type(name) = "string" and $replace(name, /[^0-9]/, "") = $wanted][0];
    $order ? $merge([
      {
        "order_id": $order.id,
        "name": $order.name,
        "cancelled": $exists($order.cancelledAt) and $boolean($order.cancelledAt),
        "total": $order.currentTotalPriceSet.shopMoney.amount,
        "currency": $order.currentTotalPriceSet.shopMoney.currencyCode,
        "placed_at": $order.createdAt,
        "url": ${orderUrl("connections.store.domain", "$order.id")},
        "store": connections.store.domain
      },
      $state($order.displayFinancialStatus, $order.displayFulfillmentStatus, $order.returnStatus)
    ]) : {"unavailable": "not-found"}
  )`,
});

/**
 * The orders changed since a time, the latest hundred, for the schedule that
 * keeps the orders tasks link current. With no time, the last day's.
 */
export const updatedOrders = defineEndpoint({
  direction: "read",
  label: text("Orders changed lately", "Kürzlich geänderte Bestellungen", "Pedidos cambiados hace poco", "Commandes modifiées récemment"),
  description: text(
    "The orders changed since a time, latest first, with their payment, fulfilment and return.",
    "Die seit einem Zeitpunkt geänderten Bestellungen, die neuesten zuerst, mit Zahlung, Versand und Rücksendung.",
    "Los pedidos cambiados desde un momento, los más recientes primero, con su pago, su preparación y su devolución.",
    "Les commandes modifiées depuis un moment, les plus récentes d'abord, avec leur paiement, leur traitement et leur retour."
  ),
  group: "orders",
  ...PUBLIC_READ,
  params: { since: param("datetime", text("Since", "Seit", "Desde", "Depuis")) },
  returns: {
    order_ids: ORDER_IDS,
    names: ORDER_NAMES,
    placed_at: PLACED,
    urls: URLS,
    payments: many(out("string", { label: PAYMENT_LABEL })),
    fulfilments: many(out("string", { label: FULFILMENT_LABEL })),
    returns: many(out("string", { label: RETURN_LABEL })),
    ...COUNT_OUT,
    ...UNAVAILABLE,
  },
  request: graphql(
    `query ($q: String!) { orders(first: 100, query: $q, sortKey: UPDATED_AT, reverse: true) { nodes { ${ORDER_FIELDS} } } }`,
    `{"q": "updated_at:>=" & $fromMillis(params.since ? $toMillis(params.since) : $millis() - 86400000, "${SEARCH_TIME}")}`
  ),
  errors: SHOPIFY_ERRORS,
  map: orderRows("response.body.data.orders.nodes", {
    payments: `$type(displayFinancialStatus) = "string" ? $lowercase(displayFinancialStatus) : ""`,
    fulfilments: `$type(displayFulfillmentStatus) = "string" ? $lowercase(displayFulfillmentStatus) : ""`,
    returns: `$type(returnStatus) = "string" ? $lowercase(returnStatus) : ""`,
  }),
});

// --- writes ------------------------------------------------------------------------

export const tagOrder = defineEndpoint({
  direction: "write",
  label: text("Tag an order", "Bestellung taggen", "Etiquetar un pedido", "Étiqueter une commande"),
  description: text(
    "Adds tags to an order, keeping the ones it has.",
    "Fügt einer Bestellung Tags hinzu und behält die vorhandenen.",
    "Añade etiquetas a un pedido y conserva las que ya tiene.",
    "Ajoute des étiquettes à une commande en gardant celles qu'elle a."
  ),
  group: "orders",
  ...PUBLIC_WRITE,
  params: {
    ...ORDER,
    tags: param("string", text("Tags", "Tags", "Etiquetas", "Étiquettes"), { list: true, required: true }),
  },
  returns: { order_id: ORDER_OUT.order_id },
  identity: ORDER_IDENTITY,
  request: graphql(
    `mutation ($id: ID!, $tags: [String!]!) { tagsAdd(id: $id, tags: $tags) { node { id } userErrors { field message } } }`,
    `{"id": params.order_id, "tags": [params.tags]}`,
    { connection: PER_ACTOR }
  ),
  ...needs(WRITE_ERRORS, NEEDS_ID("order_id", "Order", "order-required"), NEEDS("tags", "tags-required")),
  map: `{"order_id": response.body.data.tagsAdd.node.id}`,
});

export const noteOrder = defineEndpoint({
  direction: "write",
  label: text("Note an order", "Notiz zur Bestellung", "Anotar un pedido", "Annoter une commande"),
  description: text(
    "Writes an order's note, in place of the one it has.",
    "Schreibt die Notiz einer Bestellung, anstelle der vorhandenen.",
    "Escribe la nota de un pedido, en lugar de la que tiene.",
    "Écrit la note d'une commande, à la place de celle qu'elle a."
  ),
  group: "orders",
  ...PUBLIC_WRITE,
  params: {
    ...ORDER,
    note: param("string", text("Note", "Notiz", "Nota", "Note"), { required: true }),
  },
  returns: { order_id: ORDER_OUT.order_id },
  identity: ORDER_IDENTITY,
  request: graphql(
    `mutation ($input: OrderInput!) { orderUpdate(input: $input) { order { id } userErrors { field message } } }`,
    `{"input": {"id": params.order_id, "note": params.note}}`,
    { connection: PER_ACTOR }
  ),
  ...needs(WRITE_ERRORS, NEEDS_ID("order_id", "Order", "order-required"), NEEDS("note", "note-required")),
  map: `{"order_id": response.body.data.orderUpdate.order.id}`,
});
