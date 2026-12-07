/**
 * Linking a store's orders to tasks. A task keeps its orders in one of the
 * plug-in's fields, a list of links found by their ref, the order's id at
 * Shopify (`gid://shopify/Order/<number>`), each showing the order's payment,
 * fulfilment and return. Initiative keeps them current from Shopify's
 * webhooks and a schedule. A task that links an order also keeps the store's
 * domain under a key no field shows, so uninstalling the app unlinks every
 * order from every task holding it.
 *
 * Every expression here runs in Initiative, as the install.
 */

import { CAPS, type Action, type Expression, type Field, type Part, type Setting } from "initiative-plugin-sdk/manifest";

import { gid, orderUrl, quote, STATE } from "./endpoints/support.js";
import { ACTION, FIELD, FULFILMENT_LABEL, PAYMENT_LABEL, READ, RETURN_LABEL, SHOP, STORE_KEY, text } from "./vocabulary.js";

/** Whether a webhook delivery is about one of Shopify's `topics`. */
export function topic(...topics: string[]): Expression {
  return topics.length === 1
    ? `headers."x-shopify-topic" = ${quote(topics[0])}`
    : `headers."x-shopify-topic" in ${JSON.stringify(topics)}`;
}

/** Every task on which the install holds `$ref` among its orders. */
const HOLDERS = `{"holding": {"key": ${quote(FIELD.orders)}, "value": $ref}}`;

/** An order's link: `$ref`, its page, its number, and the facets of its state given. */
const orderLink = (url: Expression, name: Expression, state: Expression): Expression =>
  `{"ref": $ref, "url": ${url}, "text": ${name}, "state": ${state}}`;

// --- webhooks ------------------------------------------------------------------------

/**
 * An order webhook's change: the order's link, as the webhook says it is, on
 * every task that holds it. Shopify's webhooks name no return, and an order
 * nobody has fulfilled has no fulfilment status in them.
 */
export const REFRESH_ORDER = `(
  ${STATE};
  $ref := payload.admin_graphql_api_id;
  $type($ref) = "string" and $type(payload.name) = "string" ? [{
    "target": ${HOLDERS},
    "upsert": {${quote(FIELD.orders)}: [${orderLink(
      orderUrl("connection.domain", "$ref"),
      "payload.name",
      `$state(payload.financial_status, payload.fulfillment_status ? payload.fulfillment_status : "unfulfilled", null)`
    )}]}
  }]
)`;

/** A return requested on an order: its link shows it, on every task that holds it. */
export const RETURN_REQUESTED = `(
  $ref := payload.order.admin_graphql_api_id;
  $type($ref) = "string" ? [{"target": ${HOLDERS}, "upsert": {${quote(FIELD.orders)}: [{"ref": $ref, "state": {"return": "return_requested"}}]}}]
)`;

/** What Shopify's webhooks change of the links beside the ones that announce something. */
export const LINK_EVENTS = [
  // Any other change to an order.
  { when: topic("orders/updated"), write: REFRESH_ORDER },
  // The store uninstalled the app: every task holding the store forgets its orders.
  {
    when: topic("app/uninstalled"),
    write: `[{
      "target": {"holding": {"key": ${quote(STORE_KEY)}, "value": connection.domain}},
      "set": {${quote(FIELD.orders)}: null, ${quote(STORE_KEY)}: null}
    }]`,
  },
  // Shopify asks for a customer's orders to be forgotten: each is unlinked
  // wherever it is linked. An id Initiative cannot write exactly is none.
  {
    when: topic("customers/redact"),
    write: `[$filter(
      [payload.orders_to_redact.${gid("Order", "$")}][$type($) = "string"],
      function($ref, $i) { $i < ${CAPS.writeTargets} }
    ).($ref := $; {"target": ${HOLDERS}, "remove": {${quote(FIELD.orders)}: [$ref]}})]`,
  },
];

// --- the schedule -----------------------------------------------------------------

/** How often the links are re-read, and the overlap each read keeps with the last. */
const EVERY_MINUTES = 15;

/**
 * Every quarter of an hour, the orders changed since the last run are re-read
 * and every task holding one is told where it stands, so a webhook lost on
 * the way is made good. Reading one twice changes nothing.
 */
export const SCHEDULES = {
  refresh: {
    every: `${EVERY_MINUTES}m`,
    endpoint: READ.updatedOrders,
    params: `since ? {"since": $fromMillis($toMillis(since) - ${EVERY_MINUTES * 60000})} : {}`,
    write: `(
      ${STATE};
      [$map(result.order_ids, function($id, $i) {(
        $ref := $id;
        {
          "target": ${HOLDERS},
          "upsert": {${quote(FIELD.orders)}: [${orderLink(
            "result.urls[$i]",
            "result.names[$i]",
            "$state(result.payments[$i], result.fulfilments[$i], result.returns[$i])"
          )}]}
        }
      )})]
    )`,
  },
} as const;

