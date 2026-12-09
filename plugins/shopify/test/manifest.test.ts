/**
 * The manifest `initiative-plugin build` wrote from the plug-in's definition, and the
 * registry listing.
 */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { validateManifest, type Manifest, type VendorRequest } from "initiative-plugin-sdk/manifest";
import { describe, expect, it } from "vitest";

import { SCOPES } from "../src/scopes.js";
import { ACCOUNT, declare, LISTING_UID, READ, STORE } from "../src/vocabulary.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = <T>(path: string) => JSON.parse(readFileSync(path, "utf-8")) as T;
const packageVersion = read<{ version: string }>(join(root, "package.json")).version;
const manifest = read<Manifest>(join(root, "manifest.json"));

type Endpoint = NonNullable<Manifest["endpoints"]>[number];

const connection = (id: string) => manifest.connections!.find((one) => one.id === id)!;

/** An endpoint's requests to the store: its steps' in order, or its one. */
const requestsOf = (endpoint: Endpoint): VendorRequest[] =>
  endpoint.steps?.map((step) => step.request) ?? (endpoint.request ? [endpoint.request] : []);

const LANGUAGES = ["de", "en", "es", "fr"];

describe("manifest", () => {
  it("passes the SDK's validation", () => {
    expect(validateManifest(manifest)).toEqual([]);
  });

  it("declares twenty-two reads, twenty-one writes and eleven announcements", () => {
    const counts: Record<string, number> = {};
    for (const endpoint of manifest.endpoints ?? []) counts[endpoint.direction] = (counts[endpoint.direction] ?? 0) + 1;
    expect(counts).toEqual({ read: 22, write: 21, emit: 11 });
  });

  it("is declarative: Initiative calls the store itself and keeps links on the tasks it may read", () => {
    expect(manifest.hosts).toEqual(["*.myshopify.com", "apps.shopify.com"]);
    expect(manifest.auth).toEqual({ header: "X-Shopify-Access-Token", prefix: "" });
    expect(manifest.scopes).toEqual(["projects:read"]);
    expect(manifest.min_plugin_api).toBe("11.6");
  });

  it("names every endpoint, widget, connection, field, part, action and setting in four languages", () => {
    const named = [
      ...(manifest.endpoints ?? []).flatMap((endpoint) => [endpoint.label, endpoint.description]),
      ...(manifest.endpoints ?? []).flatMap((endpoint) => (endpoint.params ?? []).map((param) => param.label)),
      ...(manifest.widgets ?? []).flatMap((widget) => [widget.meta.name, widget.meta.description]),
      ...(manifest.connections ?? []).map((one) => one.label),
      ...(manifest.fields ?? []).flatMap((field) => [field.name, field.description]),
      ...(manifest.parts ?? []).flatMap((part) => [part.name, part.description]),
      ...(manifest.actions ?? []).map((action) => action.name),
      ...(manifest.settings ?? []).flatMap((setting) => [setting.label, setting.description]),
      manifest.help,
    ];
    for (const words of named) expect(Object.keys(words as object).sort()).toEqual(LANGUAGES);
  });

  it("reads on the store's connection, whoever calls", () => {
    for (const endpoint of (manifest.endpoints ?? []).filter((one) => one.direction === "read")) {
      expect(endpoint.actors, endpoint.id).toEqual(["installation", "member"]);
      expect(endpoint.requires, endpoint.id).toEqual({ all_of: [STORE] });
      for (const request of requestsOf(endpoint)) {
        expect(request.connection, endpoint.id).toBe(STORE);
        expect(request.graphql?.query.startsWith("query "), endpoint.id).toBe(true);
      }
    }
  });

  it("writes as a member on their own account, or as the community on the store's", () => {
    for (const endpoint of (manifest.endpoints ?? []).filter((one) => one.direction === "write")) {
      expect(endpoint.actors, endpoint.id).toEqual(["member", "installation"]);
      expect(endpoint.requires, endpoint.id).toEqual({ all_of: [STORE] });
      for (const request of requestsOf(endpoint)) expect(request.connection, endpoint.id).toEqual({ member: ACCOUNT, installation: STORE });
      expect(endpoint.unavailable, endpoint.id).toContain("refused");
    }
  });

  it("offers every read and write to other plug-ins, and no announcement", () => {
    for (const endpoint of manifest.endpoints ?? []) expect(endpoint.public === true, endpoint.id).toBe(endpoint.direction !== "emit");
  });

  it("has both connections authorize at the store the settings name, with Shopify's own values", () => {
    const store = connection(STORE).flow!;
    const account = connection(ACCOUNT).flow!;
    expect(store).toMatchObject({
      authorize_url: "https://{settings.shop}.myshopify.com/admin/oauth/authorize",
      token_url: "https://{settings.shop}.myshopify.com/admin/oauth/access_token?expiring=1",
      client_id: "{vendor.client_id}",
      client_secret: "{vendor.client_secret}",
      pkce: false,
      authorize_params: { scope: SCOPES.join(",") },
      install_url: "https://apps.shopify.com/{vendor.app_handle}",
    });
    expect(account).toMatchObject({
      authorize_url: "https://{settings.shop}.myshopify.com/admin/oauth/authorize?grant_options[]=per-user",
      token_url: "https://{settings.shop}.myshopify.com/admin/oauth/access_token",
      pkce: false,
      authorize_params: { scope: SCOPES.join(",") },
    });
    expect(connection(STORE).scope).toBe("static");
    expect(connection(ACCOUNT).scope).toBe("interactive");
  });

  it("lends the store's connection to the publisher's other plug-ins, and no member's account", () => {
    expect(connection(STORE).lend).toBe(true);
    expect(connection(ACCOUNT).lend).toBeUndefined();
  });

  it("asks for every write beside its read, and for nothing a customer's details need", () => {
    for (const scope of SCOPES.filter((one) => one.startsWith("write_"))) expect(SCOPES).toContain(scope.replace("write_", "read_"));
    expect(SCOPES.filter((scope) => /customer_data|users|reports|all_orders/.test(scope))).toEqual([]);
  });

  it("checks webhooks under the app's secret and routes them by the store's domain", () => {
    expect(manifest.webhooks).toMatchObject({
      verify: { scheme: "hmac_sha256", header: "X-Shopify-Hmac-Sha256", encoding: "base64", secret: "{vendor.client_secret}" },
      dedup: "X-Shopify-Webhook-Id",
      route: { header: "X-Shopify-Shop-Domain", connection: STORE, field: "domain" },
    });
  });

  it("binds the Store dashboard's tiles to reads that need no choice", () => {
    const [dashboard] = manifest.dashboards ?? [];
    const declared = new Set((manifest.endpoints ?? []).map((endpoint) => endpoint.id));
    for (const tile of dashboard.widgets) {
      expect(declared.has(tile.binding.endpoint_id ?? ""), tile.id).toBe(true);
      expect(tile.binding.endpoint_id, tile.id).not.toBe(declare(READ.fulfilAtLocation));
    }
  });

  it("is listed in the registry at its version, with a registration by declaration", () => {
    const source = join(root, "..", "..", "registry", "sources", "beyonders-studio", LISTING_UID);
    const listing = read<Record<string, any>>(join(source, "listing.json"));
    expect(listing).toMatchObject({ uid: LISTING_UID, public_id: "beyonders-studio.shopify", publisher: "beyonders-studio" });
    expect(listing.registration).toEqual({ kind: "declarative", scope_ceiling: manifest.scopes });
    expect(listing.versions[0].version).toBe(packageVersion);
    expect(read(join(source, packageVersion, "manifest.json"))).toEqual(manifest);
  });
});
