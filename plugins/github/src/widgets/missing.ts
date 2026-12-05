/**
 * Every read answers why it has nothing in `unavailable`, and every tile says
 * so in words rather than drawing a zero.
 */

import type { Scene } from "initiative-plugin-sdk/widget";

import { say, type Words } from "./words.js";

const WHY: Record<string, Words> = {
  "repository-required": {
    en: "Choose a repository for this tile",
    de: "Wähle ein Repository für diese Kachel",
    es: "Elige un repositorio para esta tarjeta",
    fr: "Choisissez un dépôt pour cette tuile",
  },
  "not-found": {
    en: "That repository is not there, or not visible to the plug-in",
    de: "Dieses Repository gibt es nicht, oder das Plug-in sieht es nicht",
    es: "Ese repositorio no existe, o el plug-in no lo ve",
    fr: "Ce dépôt n'existe pas, ou le plug-in ne le voit pas",
  },
  "not-authorized": {
    en: "The organization has not granted the plug-in this",
    de: "Die Organisation hat dem Plug-in das nicht gewährt",
    es: "La organización no le ha concedido esto al plug-in",
    fr: "L'organisation n'a pas accordé cela au plug-in",
  },
};

const NOTHING: Words = {
  en: "There is nothing to show",
  de: "Es gibt nichts anzuzeigen",
  es: "No hay nada que mostrar",
  fr: "Il n'y a rien à afficher",
};

/** The empty tile saying why there is nothing, or null when there is an answer. */
export function missing(values: { unavailable?: string | null }, locale?: string): Scene | null {
  const why = values.unavailable;
  if (!why) return null;
  return { v: 1, scene: { kind: "empty", message: say(locale, WHY[why] || NOTHING) } };
}
