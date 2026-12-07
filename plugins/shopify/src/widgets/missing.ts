/**
 * Every read answers why it has nothing in `unavailable`, and every tile says
 * so in words rather than drawing a zero.
 */

import type { Scene } from "initiative-plugin-sdk/widget";

import { say, type Words } from "./words.js";

const WHY: Record<string, Words> = {
  "location-required": {
    en: "Choose a location for this tile",
    de: "Wähle einen Standort für diese Kachel",
    es: "Elige una ubicación para esta tarjeta",
    fr: "Choisissez un emplacement pour cette tuile",
  },
  "not-authorized": {
    en: "The store has not granted the plug-in this",
    de: "Der Shop hat dem Plug-in das nicht gewährt",
    es: "La tienda no le ha concedido esto al plug-in",
    fr: "La boutique n'a pas accordé cela au plug-in",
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

/** An empty tile with `words`. */
export function empty(locale: string | undefined, words: Words): Scene {
  return { v: 1, scene: { kind: "empty", message: say(locale, words) } };
}
