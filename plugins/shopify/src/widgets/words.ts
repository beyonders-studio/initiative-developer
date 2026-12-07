/**
 * A tile's own words. Initiative hands `render` the viewer's language tag, and
 * a tile carries its words in the four languages the manifest ships.
 */

export interface Words {
  en: string;
  de: string;
  es: string;
  fr: string;
}

/** `words` in the language of `locale`, or in English. */
export function say(locale: string | undefined, words: Words): string {
  const language = (locale ?? "en").split("-")[0].toLowerCase();
  return language in words ? words[language as keyof Words] : words.en;
}
