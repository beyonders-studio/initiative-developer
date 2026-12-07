/**
 * Every kind of endpoint, as Initiative runs it: the GraphQL it sends the
 * store, on which connection, and what it makes of Shopify's answers,
 * refusals included; and the action and the schedule that keep a task's
 * orders.
 */

import type { ActorKind } from "initiative-plugin-sdk/manifest";
import { runAction, runEndpoint, runSchedule, type RecordedResponse } from "initiative-plugin-sdk/testing";
import { describe, expect, it } from "vitest";

import plugin from "../src/plugin.js";
import { ACTION, FIELD, READ, STORE_KEY, WRITE } from "../src/vocabulary.js";

const NOW = "2026-10-01T12:00:00Z";
const DOMAIN = "acme.myshopify.com";
const ADMIN = `https://${DOMAIN}/admin/api/2026-10/graphql.json`;
const CONNECTIONS = { store: { domain: DOMAIN }, account: {} };

const ok = (data: unknown): RecordedResponse => ({ body: { data } });

const as =
  (actor?: ActorKind) =>
  (name: string, params: Record<string, unknown>, ...responses: RecordedResponse[]) =>
    runEndpoint(plugin, name, { params, connections: CONNECTIONS, now: NOW, actor, responses });

const call = as();

type Body = { query: string; variables: Record<string, any> };
const bodyOf = (run: { requests: Array<{ body?: unknown }> }, index = 0) => run.requests[index].body as Body;

const ORDER = (id: number, name: string, extra: Record<string, unknown> = {}) => ({
  id: `gid://shopify/Order/${id}`,
  name,
  createdAt: "2026-09-30T10:00:00Z",
  cancelledAt: null,
  displayFinancialStatus: "PAID",
  displayFulfillmentStatus: "UNFULFILLED",
  returnStatus: "NO_RETURN",
  currentTotalPriceSet: { shopMoney: { amount: "42.50", currencyCode: "EUR" } },
  ...extra,
});

