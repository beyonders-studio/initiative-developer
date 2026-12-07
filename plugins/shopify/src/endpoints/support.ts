/**
 * What every endpoint shares: the requests Initiative makes to Shopify for it,
 * what Shopify's answers mean, and the JSONata that reads parameters and
 * reshapes answers.
 *
 * Every expression reads `params`, the request's connection as `connection`,
 * every connection the endpoint requires as `connections.<id>` (the store's
 * domain is `connections.store.domain`), `now`, and once Shopify has answered,
 * `response` and each earlier step as `steps.<name>`. Initiative adds the
 * token itself, in `X-Shopify-Access-Token`.
 *
 * Shopify's Admin API is GraphQL alone. A read answers what it could not do in
 * its result (`unavailable`), so a widget can say why. A write is refused with
 * the code.
 */

import type { ActorConnections, Endpoint, ErrorRule, Expression, Paging, VendorRequest } from "initiative-plugin-sdk/manifest";

import { ACCOUNT, STORE } from "../vocabulary.js";

/** The Admin API version every call names: Shopify serves 2026-10 until 16 October 2027. */
export const API_VERSION = "2026-10";

/** A JSONata string literal. */
export const quote = (value: string): Expression => JSON.stringify(value);

/** The connected store's Admin API, at its own `myshopify.com` address. */
export const ADMIN = `"https://" & connections.${STORE}.domain & ${quote(`/admin/api/${API_VERSION}/graphql.json`)}`;

/**
 * The connection a write's request carries for whoever the call is made as:
 * the member's own Shopify account, or the store's.
 */
export const PER_ACTOR: ActorConnections = { member: ACCOUNT, installation: STORE };

/**
 * One GraphQL query or mutation at the store, its variables an expression
 * answering an object. It runs on the store's connection unless it names
 * another, or one for each actor ({@link PER_ACTOR}), or null for a
 * connection's own check, which runs on that connection at `url`.
 */
export function graphql(
  query: string,
  variables: Expression,
  extra: { connection?: VendorRequest["connection"] | null; paging?: Paging; url?: Expression } = {}
): VendorRequest {
  const { connection = STORE, url = ADMIN, ...more } = extra;
  return {
    method: "POST",
    url,
    graphql: { query: query.replace(/\s+/g, " ").trim(), variables },
    ...(connection ? { connection } : {}),
    ...more,
  };
}

/** The Admin API of the store at `domain`, for a connection's own checks. */
export const adminAt = (domain: Expression): Expression => `"https://" & ${domain} & ${quote(`/admin/api/${API_VERSION}/graphql.json`)}`;

/**
 * Every page, up to ten, of the connection at `path` in the answer's data,
 * following its cursor in the variable `after`. The answer's body is then the
 * nodes of every page, in order.
 */
export const pages = (path: string, stop?: Expression): Paging => ({
  kind: "cursor",
  variable: "after",
  next: `response.body.data.${path}.pageInfo.endCursor`,
  more: `response.body.data.${path}.pageInfo.hasNextPage = true${stop ? ` and $not(${stop})` : ""}`,
  items: `[response.body.data.${path}.nodes]`,
  max_pages: 10,
  on_limit: "truncate",
});

/**
 * A read other plug-ins may call through Initiative, as the community or as one
 * of its members. It runs on the store's connection either way, so it answers
 * the same for both, as GitHub's reads run on the organization's installation.
 */
export const PUBLIC_READ = {
  public: true,
  actors: ["installation", "member"],
  requires: { all_of: [STORE] },
} satisfies Pick<Endpoint, "public" | "actors" | "requires">;

/**
 * A write other plug-ins may call through Initiative, as one of the community's
 * members or as the community. Made as a member it runs on their own Shopify
 * account, held to their staff permissions, and as the community on the
 * store's: each request names {@link PER_ACTOR}.
 */
export const PUBLIC_WRITE = {
  public: true,
  actors: ["member", "installation"],
  requires: { all_of: [STORE] },
} satisfies Pick<Endpoint, "public" | "actors" | "requires">;

// --- what Shopify's answers mean ------------------------------------------------

/** A GraphQL error Shopify answered, by its code. */
const errorCoded = (...codes: string[]): Expression =>
  `$exists(response.body.errors[extensions.code in ${JSON.stringify(codes)}])`;

/**
 * Shopify answers 200 to almost everything and puts the failure in the body.
 * A throttle is a passing failure, retried as GitHub's rate limit is; a scope
 * the store has not granted, or staff permissions a member's own token lacks,
 * is not authorized; any other error with no data is a question Shopify could
 * not take. A mutation Shopify turned down says why in its `userErrors`,
 * answered as `refused`.
 */
export const SHOPIFY_ERRORS: ErrorRule[] = [
  { status: "2xx", when: errorCoded("THROTTLED"), code: "transient" },
  { status: "2xx", when: errorCoded("ACCESS_DENIED"), code: "not-authorized" },
  { status: "2xx", when: "response.body.errors and $not($exists(response.body.data) and $boolean(response.body.data))", code: "invalid" },
];

/** A mutation's own refusal: any `userErrors` in its payload. */
export const WRITE_ERRORS: ErrorRule[] = [
  ...SHOPIFY_ERRORS,
  { status: "2xx", when: "$count(response.body.data.*.userErrors) > 0", code: "refused" },
];

/** What a write answers besides Initiative's own codes. */
export const WRITE_CODES = ["refused"];

