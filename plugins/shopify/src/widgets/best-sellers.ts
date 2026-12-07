/** The products sold most over the tile's days, by units. */

import type { RenderContext, Scene, WidgetConfig, WidgetData } from "initiative-plugin-sdk/widget";

import type { bestSellers } from "../endpoints/orders.js";
import { empty, missing } from "./missing.js";
import { say } from "./words.js";

export function render(data: WidgetData<typeof bestSellers>, _config: WidgetConfig, context: RenderContext): Scene {
  const nothing = missing(data.values, context.locale);
  if (nothing) return nothing;
  if (!data.rows.length) {
    return empty(context.locale, { en: "Nothing sold in this window", de: "In diesem Zeitraum nichts verkauft", es: "Nada vendido en este periodo", fr: "Rien de vendu sur cette période" });
  }
  return {
    v: 1,
    scene: {
      kind: "series",
      mark: "bar",
      horizontal: true,
      series: [
        {
          name: say(context.locale, { en: "Units", de: "Stück", es: "Unidades", fr: "Unités" }),
          points: data.rows.map((row) => ({ x: row.titles || "", y: typeof row.units === "number" ? row.units : 0 })),
        },
      ],
    },
  };
}
