/** Variants running low, lowest first: what each has available, red at none. */

import type { RenderContext, Scene, WidgetConfig, WidgetData } from "initiative-plugin-sdk/widget";

import type { lowStock } from "../endpoints/stock.js";
import { empty, missing } from "./missing.js";
import { say } from "./words.js";

export function render(data: WidgetData<typeof lowStock>, _config: WidgetConfig, context: RenderContext): Scene {
  const nothing = missing(data.values, context.locale);
  if (nothing) return nothing;
  if (!data.rows.length) {
    return empty(context.locale, { en: "Nothing is running low", de: "Nichts wird knapp", es: "No queda poco de nada", fr: "Rien n'est bientôt épuisé" });
  }
  return {
    v: 1,
    scene: {
      kind: "table",
      columns: [
        { key: "product", label: say(context.locale, { en: "Product", de: "Produkt", es: "Producto", fr: "Produit" }) },
        { key: "variant", label: say(context.locale, { en: "Variant", de: "Variante", es: "Variante", fr: "Variante" }) },
        { key: "available", label: say(context.locale, { en: "Available", de: "Verfügbar", es: "Disponible", fr: "Disponible" }), align: "end" },
      ],
      rows: data.rows.slice(0, 10).map((row) => {
        const available = typeof row.available === "number" ? row.available : 0;
        return {
          product: row.products || "",
          variant: row.variants === "Default Title" ? "" : row.variants || "",
          available: { value: available, tone: available <= 0 ? "negative" : "warning" },
        };
      }),
    },
  };
}
