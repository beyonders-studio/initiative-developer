import { defineEndpoint } from "initiative-plugin-sdk/manifest";

import { COUNT_OUT, many, out, REPO, SINCE_DAYS_IN, text, TOTAL_OUT, UNAVAILABLE } from "../vocabulary.js";
import { graphql, needs, NEEDS_REPO, PAGE, PUBLIC_READ, quote, REPO_NAME, REPO_PATH, REPO_VARIABLES, rest, SEARCH_TIME } from "./support.js";

export const listReleases = defineEndpoint({
  direction: "read",
  label: text("Releases", "Releases", "Versiones", "Versions"),
  description: text(
    "A repository's published releases, newest first, with whether each is a pre-release.",
    "Die veröffentlichten Releases eines Repositories, die neuesten zuerst, mit der Angabe, ob jedes ein Pre-Release ist.",
    "Las versiones publicadas de un repositorio, las más recientes primero, indicando si cada una es preliminar.",
    "Les versions publiées d'un dépôt, les plus récentes d'abord, en indiquant si chacune est une préversion."
  ),
  group: "releases",
  ...PUBLIC_READ,
  cache_ttl_seconds: 300,
  params: { ...REPO },
  returns: {
    tags: many(out("string", { label: text("Tag", "Tag", "Etiqueta", "Étiquette") })),
    names: many(out("string", { label: text("Title", "Titel", "Título", "Titre") })),
    published_at: many(out("string", { label: text("Published", "Veröffentlicht", "Publicada", "Publiée") })),
    prereleases: many(out("bool", { label: text("Pre-release", "Pre-Release", "Versión preliminar", "Préversion") })),
    urls: many(out("url")),
    ...COUNT_OUT,
    ...TOTAL_OUT,
    ...UNAVAILABLE,
  },
  request: rest("GET", `${REPO_PATH} & "/releases"`, { query: { per_page: quote(String(PAGE)) } }),
  ...needs(NEEDS_REPO),
  // A draft is not out yet, and GitHub lists drafts only to whoever may push.
  // Its list says no total: it is how many there are while one page holds
  // them all, and not known past that.
  map: `(
    $releases := response.body[$type($) = "object" and draft != true and $type(tag_name) = "string"];
    {
      "tags": [$releases.tag_name],
      "names": [$releases.($type(name) = "string" ? name : "")],
      "published_at": [$releases.($type(published_at) = "string" ? published_at : "")],
      "prereleases": [$releases.(prerelease = true)],
      "urls": [$releases.($type(html_url) = "string" ? html_url : "")],
      "count": $count($releases),
      "total": response.headers.link and $contains(response.headers.link, 'rel="next"') ? null : $count($releases)
    }
  )`,
});

/**
 * A repository's pull requests merged in the last `since_days` (90 when not
 * given), oldest merge first, each with the first full release published at or
 * after its merge: the release that shipped it. Its releases and its merged
 * pull requests are asked for in one call, a hundred of each, which stays well
 * within what Initiative reads of one answer. Past a hundred merged, the search
 * keeps the most recently updated: a merge updates a pull request, so the
 * latest merges stay.
 *
 * A pull request merged after the newest full release is waiting to ship: its
 * tag and release time are "" and it has no lead time. Those come last, so
 * `lead_hours` holds the shipped ones' alone, row for row.
 */
export const mergedWork = defineEndpoint({
  direction: "read",
  label: text("Merged pull requests", "Gemergte Pull Requests", "Pull requests fusionadas", "Pull requests fusionnées"),
  description: text(
    "A repository's pull requests merged in recent days, with the first full release each shipped in and the hours from merge to that release.",
    "Die in den letzten Tagen gemergten Pull Requests eines Repositories, mit dem ersten vollständigen Release, in dem jeder erschien, und den Stunden vom Merge bis zu diesem Release.",
    "Las pull requests de un repositorio fusionadas en los últimos días, con la primera versión completa en la que salió cada una y las horas desde la fusión hasta esa versión.",
    "Les pull requests d'un dépôt fusionnées ces derniers jours, avec la première version complète dans laquelle chacune est sortie et les heures entre la fusion et cette version."
  ),
  group: "releases",
  ...PUBLIC_READ,
  cache_ttl_seconds: 300,
  params: { ...REPO, ...SINCE_DAYS_IN },
  returns: {
    numbers: many(out("int")),
    titles: many(out("string")),
    urls: many(out("url")),
    merged_at: many(out("string", { label: text("Merged", "Gemergt", "Fusionada", "Fusionnée") })),
    tags: many(out("string", { label: text("Release", "Release", "Versión", "Version") })),
    released_at: many(out("string", { label: text("Released", "Erschienen", "Lanzada", "Sortie") })),
    lead_hours: many(
      out("int", { label: text("Hours to release", "Stunden bis zum Release", "Horas hasta la versión", "Heures jusqu'à la version") })
    ),
    ...COUNT_OUT,
    ...TOTAL_OUT,
    ...UNAVAILABLE,
  },
  request: graphql(
    `query Merged($owner: String!, $repo: String!, $merged: String!, $first: Int!) {
       repository(owner: $owner, name: $repo) {
         releases(first: $first, orderBy: { field: CREATED_AT, direction: DESC }) {
           nodes { tagName publishedAt isPrerelease isDraft }
         }
       }
       search(query: $merged, type: ISSUE, first: $first) {
         issueCount
         nodes { ... on PullRequest { number title url mergedAt } }
       }
     }`,
    `{
      ${REPO_VARIABLES},
      "merged": $join([
        "repo:" & connections.workspace.owner & "/" & ${REPO_NAME},
        "is:pr is:merged",
        "merged:>=" & $fromMillis($millis() - (params.since_days > 0 ? params.since_days : 90) * 86400000, "${SEARCH_TIME}"),
        "sort:updated-desc"
      ], " "),
      "first": ${PAGE}
    }`
  ),
  ...needs(NEEDS_REPO),
  map: `(
    $repository := response.body.data.repository;
    $search := response.body.data.search;
    $full := $sort(
      $repository.releases.nodes[isDraft = false and isPrerelease = false and $type(tagName) = "string" and $type(publishedAt) = "string"].{
        "tag": tagName, "published_at": publishedAt, "at": $toMillis(publishedAt)
      },
      function($l, $r) { $l.at > $r.at }
    );
    $merged := $sort(
      $search.nodes[$type(number) = "number" and $type(mergedAt) = "string"],
      function($l, $r) { $toMillis($l.mergedAt) > $toMillis($r.mergedAt) }
    );
    $rows := $merged.(
      $at := $toMillis(mergedAt);
      $shipped := $full[at >= $at][0];
      {
        "number": number,
        "title": $type(title) = "string" ? title : "",
        "url": $type(url) = "string" ? url : "",
        "merged_at": mergedAt,
        "tag": $shipped ? $shipped.tag : "",
        "released_at": $shipped ? $shipped.published_at : "",
        "lead_hours": $shipped ? $floor(($shipped.at - $at) / 3600000)
      }
    );
    $repository ? {
      "numbers": [$rows.number],
      "titles": [$rows.title],
      "urls": [$rows.url],
      "merged_at": [$rows.merged_at],
      "tags": [$rows.tag],
      "released_at": [$rows.released_at],
      "lead_hours": [$rows.lead_hours],
      "count": $count($rows),
      "total": $search.issueCount
    } : {"unavailable": "not-found"}
  )`,
});
