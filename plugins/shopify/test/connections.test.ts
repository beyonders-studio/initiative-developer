/**
 * The two Shopify connections Initiative runs: checking the store reached is
 * the one the settings name, with every scope granted; naming a member's
 * account; and asking the store whether it still has the app.
 */

import { runAfterConnect, runHealth } from "initiative-plugin-sdk/testing";
import { describe, expect, it } from "vitest";

import plugin from "../src/plugin.js";
import { SCOPES } from "../src/scopes.js";
import { ACCOUNT, STORE } from "../src/vocabulary.js";

const SETTINGS = { shop: "Acme" };

const shop = (domain: string, granted: string[]) => ({
  body: { data: { shop: { name: "Acme Tea", myshopifyDomain: domain }, currentAppInstallation: { accessScopes: granted.map((handle) => ({ handle })) } } },
});

/** What Shopify reports when every write is granted: the writes alone, each standing for its read too. */
const WRITES_ALONE = SCOPES.filter((scope) => scope.startsWith("write_") || !SCOPES.includes(scope.replace("read_", "write_")));

describe("after_connect for the store", () => {
  it("keeps the store the settings name, with every scope granted", async () => {
    const run = await runAfterConnect(plugin, STORE, { settings: SETTINGS, responses: [shop("acme.myshopify.com", SCOPES)] });
    expect(run.requests[0]).toMatchObject({ method: "POST", url: "https://acme.myshopify.com/admin/api/2026-10/graphql.json" });
    expect(run).toMatchObject({ result: { values: { domain: "acme.myshopify.com" }, account_label: "Acme Tea" } });
  });

  it("counts a write as granting its read", async () => {
    expect(await runAfterConnect(plugin, STORE, { settings: SETTINGS, responses: [shop("acme.myshopify.com", WRITES_ALONE)] })).toMatchObject({
      result: { values: { domain: "acme.myshopify.com" } },
    });
  });

  it("refuses a grant missing a scope", async () => {
    const short = SCOPES.filter((scope) => scope !== "write_inventory");
    expect(await runAfterConnect(plugin, STORE, { settings: SETTINGS, responses: [shop("acme.myshopify.com", short)] })).toMatchObject({
      refused: "store-not-granted",
    });
    const noRead = WRITES_ALONE.filter((scope) => scope !== "read_returns");
    expect(await runAfterConnect(plugin, STORE, { settings: SETTINGS, responses: [shop("acme.myshopify.com", noRead)] })).toMatchObject({
      refused: "store-not-granted",
    });
  });

  it("refuses a store other than the one the settings name", async () => {
    expect(await runAfterConnect(plugin, STORE, { settings: SETTINGS, responses: [shop("other.myshopify.com", SCOPES)] })).toMatchObject({
      refused: "store-not-granted",
    });
  });
});

describe("after_connect for a member's account", () => {
  it("names the account by its store", async () => {
    expect(await runAfterConnect(plugin, ACCOUNT, { settings: SETTINGS, responses: [shop("acme.myshopify.com", [])] })).toMatchObject({
      result: { account_label: "Acme Tea" },
    });
  });

  it("refuses an account at another store", async () => {
    expect(await runAfterConnect(plugin, ACCOUNT, { settings: SETTINGS, responses: [shop("other.myshopify.com", [])] })).toMatchObject({
      refused: "another-store",
    });
  });
});

describe("the store's health", () => {
  const check = (status: number) =>
    runHealth(plugin, STORE, { fields: { domain: "acme.myshopify.com" }, responses: [{ status, body: {} }] });

  it("asks the store it connected", async () => {
    const run = await check(200);
    expect(run.requests[0].url).toBe("https://acme.myshopify.com/admin/api/2026-10/graphql.json");
    expect(run).toMatchObject({ result: "ok" });
  });

  it("is removed once the store uninstalls the app, and suspended while it is frozen or locked", async () => {
    expect(await check(401)).toMatchObject({ result: "removed" });
    expect(await check(402)).toMatchObject({ result: "suspended" });
    expect(await check(423)).toMatchObject({ result: "suspended" });
  });
});
