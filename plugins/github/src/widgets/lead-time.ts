/**
 * How long merged work takes to ship: the median time from a pull request's
 * merge to the first full release after it, over the pull requests that have
 * shipped, and that median for each week a release went out. Hours up to two
 * days, days past that.
 */

import type { RenderContext, Scene, WidgetConfig, WidgetData } from "initiative-plugin-sdk/widget";

import type { mergedWork } from "../endpoints/releases.js";
import { missing } from "./missing.js";
import { weekOf } from "./weeks.js";
import { say } from "./words.js";

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export function render(data: WidgetData<typeof mergedWork>, _config: WidgetConfig, context: RenderContext): Scene {
  const nothing = missing(data.values, context.locale);
  if (nothing) return nothing;
  const weeks: Record<string, number[]> = {};
  const hours: number[] = [];
  for (const row of data.rows) {
    const released = Date.parse(row.released_at ?? "");
    if (!row.tags || typeof row.lead_hours !== "number" || Number.isNaN(released)) continue;
    hours.push(row.lead_hours);
    (weeks[weekOf(released)] ??= []).push(row.lead_hours);
  }
  if (!hours.length) {
    return {
      v: 1,
      scene: {
        kind: "empty",
        message: say(context.locale, {
          en: "No merged pull request has shipped in a full release yet",
          de: "Noch kein gemergter Pull Request ist in einem vollständigen Release erschienen",
          es: "Ninguna pull request fusionada ha salido aún en una versión completa",
          fr: "Aucune pull request fusionnée n'est encore sortie dans une version complète",
        }),
      },
    };
  }
  const days = median(hours) > 48;
  const shown = (value: number) => Math.round((days ? value / 24 : value) * 10) / 10;
  const unit = days
    ? say(context.locale, { en: "days", de: "Tage", es: "días", fr: "jours" })
    : say(context.locale, { en: "hours", de: "Stunden", es: "horas", fr: "heures" });
  return {
    v: 1,
    scene: {
      kind: "stack",
      direction: "column",
      weights: [1, 2],
      children: [
        {
          kind: "metric",
          value: shown(median(hours)),
          label: days
            ? say(context.locale, {
                en: "Median days from merge to release",
                de: "Median der Tage vom Merge bis zum Release",
                es: "Mediana de días desde la fusión hasta la versión",
                fr: "Médiane des jours entre la fusion et la version",
              })
            : say(context.locale, {
                en: "Median hours from merge to release",
                de: "Median der Stunden vom Merge bis zum Release",
                es: "Mediana de horas desde la fusión hasta la versión",
                fr: "Médiane des heures entre la fusion et la version",
              }),
          caption: say(context.locale, {
            en: `Over ${hours.length} shipped pull requests`,
            de: `Über ${hours.length} erschienene Pull Requests`,
            es: `Sobre ${hours.length} pull requests que ya salieron`,
            fr: `Sur ${hours.length} pull requests sorties`,
          }),
        },
        {
          kind: "series",
          mark: "line",
          yLabel: unit,
          series: [
            {
              name: say(context.locale, {
                en: "Median by release week",
                de: "Median je Release-Woche",
                es: "Mediana por semana de versión",
                fr: "Médiane par semaine de version",
              }),
              points: Object.keys(weeks)
                .sort()
                .map((week) => ({ x: week, y: shown(median(weeks[week])) })),
            },
          ],
        },
      ],
    },
  };
}
