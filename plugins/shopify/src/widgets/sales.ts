/** The store's sales over the tile's days, with how many orders made them. */

import type { RenderContext, Scene, WidgetConfig, WidgetData } from "initiative-plugin-sdk/widget";

import type { salesByDay } from "../endpoints/orders.js";
import { missing } from "./missing.js";
import { say } from "./words.js";

export function render(data: WidgetData<typeof salesByDay>, _config: WidgetConfig, context: RenderContext): Scene {
  const nothing = missing(data.values, context.locale);
  if (nothing) return nothing;
  const { total_sales, total_orders, currency } = data.values;
  const orders = typeof total_orders === "number" ? total_orders : 0;
  return {
    v: 1,
    scene: {
      kind: "metric",
      value: Number(total_sales) || 0,
      label: `${say(context.locale, { en: "Sales", de: "Umsatz", es: "Ventas", fr: "Ventes" })}${currency ? ` (${currency})` : ""}`,
      caption: say(context.locale, {
        en: orders === 1 ? "1 order" : `${orders} orders`,
        de: orders === 1 ? "1 Bestellung" : `${orders} Bestellungen`,
        es: orders === 1 ? "1 pedido" : `${orders} pedidos`,
        fr: orders === 1 ? "1 commande" : `${orders} commandes`,
      }),
    },
  };
}