// --- on a task ---------------------------------------------------------------------

export const FIELDS = {
  [FIELD.orders]: {
    name: text("Shopify orders", "Shopify-Bestellungen", "Pedidos de Shopify", "Commandes Shopify"),
    kind: "link",
    list: true,
    on: ["task"],
    description: text(
      "The store's orders this task is about, with their payment, fulfilment and return.",
      "Die Bestellungen des Shops, um die es in dieser Aufgabe geht, mit Zahlung, Versand und Rücksendung.",
      "Los pedidos de la tienda de los que trata esta tarea, con su pago, su preparación y su devolución.",
      "Les commandes de la boutique dont parle cette tâche, avec leur paiement, leur traitement et leur retour."
    ),
    states: {
      payment: {
        name: PAYMENT_LABEL,
        values: {
          pending: { label: text("Payment pending", "Zahlung ausstehend", "Pago pendiente", "Paiement en attente"), tone: "warning" },
          authorized: { label: text("Authorized", "Autorisiert", "Autorizado", "Autorisé"), tone: "accent" },
          partially_paid: { label: text("Partly paid", "Teilweise bezahlt", "Pagado en parte", "Payé en partie"), tone: "warning" },
          paid: { label: text("Paid", "Bezahlt", "Pagado", "Payé"), tone: "positive" },
          partially_refunded: {
            label: text("Partly refunded", "Teilweise erstattet", "Reembolsado en parte", "Remboursé en partie"),
            tone: "muted",
          },
          refunded: { label: text("Refunded", "Erstattet", "Reembolsado", "Remboursé"), tone: "muted" },
          voided: { label: text("Voided", "Storniert", "Anulado", "Annulé"), tone: "muted" },
          expired: { label: text("Expired", "Abgelaufen", "Caducado", "Expiré"), tone: "negative" },
        },
      },
      fulfilment: {
        name: FULFILMENT_LABEL,
        values: {
          unfulfilled: { label: text("Unfulfilled", "Nicht versendet", "Sin preparar", "Non traitée"), tone: "warning" },
          partially_fulfilled: {
            label: text("Partly fulfilled", "Teilweise versendet", "Preparado en parte", "Traitée en partie"),
            tone: "warning",
          },
          in_progress: { label: text("In progress", "In Bearbeitung", "En curso", "En cours"), tone: "accent" },
          scheduled: { label: text("Scheduled", "Geplant", "Programado", "Planifiée"), tone: "muted" },
          on_hold: { label: text("On hold", "Angehalten", "En espera", "En attente"), tone: "negative" },
          fulfilled: { label: text("Fulfilled", "Versendet", "Preparado", "Traitée"), tone: "positive" },
          request_declined: { label: text("Request declined", "Anfrage abgelehnt", "Solicitud rechazada", "Demande refusée"), tone: "negative" },
          fulfillment_not_required: {
            label: text("Nothing to send", "Nichts zu versenden", "Nada que enviar", "Rien à expédier"),
            tone: "muted",
          },
        },
      },
      return: {
        name: RETURN_LABEL,
        values: {
          no_return: { label: text("No return", "Keine Rücksendung", "Sin devolución", "Aucun retour"), tone: "muted" },
          return_requested: { label: text("Return requested", "Rücksendung angefragt", "Devolución solicitada", "Retour demandé"), tone: "warning" },
          in_progress: { label: text("Return in progress", "Rücksendung läuft", "Devolución en curso", "Retour en cours"), tone: "accent" },
          inspection_complete: {
            label: text("Return inspected", "Rücksendung geprüft", "Devolución revisada", "Retour inspecté"),
            tone: "accent",
          },
          returned: { label: text("Returned", "Zurückgesendet", "Devuelto", "Retourné"), tone: "positive" },
          return_failed: { label: text("Return failed", "Rücksendung fehlgeschlagen", "Devolución fallida", "Retour échoué"), tone: "negative" },
        },
      },
    },
    actions: [ACTION.unlink],
  },
} satisfies Record<string, Omit<Field, "key">>;

export const SETTINGS = {
  [SHOP]: {
    type: "string",
    label: text("Store", "Shop", "Tienda", "Boutique"),
    description: text(
      "The store's name in its Shopify address, as in name.myshopify.com. Connecting from Shopify fills it in.",
      "Der Name des Shops in seiner Shopify-Adresse, wie in name.myshopify.com. Verbinden aus Shopify füllt ihn aus.",
      "El nombre de la tienda en su dirección de Shopify, como en nombre.myshopify.com. Conectar desde Shopify lo rellena.",
      "Le nom de la boutique dans son adresse Shopify, comme dans nom.myshopify.com. Connecter depuis Shopify le remplit."
    ),
  },
} satisfies Record<string, Omit<Setting, "key">>;