describe("reads", () => {
  it("lists the store's locations at its own Admin API, on the store's connection", async () => {
    const run = await call(READ.listLocations, {}, ok({ locations: { nodes: [{ id: "gid://shopify/Location/1", name: "Warehouse" }] } }));
    expect(run.requests[0]).toMatchObject({ method: "POST", url: ADMIN, connection: "store" });
    expect(bodyOf(run).query).toBe("query { locations(first: 250) { nodes { id name } } }");
    expect(run).toMatchObject({ result: { ids: ["gid://shopify/Location/1"], names: ["Warehouse"], count: 1 } });
  });

  it("reads on the store's connection when called as a member too", async () => {
    const run = await as("member")(READ.listBlogs, {}, ok({ blogs: { nodes: [] } }));
    expect(run.requests[0].connection).toBe("store");
  });

  it("answers a throttled call as one to retry", async () => {
    const throttled = { body: { errors: [{ message: "Throttled", extensions: { code: "THROTTLED" } }] } };
    expect(await call(READ.listLocations, {}, throttled)).toMatchObject({ transient: true });
  });

  it("answers access the store has not granted as not authorized", async () => {
    const denied = { body: { data: null, errors: [{ message: "Access denied", extensions: { code: "ACCESS_DENIED" } }] } };
    expect(await call(READ.listLocations, {}, denied)).toMatchObject({ unavailable: "not-authorized" });
  });

  it("asks for metafield definitions of the kind of thing given", async () => {
    const run = await call(
      READ.listMetafieldDefinitions,
      { owner_id: "gid://shopify/ProductVariant/7" },
      ok({
        metafieldDefinitions: {
          nodes: [{ namespace: "custom", key: "origin", name: "Origin", type: { name: "single_line_text_field" }, validations: [] }],
        },
      })
    );
    expect(bodyOf(run).variables).toEqual({ type: "PRODUCTVARIANT" });
    expect(run).toMatchObject({
      result: { keys: ["custom.origin"], names: ["Origin"], types: ["single_line_text_field"], validations: [""], count: 1 },
    });
  });

  it("refuses metafields of something that holds none", async () => {
    const run = await call(READ.listMetafields, { owner_id: "gid://shopify/Customer/7" }, { body: { errors: [{ message: "x" }] } });
    expect(run).toMatchObject({ unavailable: "owner-required" });
  });

  it("adds up each day's sales by the store's own calendar, leaving out cancelled orders", async () => {
    const run = await call(
      READ.salesByDay,
      { days: 2 },
      ok({ shop: { timezoneOffsetMinutes: -240, currencyCode: "USD" } }),
      ok({
        orders: {
          pageInfo: { hasNextPage: false, endCursor: null },
          nodes: [
            // 30 September, 21:00 in New York.
            { createdAt: "2026-10-01T01:00:00Z", cancelledAt: null, currentTotalPriceSet: { shopMoney: { amount: "10.25" } } },
            { createdAt: "2026-10-01T09:00:00Z", cancelledAt: null, currentTotalPriceSet: { shopMoney: { amount: "5.50" } } },
            { createdAt: "2026-10-01T10:00:00Z", cancelledAt: null, currentTotalPriceSet: { shopMoney: { amount: "4.25" } } },
            { createdAt: "2026-10-01T11:00:00Z", cancelledAt: "2026-10-01T11:30:00Z", currentTotalPriceSet: { shopMoney: { amount: "99" } } },
          ],
        },
      })
    );
    // Midnight on 30 September in New York.
    expect(bodyOf(run, 1).variables).toEqual({ q: "test:false created_at:>=2026-09-30T04:00:00Z" });
    expect(run).toMatchObject({
      result: {
        days: ["2026-09-30", "2026-10-01"],
        sales: ["10.25", "9.75"],
        orders: [1, 2],
        total_sales: "20",
        total_orders: 3,
        currency: "USD",
      },
    });
  });

  it("answers one day, as the Today tile asks, as lists of one, and a day with no sales as 0", async () => {
    const run = await call(
      READ.salesByDay,
      { days: 1 },
      ok({ shop: { timezoneOffsetMinutes: 0, currencyCode: "USD" } }),
      ok({ orders: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [] } })
    );
    expect(run).toMatchObject({ result: { days: ["2026-10-01"], sales: ["0"], orders: [0], total_sales: "0", total_orders: 0 } });
  });

  it("lists open orders to fulfil across every location, with how many there are", async () => {
    const run = await call(
      READ.ordersToFulfil,
      {},
      ok({ orders: { nodes: [ORDER(1001, "#1001")] }, ordersCount: { count: 12 } })
    );
    expect(bodyOf(run).variables).toEqual({ n: 50, q: "status:open (fulfillment_status:unfulfilled OR fulfillment_status:partial)" });
    expect(run).toMatchObject({
      result: {
        order_ids: ["gid://shopify/Order/1001"],
        names: ["#1001"],
        urls: [`https://${DOMAIN}/admin/orders/1001`],
        count: 1,
        total: 12,
      },
    });
  });

  it("lists a location's fulfilment orders, each order once", async () => {
    const order = { order: ORDER(1001, "#1001") };
    const run = await call(
      READ.fulfilAtLocation,
      { location_id: "gid://shopify/Location/5", limit: 10 },
      ok({ fulfillmentOrders: { nodes: [order, order, { order: ORDER(1000, "#1000", { createdAt: "2026-09-29T10:00:00Z" }) }] } })
    );
    expect(bodyOf(run).variables).toEqual({ n: 10, q: "assigned_location_id:5 (status:open OR status:in_progress)" });
    expect(run).toMatchObject({ result: { names: ["#1000", "#1001"], count: 2 } });
  });

  it("asks for a location before reading one", async () => {
    expect(await call(READ.fulfilAtLocation, { location_id: "5" }, { status: 200, body: { errors: [{ message: "x" }] } })).toMatchObject({
      unavailable: "location-required",
    });
  });

  it("reads stock lowest first at a location, and stops once a page passes the threshold", async () => {
    const variant = (id: number, available: number, extra: Record<string, unknown> = {}) => ({
      id: `gid://shopify/ProductVariant/${id}`,
      title: "100 g",
      sku: `SKU-${id}`,
      inventoryQuantity: 99,
      product: { title: "Sencha", status: "ACTIVE" },
      inventoryItem: { tracked: true, inventoryLevel: { quantities: [{ name: "available", quantity: available }] } },
      ...extra,
    });
    const run = await call(
      READ.lowStock,
      { location_id: "gid://shopify/Location/5", below: 3 },
      ok({
        productVariants: {
          pageInfo: { hasNextPage: true, endCursor: "c1" },
          nodes: [
            variant(1, -1),
            variant(2, 0, { inventoryItem: { tracked: false, inventoryLevel: { quantities: [{ name: "available", quantity: 0 }] } } }),
            variant(3, 2, { product: { title: "Old", status: "ARCHIVED" } }),
            variant(4, 2),
            variant(5, 7),
          ],
        },
      })
    );
    expect(run.requests).toHaveLength(1);
    expect(bodyOf(run).variables).toEqual({
      here: true,
      loc: "gid://shopify/Location/5",
      q: "location_id:5",
      sort: "INVENTORY_LEVELS_AVAILABLE",
    });
    expect(run).toMatchObject({
      result: { variant_ids: ["gid://shopify/ProductVariant/1", "gid://shopify/ProductVariant/4"], available: [-1, 2], count: 2 },
    });
  });

  it("reads stock across every location by its total", async () => {
    const run = await call(READ.lowStock, {}, ok({ productVariants: { pageInfo: { hasNextPage: false }, nodes: [] } }));
    expect(bodyOf(run).variables).toEqual({ here: false, loc: "gid://shopify/Location/0", q: null, sort: "INVENTORY_QUANTITY" });
  });

  it("sums the units sold of each product over the orders read", async () => {
    const order = (items: Array<[string, number]>, cancelledAt: string | null = null) => ({
      cancelledAt,
      lineItems: { nodes: items.map(([title, currentQuantity]) => ({ title, currentQuantity })) },
    });
    const run = await call(
      READ.bestSellers,
      { days: 30, limit: 2 },
      ok({
        orders: {
          pageInfo: { hasNextPage: false },
          nodes: [order([["Sencha", 2], ["Assam", 1]]), order([["Sencha", 3], ["Hojicha", 2]]), order([["Assam", 9]], "2026-09-30T00:00:00Z")],
        },
      })
    );
    expect(bodyOf(run).variables).toEqual({ q: "test:false created_at:>=2026-09-01T12:00:00Z" });
    expect(run).toMatchObject({ result: { titles: ["Sencha", "Hojicha"], units: [5, 2], orders_read: 3, count: 2 } });
  });

  it("finds one order by its number, past the store's own prefix", async () => {
    const run = await call(
      READ.getOrder,
      { number: 1001 },
      ok({ orders: { nodes: [ORDER(5, "TEA-10010"), ORDER(6, "TEA-1001", { displayFulfillmentStatus: "PARTIALLY_FULFILLED" })] } })
    );
    expect(bodyOf(run).variables).toEqual({ q: "name:1001" });
    expect(run).toMatchObject({
      result: {
        order_id: "gid://shopify/Order/6",
        name: "TEA-1001",
        payment: "paid",
        fulfilment: "partially_fulfilled",
        return: "no_return",
        cancelled: false,
        total: "42.50",
        currency: "EUR",
        url: `https://${DOMAIN}/admin/orders/6`,
        store: DOMAIN,
      },
    });
  });

  it("answers an order number the store does not have as not found", async () => {
    expect(await call(READ.getOrder, { number: 7 }, ok({ orders: { nodes: [] } }))).toMatchObject({ unavailable: "not-found" });
  });
});

