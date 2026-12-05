/**
 * The share of the last 90 days' full releases that are patches: a version
 * whose patch number is above 0, read from the `X.Y.Z` a tag ends with, so
 * `v0.81.1` and `hoard-v0.8.1` both count. It stands in for how often a change
 * failed and needed fixing; a tag naming no such version is left out.
 */

import type { RenderContext, Scene, WidgetConfig, WidgetData } from "initiative-plugin-sdk/widget";

import type { listReleases } from "../endpoints/releases.js";
import { missing } from "./missing.js";
import { DAY } from "./weeks.js";
import { say } from "./words.js";

const VERSION = /(\d+)\.(\d+)\.(\d+)$/;

export function render(data: WidgetData<typeof listReleases>, _config: WidgetConfig, context: RenderContext): Scene {
  const nothing = missing(data.values, context.locale);
  if (nothing) return nothing;
  const since = Date.now() - 90 * DAY;
  const versions = data.rows
    .filter((row) => !row.prereleases && Date.parse(row.published_at ?? "") > since)
    .map((row) => VERSION.exec(row.tags ?? ""))
    .filter((version) => version !== null);
  if (!versions.length) {
    return {
      v: 1,
      scene: {
        kind: "empty",
        message: say(context.locale, {
          en: "No full release with an X.Y.Z version in the last 90 days",
          de: "Kein vollständiges Release mit einer X.Y.Z-Version in den letzten 90 Tagen",
          es: "Ninguna versión completa con número X.Y.Z en los últimos 90 días",
          fr: "Aucune version complète numérotée X.Y.Z ces 90 derniers jours",
        }),
      },
    };
  }
  const patches = versions.filter((version) => Number(version[3]) > 0).length;
  const all = versions.length;
  return {
    v: 1,
    scene: {
      kind: "metric",
      value: patches / all,
      format: "percent",
      label: say(context.locale, {
        en: "Patch releases",
        de: "Patch-Releases",
        es: "Versiones de parche",
        fr: "Versions correctives",
      }),
      caption: say(context.locale, {
        en: `${patches} of ${all} full releases in the last 90 days`,
        de: `${patches} von ${all} vollständigen Releases in den letzten 90 Tagen`,
        es: `${patches} de ${all} versiones completas en los últimos 90 días`,
        fr: `${patches} sur ${all} versions complètes ces 90 derniers jours`,
      }),
    },
  };
}
