/** Merged pull requests no full release has shipped yet, oldest merge first, with how long each has waited. */

import type { RenderContext, Scene, WidgetConfig, WidgetData } from "initiative-plugin-sdk/widget";

import type { mergedWork } from "../endpoints/releases.js";
import { missing } from "./missing.js";
import { say } from "./words.js";

export function render(data: WidgetData<typeof mergedWork>, _config: WidgetConfig, context: RenderContext): Scene {
  const nothing = missing(data.values, context.locale);
  if (nothing) return nothing;
  const now = Date.now();
  const waiting = data.rows
    .map((row) => ({ ...row, merged: Date.parse(row.merged_at ?? "") }))
    .filter((row) => !row.tags && !Number.isNaN(row.merged))
    .sort((a, b) => a.merged - b.merged);
  if (!waiting.length) {
    return {
      v: 1,
      scene: {
        kind: "empty",
        message: say(context.locale, {
          en: "Nothing merged is waiting to ship",
          de: "Nichts Gemergtes wartet auf ein Release",
          es: "Nada fusionado está pendiente de salir",
          fr: "Rien de fusionné n'attend de sortir",
        }),
      },
    };
  }
  return {
    v: 1,
    scene: {
      kind: "table",
      columns: [
        { key: "number", label: "#", align: "end" },
        { key: "title", label: say(context.locale, { en: "Pull request", de: "Pull Request", es: "Pull request", fr: "Pull request" }) },
        { key: "merged", label: say(context.locale, { en: "Merged", de: "Gemergt", es: "Fusionada", fr: "Fusionnée" }), format: "date" },
        {
          key: "waited",
          label: say(context.locale, { en: "Waiting", de: "Wartezeit", es: "Espera", fr: "Attente" }),
          align: "end",
          format: "duration",
        },
      ],
      rows: waiting.map((row) => ({
        number: row.numbers || "",
        title: row.titles || "",
        merged: row.merged,
        waited: now - row.merged,
      })),
    },
  };
}
