/** Orders waiting on the store, oldest first, with how many wait in all. */

import type { RenderContext, Scene, WidgetConfig, WidgetData } from "initiative-plugin-sdk/widget";

import type { ordersToFulfil } from "../endpoints/orders.js";
import { empty, missing } from "./missing.js";

export function render(data: WidgetData<typeof ordersToFulfil>, _config: WidgetConfig, context: RenderContext): Scene {
  const nothing = missing(data.values, context.locale);
  if (nothing) return nothing;
  if (!data.rows.length) {
    return empty(context.locale, { en: "No orders waiting", de: "Keine wartenden Bestellungen", es: "No hay pedidos pendientes", fr: "Aucune commande en attente" });
  }
  const total = data.values.total;
  return {
    v: 1,
    scene: {
      kind: "list",
      items: data.rows.slice(0, 10).map((row) => ({
        title: row.names || "",
        ...(row.placed_at ? { date: Date.parse(row.placed_at) } : {}),
      })),
      total: typeof total === "number" ? total : data.rows.length,
    },
  };
}
