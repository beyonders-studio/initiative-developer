/**
 * Full releases a week: the last twelve weeks as bars, this one so far last,
 * under the average of the last four weeks. A published release stands for a
 * deploy; a pre-release does not.
 */

import type { RenderContext, Scene, WidgetConfig, WidgetData } from "initiative-plugin-sdk/widget";

import type { listReleases } from "../endpoints/releases.js";
import { missing } from "./missing.js";
import { DAY, WEEK, weekOf } from "./weeks.js";
import { say } from "./words.js";

export function render(data: WidgetData<typeof listReleases>, _config: WidgetConfig, context: RenderContext): Scene {
  const nothing = missing(data.values, context.locale);
  if (nothing) return nothing;
  const now = Date.now();
  const weeks: Record<string, number> = {};
  for (let back = 11; back >= 0; back -= 1) weeks[weekOf(now - back * WEEK)] = 0;
  let recent = 0;
  for (const row of data.rows) {
    const published = Date.parse(row.published_at ?? "");
    if (row.prereleases || Number.isNaN(published)) continue;
    const week = weekOf(published);
    if (week in weeks) weeks[week] += 1;
    if (published > now - 28 * DAY && published <= now) recent += 1;
  }
  if (!Object.values(weeks).some(Boolean)) {
    return {
      v: 1,
      scene: {
        kind: "empty",
        message: say(context.locale, {
          en: "No full release in the last 12 weeks",
          de: "Kein vollständiges Release in den letzten 12 Wochen",
          es: "Ninguna versión completa en las últimas 12 semanas",
          fr: "Aucune version complète ces 12 dernières semaines",
        }),
      },
    };
  }
  return {
    v: 1,
    scene: {
      kind: "stack",
      direction: "column",
      weights: [1, 2],
      children: [
        {
          kind: "metric",
          value: recent / 4,
          label: say(context.locale, {
            en: "Releases a week",
            de: "Releases pro Woche",
            es: "Versiones por semana",
            fr: "Versions par semaine",
          }),
          caption: say(context.locale, {
            en: "Average of the last 4 weeks",
            de: "Durchschnitt der letzten 4 Wochen",
            es: "Media de las últimas 4 semanas",
            fr: "Moyenne des 4 dernières semaines",
          }),
        },
        {
          kind: "series",
          mark: "bar",
          series: [
            {
              name: say(context.locale, { en: "Releases", de: "Releases", es: "Versiones", fr: "Versions" }),
              points: Object.keys(weeks).map((week) => ({ x: week, y: weeks[week] })),
            },
          ],
        },
      ],
    },
  };
}