/**
 * Questions a read or write cannot be asked, each answered with its own code
 * whatever Shopify made of it, then Shopify's errors.
 */
export function needs(
  errors: ErrorRule[],
  ...refusals: Array<[when: Expression, code: string]>
): { unavailable: string[]; errors: ErrorRule[] } {
  return {
    unavailable: [...new Set([...refusals.map(([, code]) => code), ...(errors === WRITE_ERRORS ? WRITE_CODES : [])])],
    errors: [
      ...refusals.flatMap(([when, code]) => (["2xx", "4xx"] as const).map((status): ErrorRule => ({ status, when, code }))),
      ...errors,
    ],
  };
}

// --- ids ---------------------------------------------------------------------------

/**
 * Whether `params.<key>` is the id Shopify gives one of its `kind` of thing,
 * `gid://shopify/<kind>/<digits>`. Anything else names none, so a call never
 * changes something of another kind than it says.
 */
export const isId = (key: string, kind: string): Expression =>
  `($type(params.${key}) = "string" and $contains(params.${key}, /^gid:\\/\\/shopify\\/${kind}\\/[0-9]+$/))`;

/** The kinds of thing a metafield is kept on, by the kind in their ids, and Shopify's name for each. */
export const OWNER_TYPES: Record<string, string> = {
  Product: "PRODUCT",
  ProductVariant: "PRODUCTVARIANT",
  Collection: "COLLECTION",
  Blog: "BLOG",
  Article: "ARTICLE",
  Order: "ORDER",
};

/** A refusal for an `owner_id` that names none of {@link OWNER_TYPES}. */
export const NEEDS_OWNER: [Expression, string] = [`$not(${isId("owner_id", `(${Object.keys(OWNER_TYPES).join("|")})`)})`, "owner-required"];

/** A refusal for a parameter that is not one of Shopify's ids of its kind. */
export const NEEDS_ID = (key: string, kind: string, code: string): [Expression, string] => [`$not(${isId(key, kind)})`, code];

/** A parameter the caller left out, or left empty. */
export const missing = (key: string): Expression => `($count(params.${key}) = 0 or params.${key} = "")`;

/** A refusal for a parameter the caller left out. */
export const NEEDS = (key: string, code: string): [Expression, string] => [missing(key), code];

/** One of Shopify's ids, from its kind and the number its webhooks give. */
export const gid = (kind: string, number: Expression): Expression =>
  `($digits := $string(${number}); $contains($digits, /^[0-9]+$/) ? ${quote(`gid://shopify/${kind}/`)} & $digits)`;

/** The digits at the end of one of Shopify's ids. */
export const tail = (gid: Expression): Expression => `$split(${gid}, "/")[-1]`;

// --- parameters ----------------------------------------------------------------

/** `limit`, from 1 to `most`, `fallback` when not given. */
export const limit = (most: number, fallback: number): Expression =>
  `($exists(params.limit) ? $min([$max([params.limit, 1]), ${most}]) : ${fallback})`;

/** `days`, from 1 to `most`, `fallback` when not given. */
export const days = (most: number, fallback: number): Expression =>
  `($exists(params.days) ? $min([$max([params.days, 1]), ${most}]) : ${fallback})`;

/** A time as Shopify's search takes it. */
export const SEARCH_TIME = "[Y0001]-[M01]-[D01]T[H01]:[m01]:[s01]Z";

/** Text as Shopify gave it, or null. */
export const TEXT = `$text := function($value) { $type($value) = "string" ? $value : null }`;

/** Only the keys whose values are there: an input Shopify reads leaves out what a call did not give. */
export const given = (pairs: Record<string, Expression>): Expression =>
  `$merge([${Object.entries(pairs)
    .map(([key, value]) => `($v := ${value}; $count($v) > 0 and $v != "" ? {${quote(key)}: $v} : {})`)
    .join(", ")}])`;

/**
 * A fresh version 4 UUID, which Shopify's stock writes take as their
 * idempotency key: Shopify answers a repeat of the same key with the first
 * call's answer for a day, and a retried call keeps its key.
 */
export const NEW_KEY = `(
  $hex := function($n) { $join([1..$n].$substring("0123456789abcdef", $floor($random() * 16), 1)) };
  $hex(8) & "-" & $hex(4) & "-4" & $hex(3) & "-" & $substring("89ab", $floor($random() * 4), 1) & $hex(3) & "-" & $hex(12)
)`;

// --- an order's state -------------------------------------------------------------

/**
 * `$state(payment, fulfilment, return)`: an order's three facets as its link
 * shows them, from the GraphQL Admin API's display statuses or a webhook's
 * REST statuses, which name some of them differently. A facet Shopify did not
 * name is left out, so a webhook that knows two facets changes those alone.
 */
export const STATE = `$state := function($payment, $fulfilment, $return) {(
  $word := function($value) { $type($value) = "string" ? $lowercase($value) };
  $f := $word($fulfilment);
  $fulfilled := $f = "partial" ? "partially_fulfilled"
    : $f in ["restocked", "open"] ? "unfulfilled"
    : $f = "pending_fulfillment" ? "in_progress"
    : $f;
  $merge([
    $word($payment) ? {"payment": $word($payment)},
    $fulfilled ? {"fulfilment": $fulfilled},
    $word($return) ? {"return": $word($return)}
  ])
)}`;

/** An order's page in the store's admin, from the store's domain and the order's id. */
export const orderUrl = (domain: Expression, id: Expression): Expression =>
  `"https://" & ${domain} & "/admin/orders/" & ${tail(id)}`;
