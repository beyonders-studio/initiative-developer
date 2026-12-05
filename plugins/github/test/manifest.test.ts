/**
 * The manifest `initiative-plugin build` wrote from the plug-in's definition, and the
 * registry listing.
 */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { validateManifest, type Manifest, type PartNode, type VendorRequest } from "initiative-plugin-sdk/manifest";
import { runExchangeBody } from "initiative-plugin-sdk/testing";
import { describe, expect, it } from "vitest";

import plugin from "../src/plugin.js";
import { ACCOUNT, declare, LISTING_UID, READ, READ_IDS, WORKSPACE, WRITE } from "../src/vocabulary.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = join(root, "..", "..", "registry", "sources", "beyonders-studio", LISTING_UID);
const read = <T>(path: string) => JSON.parse(readFileSync(path, "utf-8")) as T;
const packageVersion = read<{ version: string }>(join(root, "package.json")).version;
const manifest = read<Manifest>(join(root, "manifest.json"));
/**
 * The last version that ran as a service beside Initiative, as published: its
 * ids start `app.` and its kind is `app_kind`, where this version says `plugin.`
 * and `plugin_kind`.
 */
const service = read<Manifest>(join(source, "2.6.0", "manifest.json"));

/** A value with every endpoint id reduced to its bare name, so 2.6.0's and this version's compare. */
function unprefixed<T>(value: T): T {
  if (typeof value === "string") return value.replace(/^(app|plugin)\.beyonders-studio\.github\./, "") as T;
  if (Array.isArray(value)) return value.map(unprefixed) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, unprefixed(inner)])) as T;
  }
  return value;
}

/** Whether one dotted version is later than another. */
function later(a: string, b: string): boolean {
  const [x, y] = [a, b].map((version) => version.split(".").map(Number));
  for (let index = 0; index < 3; index += 1) {
    if (x[index] !== y[index]) return x[index] > y[index];
  }
  return false;
}

const connection = (id: string) => manifest.connections!.find((one) => one.id === id)!;

type Endpoint = NonNullable<Manifest["endpoints"]>[number];

/** An endpoint's requests to GitHub: its steps' in order, or its one. */
const requestsOf = (endpoint: Endpoint): VendorRequest[] =>
  endpoint.steps?.map((step) => step.request) ?? (endpoint.request ? [endpoint.request] : []);

/** Whether a request only reads: a GET, or a GraphQL query. */
const reads = (request: VendorRequest) => request.method === "GET" || Boolean(request.graphql?.query.startsWith("query "));

/** What runs on the member's own GitHub account alone: Start a branch. */
const MEMBERS_ALONE = [WRITE.startBranch].map(declare);

/** The words a part's tree draws: its sections' titles and its texts. */
const words = (node: PartNode): unknown[] => [
  ...(node.type === "section" && node.props?.title ? [node.props.title] : []),
  ...(node.type === "text" ? [node.props.text] : []),
  ...("children" in node ? (node.children ?? []).flatMap(words) : []),
];