describe("writes", () => {
  const ACTORS = [
    ["member", "account"],
    ["installation", "store"],
  ] as const;

  for (const [actor, connection] of ACTORS) {
    it(`creates a product and prices its variant, as the ${actor} on the ${connection} connection`, async () => {
      const run = await as(actor)(
        WRITE.createProduct,
        { title: "Sencha", tags: ["green"], status: "draft", price: "12.00", sku: "SEN-100" },
        ok({ productCreate: { product: { id: "gid://shopify/Product/9", variants: { nodes: [{ id: "gid://shopify/ProductVariant/3" }] } }, userErrors: [] } }),
        ok({ productVariantsBulkUpdate: { productVariants: [{ id: "gid://shopify/ProductVariant/3" }], userErrors: [] } })
      );
      expect(run.requests.map((request) => request.connection)).toEqual([connection, connection]);
      expect(bodyOf(run, 0).variables).toEqual({ product: { title: "Sencha", tags: ["green"], status: "DRAFT" } });
      expect(bodyOf(run, 1).variables).toEqual({
        id: "gid://shopify/Product/9",
        variants: [{ id: "gid://shopify/ProductVariant/3", price: "12.00", inventoryItem: { sku: "SEN-100" } }],
      });
      expect(run).toMatchObject({
        result: {
          product_id: "gid://shopify/Product/9",
          variant_id: "gid://shopify/ProductVariant/3",
          url: `https://${DOMAIN}/admin/products/9`,
        },
      });
    });
  }

  it("answers a write Shopify turned down as refused", async () => {
    const run = await call(
      WRITE.updateProduct,
      { product_id: "gid://shopify/Product/9", title: "" },
      ok({ productUpdate: { product: null, userErrors: [{ field: ["title"], message: "Title can't be blank" }] } })
    );
    expect(run).toMatchObject({ unavailable: "refused" });
  });

  it("refuses an id of another kind than the write names", async () => {
    const run = await call(WRITE.tagOrder, { order_id: "gid://shopify/Product/9", tags: ["vip"] }, ok({ tagsAdd: { node: null, userErrors: [] } }));
    expect(run).toMatchObject({ unavailable: "order-required" });
  });

  it("adds a variant by its option values", async () => {
    const run = await call(
      WRITE.addVariant,
      { product_id: "gid://shopify/Product/9", options: ["Size", "Color"], values: ["Large", "Red"], price: "15.00" },
      ok({ productVariantsBulkCreate: { productVariants: [{ id: "gid://shopify/ProductVariant/4" }], userErrors: [] } })
    );
    expect(bodyOf(run).variables).toEqual({
      id: "gid://shopify/Product/9",
      variants: [{ optionValues: [{ optionName: "Size", name: "Large" }, { optionName: "Color", name: "Red" }], price: "15.00" }],
    });
    expect(run).toMatchObject({ result: { variant_id: "gid://shopify/ProductVariant/4" } });
  });

  it("refuses option values that do not match the options", async () => {
    const run = await call(WRITE.addVariant, { product_id: "gid://shopify/Product/9", options: ["Size"], values: ["Large", "Red"] }, ok({}));
    expect(run).toMatchObject({ unavailable: "options-required" });
  });

  it("creates a smart collection from a rule", async () => {
    const run = await call(
      WRITE.createCollection,
      { title: "Green teas", match: "tag", relation: "equals", values: ["green"] },
      ok({ collectionCreate: { collection: { id: "gid://shopify/Collection/2" }, userErrors: [] } })
    );
    expect(bodyOf(run).variables).toEqual({
      collection: {
        title: "Green teas",
        sources: [
          {
            source: {
              title: "Green teas",
              inclusion: { matchType: "ALL", conditions: [{ productTag: { relation: "EQUALS", values: ["green"], matchType: "ANY" } }] },
            },
          },
        ],
      },
    });
  });

  it("sets stock under a fresh idempotency key, without comparing a count", async () => {
    const run = await call(
      WRITE.setStock,
      { variant_id: "gid://shopify/ProductVariant/3", location_id: "gid://shopify/Location/5", quantity: 12 },
      ok({ productVariant: { inventoryItem: { id: "gid://shopify/InventoryItem/8" } } }),
      ok({
        inventorySetQuantities: {
          inventoryAdjustmentGroup: { changes: [{ name: "available", quantityAfterChange: 12 }] },
          userErrors: [],
        },
      })
    );
    const { key, input } = bodyOf(run, 1).variables;
    expect(key).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(bodyOf(run, 1).query).toContain("@idempotent(key: $key)");
    expect(input).toEqual({
      name: "available",
      reason: "correction",
      quantities: [
        { inventoryItemId: "gid://shopify/InventoryItem/8", locationId: "gid://shopify/Location/5", quantity: 12, changeFromQuantity: null },
      ],
    });
    expect(run).toMatchObject({
      result: { inventory_item_id: "gid://shopify/InventoryItem/8", location_id: "gid://shopify/Location/5", available: 12 },
    });
  });

  it("adjusts stock by a change, with its reason", async () => {
    const run = await call(
      WRITE.adjustStock,
      { variant_id: "gid://shopify/ProductVariant/3", location_id: "gid://shopify/Location/5", change: -2, reason: "damaged" },
      ok({ productVariant: { inventoryItem: { id: "gid://shopify/InventoryItem/8" } } }),
      ok({
        inventoryAdjustQuantities: {
          inventoryAdjustmentGroup: { changes: [{ name: "available", quantityAfterChange: 10 }] },
          userErrors: [],
        },
      })
    );
    expect(bodyOf(run, 1).variables.input).toEqual({
      name: "available",
      reason: "damaged",
      changes: [
        { inventoryItemId: "gid://shopify/InventoryItem/8", locationId: "gid://shopify/Location/5", delta: -2, changeFromQuantity: null },
      ],
    });
    expect(run).toMatchObject({ result: { available: 10 } });
  });

  it("answers a variant the store does not have as not found, before changing stock", async () => {
    const run = await call(
      WRITE.setStock,
      { variant_id: "gid://shopify/ProductVariant/3", location_id: "gid://shopify/Location/5", quantity: 1 },
      ok({ productVariant: null })
    );
    expect(run).toMatchObject({ unavailable: "variant-not-found" });
    expect(run.requests).toHaveLength(1);
  });

  it("sets a metafield by its namespace and key", async () => {
    const run = await call(
      WRITE.setMetafield,
      { owner_id: "gid://shopify/Product/9", key: "custom.origin", value: "Shizuoka", type: "single_line_text_field" },
      ok({ metafieldsSet: { metafields: [{ id: "gid://shopify/Metafield/1" }], userErrors: [] } })
    );
    expect(bodyOf(run).variables).toEqual({
      metafields: [{ ownerId: "gid://shopify/Product/9", namespace: "custom", key: "origin", value: "Shizuoka", type: "single_line_text_field" }],
    });
  });

  it("writes a draft post under its author", async () => {
    const run = await call(
      WRITE.createArticle,
      { blog_id: "gid://shopify/Blog/1", title: "Spring harvest", author: "Lee", body: "<p>Here.</p>" },
      ok({ articleCreate: { article: { id: "gid://shopify/Article/4" }, userErrors: [] } })
    );
    expect(bodyOf(run).variables).toEqual({
      article: { blogId: "gid://shopify/Blog/1", author: { name: "Lee" }, isPublished: false, title: "Spring harvest", body: "<p>Here.</p>" },
    });
    expect(run).toMatchObject({ result: { post_id: "gid://shopify/Article/4" } });
  });

  it("publishes a product to sales channels", async () => {
    const run = await call(
      WRITE.publish,
      { product_id: "gid://shopify/Product/9", channel_ids: ["gid://shopify/Publication/1", "gid://shopify/Publication/2"] },
      ok({ publishablePublish: { userErrors: [] } })
    );
    expect(bodyOf(run).variables).toEqual({
      id: "gid://shopify/Product/9",
      input: [{ publicationId: "gid://shopify/Publication/1" }, { publicationId: "gid://shopify/Publication/2" }],
    });
  });

  it("publishes one product or one collection, not both", async () => {
    const both = { product_id: "gid://shopify/Product/9", collection_id: "gid://shopify/Collection/2", channel_ids: ["x"] };
    expect(await call(WRITE.publish, both, ok({ publishablePublish: { userErrors: [] } }))).toMatchObject({
      unavailable: "product-or-collection-required",
    });
  });
});

