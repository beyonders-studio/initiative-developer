/** Each day's sales over the tile's days, by the store's own calendar. */

import type { RenderContext, Scene, WidgetConfig, WidgetData } from "initiative-plugin-sdk/widget";

import type { salesByDay } from "../endpoints/orders.js";
import { missing } from "./missing.js";
import { say } from "./words.js";

export function render(data: WidgetData<typeof salesByDay>, _config: WidgetConfig, context: RenderContext): Scene {
  const nothing = missing(data.values, context.locale);
  if (nothing) return nothing;
  const currency = data.values.currency;
  return {
    v: 1,
    scene: {
      kind: "series",
      mark: "bar",
      xTime: "day",
      yLabel: currency || undefined,
      series: [
        {
          name: say(context.locale, { en: "Sales", de: "Umsatz", es: "Ventas", fr: "Ventes" }),
          points: data.rows.map((row) => ({ x: Date.parse(`${row.days}T00:00:00Z`), y: Number(row.sales) || 0 })),
        },
      ],
    },
  };
}