describe("manifest", () => {
  it("passes the SDK's validation", () => {
    expect(validateManifest(manifest)).toEqual([]);
  });

  it("declares twenty-one reads, eight writes and six announcements", () => {
    const counts: Record<string, number> = {};
    for (const endpoint of manifest.endpoints ?? []) counts[endpoint.direction] = (counts[endpoint.direction] ?? 0) + 1;
    expect(counts).toEqual({ read: 21, write: 8, emit: 6 });
  });

  it("is declarative: Initiative calls GitHub itself, runs no service, and keeps links on the tasks it may read", () => {
    expect(manifest.hosts).toEqual(["api.github.com"]);
    expect(manifest.scopes).toEqual(["projects:read"]);
    expect(Object.keys(manifest).sort()).toEqual(
      [
        ...Object.keys(service)
          .filter((key) => key !== "service")
          .map((key) => (key === "app_kind" ? "plugin_kind" : key)),
        "hosts",
        "min_plugin_api",
        "scopes",
        "fields",
        "parts",
        "actions",
        "settings",
        "permissions",
        "help",
      ].sort()
    );
  });

  it("needs plug-in API contract 11.3, which takes accounts to pick from", () => {
    expect(manifest.min_plugin_api).toBe("11.3");
  });

  it("lets every role in an initiative use it until the community says otherwise", () => {
    expect(manifest.permissions).toEqual([
      expect.objectContaining({ id: "use", level: "initiative", members: true }),
    ]);
  });

  it("keeps every endpoint 2.6.0 had, a pull request's adding its review and checks, and adds the review queue", () => {
    const terms = ({ id, direction, params, returns, public: open, actors, identity }: Endpoint) =>
      ({ id, direction, params, returns, public: open, actors, identity });
    // Who may call each is pinned below: a write now takes the community as
    // well as a member.
    const shape = ({ actors, ...rest }: ReturnType<typeof terms>) => rest;
    const before = unprefixed(service.endpoints!.map(terms));
    const after = unprefixed(manifest.endpoints!.map(terms));
    const added = [
      READ.reviewQueue,
      READ.recentlyUpdated,
      READ.linkedWork,
      READ.myReviewRequests,
      READ.myPullRequests,
      READ.listReleases,
      READ.mergedWork,
      WRITE.startBranch,
    ] as string[];
    const said = (value: { key: string }) => ["review", "checks"].includes(value.key);
    const kept = after
      .filter((endpoint) => !added.includes(endpoint.id))
      .map((endpoint) => (endpoint.id === READ.getPullRequest ? { ...endpoint, returns: endpoint.returns!.filter((value) => !said(value)) } : endpoint));
    expect(kept.map(shape)).toEqual(before.map(shape));
    const pull = after.find((endpoint) => endpoint.id === READ.getPullRequest)!;
    expect(pull.returns!.filter(said).map(({ key, type }) => [key, type])).toEqual([
      ["review", "string"],
      ["checks", "string"],
    ]);
    expect(after.find((endpoint) => endpoint.id === READ.reviewQueue)).toEqual({
      ...before.find((endpoint) => endpoint.id === READ.findPullRequests),
      id: READ.reviewQueue,
      params: before
        .find((endpoint) => endpoint.id === READ.findPullRequests)!
        .params!.filter((param) => param.key !== "review_requested"),
      actors: ["member"],
    });
  });

  it("names every endpoint, widget, connection, field, part, action and setting in four languages", () => {
    // What a task's GitHub section draws, which Initiative cuts at 120 characters.
    const linking = [
      ...(manifest.fields ?? []).flatMap((field) => [
        field.name,
        field.description,
        ...Object.values(field.states ?? {}).flatMap((facet) => [facet.name, ...Object.values(facet.values).map((value) => value.label)]),
      ]),
      ...(manifest.parts ?? []).flatMap((part) => [part.name, part.description, ...words(part.tree)]),
      ...(manifest.actions ?? []).map((action) => action.name),
      ...(manifest.settings ?? []).flatMap((setting) => [setting.label, setting.description]),
    ];
    const texts = [
      ...(manifest.endpoints ?? []).flatMap((endpoint) => [endpoint.label, endpoint.description]),
      ...(manifest.widgets ?? []).flatMap((widget) => [
        (widget.meta as Record<string, unknown>).name,
        (widget.meta as Record<string, unknown>).description,
      ]),
      ...(manifest.connections ?? []).map((connection) => connection.label),
      manifest.vendor!.label,
      ...manifest.vendor!.fields.map((field) => field.label),
      ...linking,
      manifest.help,
    ];
    for (const localized of texts) expect(Object.keys(localized as object).sort()).toEqual(["de", "en", "es", "fr"]);
    for (const text of linking.flatMap((localized) => Object.values(localized as Record<string, string>))) {
      expect(text.length, text).toBeLessThanOrEqual(120);
    }
  });

  it("makes every other write as a member on their own account, or as the community on the organization's installation", () => {
    const writes = (manifest.endpoints ?? []).filter((one) => one.direction === "write" && !MEMBERS_ALONE.includes(one.id));
    expect(writes.map((one) => one.id)).toContain(declare(WRITE.moveProjectItem));
    expect(writes).toHaveLength(7);
    for (const endpoint of writes) {
      expect(endpoint.actors, endpoint.id).toEqual(["member", "installation"]);
      // A call made as the member requires their account by the connection it carries.
      expect(endpoint.requires, endpoint.id).toEqual({ all_of: [WORKSPACE] });
      const requests = requestsOf(endpoint);
      // What it changes, it changes as whoever the call is made as; what it
      // only reads first, it may read as the organization.
      for (const request of requests.filter((one) => !reads(one))) {
        expect(request.connection, endpoint.id).toEqual({ member: ACCOUNT, installation: WORKSPACE });
      }
      for (const request of requests) expect(request.connection, endpoint.id).not.toBe(ACCOUNT);
    }
  });

  it("runs Start a branch as the member alone, on their own account", () => {
    for (const id of MEMBERS_ALONE) {
      const endpoint = manifest.endpoints!.find((one) => one.id === id)!;
      expect(endpoint, id).toMatchObject({ actors: ["member"], requires: { all_of: [WORKSPACE, ACCOUNT] } });
      for (const request of requestsOf(endpoint)) expect(request.connection, id).toBe(ACCOUNT);
    }
  });

  it("offers every read and write to other plug-ins but the task's own Start a branch, and no announcement", () => {
    // A member's own reads take a member; every other read either, on the organization.
    const members = [READ_IDS.reviewQueue, READ_IDS.myReviewRequests, READ_IDS.myPullRequests, ...MEMBERS_ALONE];
    for (const endpoint of manifest.endpoints ?? []) {
      // Start a branch names the branch after the task its action runs on.
      if (endpoint.direction === "emit" || endpoint.id === declare(WRITE.startBranch)) {
        expect(endpoint.public).toBeUndefined();
        continue;
      }
      expect(endpoint.public).toBe(true);
      expect(endpoint.permission).toBeUndefined();
      if (endpoint.direction === "read" && !members.includes(endpoint.id)) {
        expect(endpoint.actors).toEqual(["installation", "member"]);
        expect(endpoint.requires).toEqual({ all_of: ["workspace"] });
      }
    }
  });

  it("reads a member's own review requests and pull requests with their account alone, in any community", () => {
    for (const name of [READ.myReviewRequests, READ.myPullRequests]) {
      const endpoint = manifest.endpoints!.find((one) => one.id === declare(name))!;
      expect(endpoint).toMatchObject({ actors: ["member"], requires: { all_of: [ACCOUNT] }, request: { connection: ACCOUNT } });
      // Its widget is offered to whoever has connected their account, organization or not.
      expect(manifest.widgets!.find((widget) => widget.id === name)).toMatchObject({
        endpoints: [endpoint.id],
        requires: { all_of: [ACCOUNT] },
      });
    }
  });

  it("reads on the organization's installation, or writes issues, pull requests and project cards, which its tokens are asked for alone", async () => {
    /** What an installation token is asked for, on an account of GitHub's `type`. */
    const asked = async (owner_type: string) =>
      (await runExchangeBody(plugin, WORKSPACE, { fields: { owner: "acme", installation_id: 42, owner_type } })).permissions as Record<string, string>;
    // What an installation token carries: the organization's connection, and
    // a write's made as the community.
    const installation = (manifest.endpoints ?? [])
      .flatMap(requestsOf)
      .filter((request) => (typeof request.connection === "object" ? request.connection.installation : request.connection) === WORKSPACE);
    const writes = installation.filter((request) => !reads(request));
    expect(writes.length).toBeGreaterThan(0);
    expect(installation.length).toBeGreaterThan(writes.length);
    // What GitHub asks of each: a review request, pull requests; the issues
    // API, which also serves a pull request's comments, state and labels,
    // issues; a card's field, the organization's projects.
    const needs = (request: VendorRequest) =>
      request.graphql?.query.includes("updateProjectV2ItemFieldValue")
        ? "organization_projects"
        : request.graphql
          ? undefined
          : request.url.includes('"/requested_reviewers"')
            ? "pull_requests"
            : request.url.includes('"/issues')
              ? "issues"
              : undefined;
    for (const request of writes) expect(needs(request), request.url).toBeDefined();
    // An organization's tokens write those alone, and never a repository's contents.
    const organization = await asked("Organization");
    const written = Object.keys(organization).filter((key) => organization[key] !== "read");
    expect(written.sort()).toEqual([...new Set(writes.map(needs))].sort());
    // A personal account's are asked for no organization permission, which
    // its installation cannot hold.
    const personal = await asked("User");
    const { organization_projects, ...repository } = organization;
    expect(organization_projects).toBe("write");
    expect(personal).toEqual(repository);
    expect(Object.keys(personal).filter((key) => key.startsWith("organization_"))).toEqual([]);
    for (const permissions of [organization, personal]) expect(permissions.contents).toBe("read");
    for (const request of installation) expect(request.url, request.url).not.toMatch(/\/git\/|\/contents/);
  });

  it("has Initiative run both GitHub connections with the GitHub App's own values", () => {
    expect(manifest.vendor!.fields.map((field) => [field.key, field.type, field.required])).toEqual([
      ["client_id", "string", true],
      ["client_secret", "secret", true],
      ["app_slug", "string", true],
      ["app_id", "string", true],
      ["private_key", "secret", true],
      ["webhook_secret", "secret", true],
    ]);
    expect(manifest.webhooks).toEqual({
      verify: {
        scheme: "hmac_sha256",
        header: "X-Hub-Signature-256",
        prefix: "sha256=",
        encoding: "hex",
        secret: "{vendor.webhook_secret}",
      },
      dedup: "X-GitHub-Delivery",
      route: { path: "installation.id", connection: WORKSPACE, field: "installation_id" },
      events: expect.any(Array),
      status: expect.any(Array),
    });
    expect(manifest.webhooks!.events!.flatMap((event) => (event.emit ? [event.emit] : []))).toEqual(
      manifest.endpoints!.filter((endpoint) => endpoint.direction === "emit").map((endpoint) => endpoint.id)
    );

    const workspace = connection(WORKSPACE);
    expect(workspace.scope).toBe("static");
    expect(workspace.flow).toMatchObject({
      client_id: "{vendor.client_id}",
      client_secret: "{vendor.client_secret}",
      install_url: "https://github.com/apps/{vendor.app_slug}/installations/new",
      after_connect: { code: "installation-not-held" },
    });
    expect(workspace.flow!.revoke).toBeUndefined();
    // What each installation token is asked for depends on the account it is
    // on, so its body is an expression (see the test above).
    expect(workspace.token).toEqual({
      type: "jwt_bearer",
      exchange_url: "https://api.github.com/app/installations/{installation_id}/access_tokens",
      exchange_body: expect.stringContaining("connection.owner_type"),
      iss: "{vendor.app_id}",
      key: "{vendor.private_key}",
      alg: "RS256",
      lifetime: 540,
    });
    expect(workspace.fields.every((field) => field.managed)).toBe(true);
    expect(workspace.health).toMatchObject({ every: "15m" });

    const account = connection(ACCOUNT);
    expect(account.scope).toBe("interactive");
    // Initiative ends a member's authorization at GitHub with the GitHub App's own values.
    expect(account.flow).toMatchObject({
      after_connect: { map: expect.stringContaining("account_label") },
      revoke: "github_grant",
      revoke_url: "https://api.github.com/applications/{vendor.client_id}/grant",
    });
    expect(account.flow!.install_url).toBeUndefined();
    // The tokens Initiative keeps are never declared as fields.
    expect(account.fields).toEqual([]);
  });

  it("lets Initiative create the GitHub App the README registers, filling all six values", () => {
    expect(manifest.vendor!.setup).toEqual({
      kind: "github_app_manifest",
      app: {
        name: "Initiative",
        url: "https://github.com/beyonders-studio/initiative-developer/tree/main/plugins/github",
        public: false,
        default_permissions: {
          issues: "write",
          pull_requests: "write",
          contents: "write",
          checks: "read",
          statuses: "read",
          vulnerability_alerts: "read",
          organization_projects: "write",
          members: "read",
          metadata: "read",
        },
        default_events: ["issues", "pull_request", "release", "create", "delete", "pull_request_review", "check_suite", "push"],
      },
      values: {
        client_id: "client_id",
        client_secret: "client_secret",
        app_slug: "slug",
        app_id: "id",
        private_key: "pem",
        webhook_secret: "webhook_secret",
      },
    });
  });

  it("has GitHub confirm the App ID, key, name and client ID belong to one app before they are saved", () => {
    const check = manifest.vendor!.check!;
    // Signed as the app itself, which only that app's key can do, and sent to
    // GET /app, which answers for whichever app signed.
    expect(check.sign).toEqual({ iss: "{vendor.app_id}", key: "{vendor.private_key}", alg: "RS256", lifetime: 60 });
    expect(check.request).toMatchObject({ method: "GET", url: '"https://api.github.com" & "/app"' });
    expect(check.request).not.toHaveProperty("connection");
    // GitHub refusing the signed token blames the id and key; an app under
    // another name or client ID blames that field, and shows GitHub's own.
    expect(check.expect.map((row) => [row.status ?? "2xx", row.holds, row.fields, row.shows])).toEqual([
      ["4xx", "false", ["app_id", "private_key"], undefined],
      ["2xx", "response.body.slug = vendor.app_slug", ["app_slug"], "response.body.slug"],
      ["2xx", "response.body.client_id = vendor.client_id", ["client_id"], "response.body.client_id"],
    ]);
    for (const row of check.expect) expect(Object.keys(row.message).sort()).toEqual(["de", "en", "es", "fr"]);
  });

  it("is listed in the registry, with a registration by declaration", () => {
    const listing = read<Record<string, any>>(join(source, "listing.json"));
    expect(listing).toMatchObject({ uid: LISTING_UID, public_id: "beyonders-studio.github", publisher: "beyonders-studio" });
    // The ceiling allows the scopes the plug-in asks for: it keeps its links on tasks.
    expect(listing.registration).toEqual({ kind: "declarative", scope_ceiling: manifest.scopes });
    // Between releases the plug-in runs ahead of what the listing publishes, never behind it.
    expect(packageVersion === listing.versions[0].version || later(packageVersion, listing.versions[0].version)).toBe(true);
  });
});