describe("every option list and every write that answers an id", () => {
  const PRODUCT = "gid://shopify/Product/9";
  const COLLECTION = "gid://shopify/Collection/4";
  const BLOG = "gid://shopify/Blog/2";
  const ORDER_ID = "gid://shopify/Order/6";
  const userErrors: unknown[] = [];

  // [endpoint, params, Shopify's data, the variables sent (when they matter), the result]
  const CASES: Array<[string, Record<string, unknown>, unknown, Record<string, unknown> | null, Record<string, unknown>]> = [
    [READ.listCollections, {}, { collections: { nodes: [{ id: COLLECTION, title: "Teas" }] } }, null, { ids: [COLLECTION], titles: ["Teas"], count: 1 }],
    [READ.listArticles, { blog_id: BLOG }, { blog: { articles: { nodes: [{ id: "gid://shopify/Article/3", title: "Harvest" }] } } }, { id: BLOG }, {
      ids: ["gid://shopify/Article/3"], titles: ["Harvest"], count: 1,
    }],
    [READ.listChannels, {}, { publications: { nodes: [{ id: "gid://shopify/Publication/1", catalog: { title: "Online Store" } }] } }, null, {
      ids: ["gid://shopify/Publication/1"], names: ["Online Store"], count: 1,
    }],
    [READ.listProductTypes, {}, { productTypes: { nodes: ["Tea", ""] } }, null, { types: ["Tea"], count: 1 }],
    [READ.listVendors, {}, { productVendors: { nodes: ["Acme"] } }, null, { vendors: ["Acme"], count: 1 }],
    [READ.listTags, {}, { productTags: { nodes: ["green", "loose leaf"] } }, null, { tags: ["green", "loose leaf"], count: 2 }],
    [READ.findProducts, { search: "sencha" }, { products: { nodes: [{ id: PRODUCT, title: "Sencha", status: "ACTIVE" }] } }, { q: "sencha" }, {
      ids: [PRODUCT], titles: ["Sencha"], statuses: ["active"], count: 1,
    }],
    [READ.findProducts, {}, { products: { nodes: [] } }, { q: null }, { ids: [], titles: [], statuses: [], count: 0 }],
    [READ.listVariants, { product_id: PRODUCT }, {
      product: { variants: { nodes: [{ id: "gid://shopify/ProductVariant/3", title: "100 g", sku: "SEN-100", price: "12.00" }] } },
    }, { id: PRODUCT }, { ids: ["gid://shopify/ProductVariant/3"], titles: ["100 g"], skus: ["SEN-100"], prices: ["12.00"], count: 1 }],
    [READ.listMetafields, { owner_id: PRODUCT }, {
      node: { metafields: { nodes: [{ namespace: "custom", key: "origin", type: "single_line_text_field", value: "Shizuoka" }] } },
    }, { id: PRODUCT }, { keys: ["custom.origin"], types: ["single_line_text_field"], values: ["Shizuoka"], count: 1 }],
    [READ.listMetaobjectDefinitions, {}, {
      metaobjectDefinitions: { nodes: [{ type: "tea_origin", name: "Tea origin", fieldDefinitions: [{ key: "region" }, { key: "altitude" }] }] },
    }, null, { types: ["tea_origin"], names: ["Tea origin"], fields: ["region, altitude"], count: 1 }],
    [READ.listMetaobjects, { type: "tea_origin" }, { metaobjects: { nodes: [{ id: "gid://shopify/Metaobject/1", displayName: "Shizuoka" }] } }, { type: "tea_origin" }, {
      ids: ["gid://shopify/Metaobject/1"], names: ["Shizuoka"], count: 1,
    }],
    [WRITE.updateProduct, { product_id: PRODUCT, title: "Sencha", body: "", tags: ["green"], status: "archived" }, { productUpdate: { product: { id: PRODUCT }, userErrors } }, {
      product: { id: PRODUCT, title: "Sencha", tags: ["green"], status: "ARCHIVED" },
    }, { product_id: PRODUCT }],
    [WRITE.updateVariant, { product_id: PRODUCT, variant_id: "gid://shopify/ProductVariant/3", compare_at_price: "15.00", sku: "SEN-100" }, {
      productVariantsBulkUpdate: { productVariants: [{ id: "gid://shopify/ProductVariant/3" }], userErrors },
    }, {
      id: PRODUCT,
      variants: [{ id: "gid://shopify/ProductVariant/3", compareAtPrice: "15.00", inventoryItem: { sku: "SEN-100" } }],
    }, { product_id: PRODUCT, variant_id: "gid://shopify/ProductVariant/3" }],
    [WRITE.updateCollection, { collection_id: COLLECTION, title: "Teas", image_url: "https://example.com/leaves.png", image_alt: "Leaves" }, {
      collectionUpdate: { collection: { id: COLLECTION }, userErrors },
    }, { collection: { id: COLLECTION, title: "Teas", image: { src: "https://example.com/leaves.png", altText: "Leaves" } } }, { collection_id: COLLECTION }],
    [WRITE.addToCollection, { collection_id: COLLECTION, product_ids: [PRODUCT] }, { collectionAddProducts: { collection: { id: COLLECTION }, userErrors } }, {
      id: COLLECTION, products: [PRODUCT],
    }, { collection_id: COLLECTION }],
    [WRITE.removeFromCollection, { collection_id: COLLECTION, product_ids: [PRODUCT] }, {
      collectionRemoveProducts: { job: { id: "gid://shopify/Job/1" }, userErrors },
    }, { id: COLLECTION, products: [PRODUCT] }, { collection_id: COLLECTION }],
    [WRITE.createBlog, { title: "News" }, { blogCreate: { blog: { id: BLOG }, userErrors } }, { blog: { title: "News" } }, { blog_id: BLOG }],
    [WRITE.updateBlog, { blog_id: BLOG, title: "Journal" }, { blogUpdate: { blog: { id: BLOG }, userErrors } }, { id: BLOG, blog: { title: "Journal" } }, { blog_id: BLOG }],
    [WRITE.updateArticle, { post_id: "gid://shopify/Article/3", title: "Harvest", published: true }, {
      articleUpdate: { article: { id: "gid://shopify/Article/3" }, userErrors },
    }, { id: "gid://shopify/Article/3", article: { title: "Harvest", isPublished: true } }, { post_id: "gid://shopify/Article/3" }],
    [WRITE.addImage, { product_id: PRODUCT, image_url: "https://example.com/sencha.png", image_alt: "A tin" }, { productUpdate: { product: { id: PRODUCT }, userErrors } }, {
      product: { id: PRODUCT },
      media: [{ originalSource: "https://example.com/sencha.png", mediaContentType: "IMAGE", alt: "A tin" }],
    }, { product_id: PRODUCT }],
    [WRITE.updateMetaobject, { metaobject_id: "gid://shopify/Metaobject/1", field: "region", value: "Shizuoka" }, {
      metaobjectUpdate: { metaobject: { id: "gid://shopify/Metaobject/1" }, userErrors },
    }, { id: "gid://shopify/Metaobject/1", metaobject: { fields: [{ key: "region", value: "Shizuoka" }] } }, { metaobject_id: "gid://shopify/Metaobject/1" }],
    [WRITE.tagOrder, { order_id: ORDER_ID, tags: ["gift"] }, { tagsAdd: { node: { id: ORDER_ID }, userErrors } }, { id: ORDER_ID, tags: ["gift"] }, { order_id: ORDER_ID }],
    [WRITE.noteOrder, { order_id: ORDER_ID, note: "Ring first" }, { orderUpdate: { order: { id: ORDER_ID }, userErrors } }, {
      input: { id: ORDER_ID, note: "Ring first" },
    }, { order_id: ORDER_ID }],
  ];

  for (const [name, params, data, variables, result] of CASES) {
    it(`${name} ${JSON.stringify(params)}`, async () => {
      const run = await call(name, params, ok(data));
      if (variables) expect(bodyOf(run).variables).toEqual(variables);
      expect(run).toMatchObject({ result });
    });
  }

  it("answers a blog, product or owner the store does not have as not found", async () => {
    expect(await call(READ.listArticles, { blog_id: BLOG }, ok({ blog: null }))).toMatchObject({ unavailable: "not-found" });
    expect(await call(READ.listVariants, { product_id: PRODUCT }, ok({ product: null }))).toMatchObject({ unavailable: "not-found" });
    expect(await call(READ.listMetafields, { owner_id: PRODUCT }, ok({ node: null }))).toMatchObject({ unavailable: "not-found" });
  });

  // [endpoint, params missing or wrong, the refusal]
  const REFUSALS: Array<[string, Record<string, unknown>, string]> = [
    [READ.listMetaobjects, {}, "type-required"],
    [WRITE.updateCollection, { collection_id: PRODUCT }, "collection-required"],
    [WRITE.addToCollection, { collection_id: COLLECTION, product_ids: [COLLECTION] }, "products-required"],
    [WRITE.removeFromCollection, { collection_id: COLLECTION }, "products-required"],
    [WRITE.updateArticle, { post_id: BLOG }, "post-required"],
    [WRITE.addImage, { product_id: PRODUCT }, "image-required"],
    [WRITE.updateMetaobject, { metaobject_id: "gid://shopify/Metaobject/1", field: "region" }, "value-required"],
    [WRITE.tagOrder, { order_id: ORDER_ID }, "tags-required"],
    [WRITE.noteOrder, { order_id: ORDER_ID, note: "" }, "note-required"],
  ];

  for (const [name, params, code] of REFUSALS) {
    it(`${name} refuses ${JSON.stringify(params)} as ${code}`, async () => {
      expect(await call(name, params, ok({}))).toMatchObject({ unavailable: code });
    });
  }
});

