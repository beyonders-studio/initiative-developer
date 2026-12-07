/**
 * The access the store grants, asked for at install and checked when the store
 * connects. Shopify asks every merchant to approve again whenever an app's
 * required scopes grow, so this list covers everything the plug-in does, each
 * write beside its read.
 *
 * Shopify counts a write as including its read, and may report the write
 * alone, so a grant is checked for each write and for each read asked for
 * without one.
 */

import type { Expression } from "initiative-plugin-sdk/manifest";

/** What the plug-in changes, each asked for as `read_` and `write_`. */
export const WRITTEN = ["products", "inventory", "files", "publications", "content", "metaobjects", "orders"] as const;

/** What it only reads. */
export const READ_ONLY = ["locations", "metaobject_definitions", "customers", "returns", "draft_orders"] as const;

/** Every scope asked for, in the order Shopify's install screen lists them. */
export const SCOPES: string[] = [
  ...WRITTEN.flatMap((resource) => [`read_${resource}`, `write_${resource}`]),
  ...READ_ONLY.map((resource) => `read_${resource}`),
];

/**
 * Whether `$granted`, the handles Shopify reports, lacks any scope asked for:
 * a write, or a read with neither itself nor its write.
 */
export const MISSING_SCOPE: Expression = `(
  $count(${JSON.stringify(WRITTEN.map((resource) => `write_${resource}`))}[$not($ in $granted)]) > 0
  or $count(${JSON.stringify([...READ_ONLY])}[$not(("read_" & $) in $granted or ("write_" & $) in $granted)]) > 0
)`;