export const PARTS = {
  shopify: {
    name: text("Shopify", "Shopify", "Shopify", "Shopify"),
    on: ["task"],
    description: text(
      "The task's orders, and linking another by its number.",
      "Die Bestellungen der Aufgabe, und eine weitere nach ihrer Nummer verknüpfen.",
      "Los pedidos de la tarea, y vincular otro por su número.",
      "Les commandes de la tâche, et en lier une autre par son numéro."
    ),
    tree: {
      type: "section",
      props: { title: text("Shopify", "Shopify", "Shopify", "Shopify") },
      children: [
        { type: "field", props: { field: FIELD.orders } },
        { type: "button", props: { action: ACTION.linkOrder, variant: "secondary" } },
      ],
    },
  },
} satisfies Record<string, Omit<Part, "id">>;

export const ACTIONS = {
  [ACTION.linkOrder]: {
    name: text("Link an order", "Bestellung verknüpfen", "Vincular un pedido", "Lier une commande"),
    // A read: the action keeps what it fetches.
    endpoint: READ.getOrder,
    params: ["number"],
    on: ["task"],
    menu: true,
    write: `(
      $ref := result.order_id;
      {
        "upsert": {${quote(FIELD.orders)}: [${orderLink(
          "result.url",
          "result.name",
          `$merge([
            result.payment ? {"payment": result.payment},
            result.fulfilment ? {"fulfilment": result.fulfilment},
            result.return ? {"return": result.return}
          ])`
        )}]},
        "set": {${quote(STORE_KEY)}: result.store}
      }
    )`,
  },
  [ACTION.unlink]: {
    name: text("Unlink", "Verknüpfung lösen", "Desvincular", "Délier"),
    on: ["task"],
    write: `$type(element) = "string" ? {"remove": {${quote(FIELD.orders)}: [element]}}`,
  },
} satisfies Record<string, Omit<Action, "id">>;

// --- help --------------------------------------------------------------------------

export const HELP = text(
  [
    "**Orders on tasks.** **Link an order** on a task adds one of the store's orders by its number, such as 1001. The task's Shopify section shows each linked order with its payment, fulfilment and return, kept current as the order changes in Shopify, within about 15 minutes.",
    "",
    "- **Unlink** takes an order off the task.",
    "- Uninstalling the app in Shopify unlinks every order of the store from every task.",
    "- Only an order's number and its state are kept, never anything about the customer.",
  ].join("\n"),
  [
    "**Bestellungen an Aufgaben.** **Bestellung verknüpfen** an einer Aufgabe fügt eine Bestellung des Shops nach ihrer Nummer hinzu, etwa 1001. Der Shopify-Bereich der Aufgabe zeigt jede verknüpfte Bestellung mit Zahlung, Versand und Rücksendung, aktuell gehalten, wenn sich die Bestellung in Shopify ändert, innerhalb von etwa 15 Minuten.",
    "",
    "- **Verknüpfung lösen** nimmt eine Bestellung von der Aufgabe.",
    "- Wird die App in Shopify deinstalliert, werden alle Bestellungen des Shops von allen Aufgaben gelöst.",
    "- Gespeichert werden nur die Nummer und der Stand einer Bestellung, nie etwas über die Kundschaft.",
  ].join("\n"),
  [
    "**Pedidos en las tareas.** **Vincular un pedido** en una tarea añade uno de los pedidos de la tienda por su número, como 1001. La sección de Shopify de la tarea muestra cada pedido vinculado con su pago, su preparación y su devolución, al día a medida que el pedido cambia en Shopify, en unos 15 minutos.",
    "",
    "- **Desvincular** quita un pedido de la tarea.",
    "- Desinstalar la app en Shopify desvincula todos los pedidos de la tienda de todas las tareas.",
    "- Solo se guardan el número y el estado de un pedido, nunca nada sobre el cliente.",
  ].join("\n"),
  [
    "**Des commandes sur les tâches.** **Lier une commande** sur une tâche ajoute une commande de la boutique par son numéro, comme 1001. La section Shopify de la tâche affiche chaque commande liée avec son paiement, son traitement et son retour, tenus à jour quand la commande change dans Shopify, en 15 minutes environ.",
    "",
    "- **Délier** retire une commande de la tâche.",
    "- Désinstaller l'app dans Shopify délie toutes les commandes de la boutique de toutes les tâches.",
    "- Seuls le numéro et l'état d'une commande sont gardés, jamais rien sur le client.",
  ].join("\n")
);