describe("a task's orders", () => {
  const ITEM = { kind: "task" as const, id: 7, title: "Ship Lee's order" };

  it("links an order by its number, keeping the store it is from", async () => {
    const run = await runAction(plugin, ACTION.linkOrder, {
      item: ITEM,
      params: { number: 1001 },
      connections: CONNECTIONS,
      now: NOW,
      responses: [ok({ orders: { nodes: [ORDER(6, "#1001")] } })],
    });
    expect(run).toMatchObject({
      change: {
        upsert: {
          [FIELD.orders]: [
            {
              ref: "gid://shopify/Order/6",
              url: `https://${DOMAIN}/admin/orders/6`,
              text: "#1001",
              state: { payment: "paid", fulfilment: "unfulfilled", return: "no_return" },
            },
          ],
        },
        set: { [STORE_KEY]: DOMAIN },
      },
    });
  });

  it("unlinks the order it is run on", async () => {
    const run = await runAction(plugin, ACTION.unlink, { item: ITEM, element: "gid://shopify/Order/6", now: NOW });
    expect(run).toMatchObject({ change: { remove: { [FIELD.orders]: ["gid://shopify/Order/6"] } } });
  });

  it("re-reads the orders changed since the last run, and tells every task holding one", async () => {
    const run = await runSchedule(plugin, "refresh", {
      since: "2026-10-01T11:45:00Z",
      connections: CONNECTIONS,
      now: NOW,
      responses: [ok({ orders: { nodes: [ORDER(6, "#1001", { displayFulfillmentStatus: "FULFILLED", returnStatus: "RETURN_REQUESTED" })] } })],
    });
    expect(bodyOf(run).variables).toEqual({ q: "updated_at:>=2026-10-01T11:30:00Z" });
    expect(run).toMatchObject({
      writes: [
        {
          target: { holding: { key: FIELD.orders, value: "gid://shopify/Order/6" } },
          upsert: {
            [FIELD.orders]: [
              {
                ref: "gid://shopify/Order/6",
                url: `https://${DOMAIN}/admin/orders/6`,
                text: "#1001",
                state: { payment: "paid", fulfilment: "fulfilled", return: "return_requested" },
              },
            ],
          },
        },
      ],
    });
  });
});
