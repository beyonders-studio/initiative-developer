/**
 * Shopify's webhooks, as Initiative maps them once it has checked and routed
 * one to the community holding the store: the announcements, the orders tasks
 * link, the app being uninstalled, and the privacy webhooks.
 */

import { runWebhook } from "initiative-plugin-sdk/testing";
import { describe, expect, it } from "vitest";

import { TOPICS } from "../src/endpoints/emissions.js";
import plugin from "../src/plugin.js";
import { EMIT, FIELD, STORE_KEY } from "../src/vocabulary.js";

const DOMAIN = "acme.myshopify.com";

const deliver = (topic: string, payload: unknown) =>
  runWebhook(plugin, {
    headers: { "X-Shopify-Topic": topic, "X-Shopify-Shop-Domain": DOMAIN, "X-Shopify-Webhook-Id": "w-1" },
    payload,
    connection: { domain: DOMAIN },
  });

/** An order as Shopify's order webhooks carry it, with no customer in it. */
const ORDER = {
  id: 820982911946154508,
  admin_graphql_api_id: "gid://shopify/Order/820982911946154508",
  name: "#9999",
  order_number: 1234,
  financial_status: "paid",
  fulfillment_status: null,
  cancelled_at: null,
  total_price: "403.00",
  current_total_price: "398.00",
  currency: "USD",
  created_at: "2026-09-30T10:00:00-04:00",
  test: false,
  line_items: [
    { title: "Sencha", quantity: 2, sku: "SEN-100", price: "199.00" },
    { title: "Gift card", quantity: 1, sku: null, price: "5.00" },
  ],
};

const LINK_REFRESH = {
  target: { holding: { key: FIELD.orders, value: ORDER.admin_graphql_api_id } },
  upsert: {
    [FIELD.orders]: [
      {
        ref: ORDER.admin_graphql_api_id,
        url: `https://${DOMAIN}/admin/orders/820982911946154508`,
        text: "#9999",
        state: { payment: "paid", fulfilment: "unfulfilled" },
      },
    ],
  },
};

describe("orders", () => {
  it("announces an order placed, with its items and no customer, and refreshes its links", async () => {
    expect(await deliver("orders/create", ORDER)).toEqual({
      event: {
        emit: EMIT.orderPlaced,
        payload: {
          order_id: ORDER.admin_graphql_api_id,
          name: "#9999",
          total: "398.00",
          currency: "USD",
          payment: "paid",
          fulfilment: "unfulfilled",
          placed_at: "2026-09-30T10:00:00-04:00",
          test: false,
          items: ["Sencha", "Gift card"],
          quantities: [2, 1],
          skus: ["SEN-100", ""],
        },
      },
      writes: [LINK_REFRESH],
    });
  });

  for (const [topic, emit] of [
    ["orders/paid", EMIT.orderPaid],
    ["orders/fulfilled", EMIT.orderFulfilled],
    ["orders/cancelled", EMIT.orderCancelled],
  ]) {
    it(`announces ${topic}`, async () => {
      expect(await deliver(topic, ORDER)).toMatchObject({ event: { emit }, writes: [LINK_REFRESH] });
    });
  }

  it("names a partial fulfilment as its links do", async () => {
    const run = await deliver("orders/fulfilled", { ...ORDER, fulfillment_status: "partial" });
    expect(run.writes?.[0].upsert?.[FIELD.orders][0].state).toEqual({ payment: "paid", fulfilment: "partially_fulfilled" });
  });

  it("announces any other change to an order, and refreshes its links", async () => {
    expect(await deliver("orders/updated", ORDER)).toMatchObject({
      event: { emit: EMIT.orderUpdated, payload: { order_id: ORDER.admin_graphql_api_id, name: "#9999" } },
      writes: [LINK_REFRESH],
    });
  });

  it("announces a refund with the items refunded", async () => {
    const refund = {
      id: 509562969,
      order_id: 450789469,
      admin_graphql_api_id: "gid://shopify/Refund/509562969",
      created_at: "2026-09-30T12:00:00-04:00",
      refund_line_items: [{ quantity: 1, line_item: { title: "Sencha", sku: "SEN-100" } }],
    };
    expect(await deliver("refunds/create", refund)).toEqual({
      event: {
        emit: EMIT.orderRefunded,
        payload: {
          order_id: "gid://shopify/Order/450789469",
          refund_id: "gid://shopify/Refund/509562969",
          refunded_at: "2026-09-30T12:00:00-04:00",
          items: ["Sencha"],
          quantities: [1],
          skus: ["SEN-100"],
        },
      },
    });
  });

  it("announces a return requested, and shows it on the order's links", async () => {
    const request = {
      id: 1,
      admin_graphql_api_id: "gid://shopify/Return/1",
      status: "requested",
      order: { id: 450789469, admin_graphql_api_id: "gid://shopify/Order/450789469" },
    };
    expect(await deliver("returns/request", request)).toEqual({
      event: { emit: EMIT.returnRequested, payload: { order_id: "gid://shopify/Order/450789469", return_id: "gid://shopify/Return/1" } },
      writes: [
        {
          target: { holding: { key: FIELD.orders, value: "gid://shopify/Order/450789469" } },
          upsert: { [FIELD.orders]: [{ ref: "gid://shopify/Order/450789469", state: { return: "return_requested" } }] },
        },
      ],
    });
  });
});

describe("products and stock", () => {
  const PRODUCT = {
    id: 788032119674292922,
    admin_graphql_api_id: "gid://shopify/Product/788032119674292922",
    title: "Sencha",
    product_type: "Tea",
    vendor: "Acme",
    status: "active",
    tags: "green, loose leaf",
  };

  it("announces a product created and changed", async () => {
    const payload = {
      product_id: PRODUCT.admin_graphql_api_id,
      title: "Sencha",
      product_type: "Tea",
      vendor: "Acme",
      status: "active",
      tags: ["green", "loose leaf"],
    };
    expect(await deliver("products/create", PRODUCT)).toEqual({ event: { emit: EMIT.productCreated, payload } });
    expect(await deliver("products/update", PRODUCT)).toEqual({ event: { emit: EMIT.productChanged, payload } });
  });

  it("announces a product deleted by its id", async () => {
    expect(await deliver("products/delete", { id: 788032119674 })).toEqual({
      event: { emit: EMIT.productDeleted, payload: { product_id: "gid://shopify/Product/788032119674" } },
    });
  });

  it("announces stock changing at a location, the item read from the level's own id", async () => {
    const level = {
      inventory_item_id: 271878346596884015,
      location_id: 24826418,
      available: 10,
      updated_at: "2026-09-30T19:00:00-05:00",
      admin_graphql_api_id: "gid://shopify/InventoryLevel/24826418?inventory_item_id=271878346596884015",
    };
    expect(await deliver("inventory_levels/update", level)).toEqual({
      event: {
        emit: EMIT.stockChanged,
        payload: {
          inventory_item_id: "gid://shopify/InventoryItem/271878346596884015",
          location_id: "gid://shopify/Location/24826418",
          available: 10,
          changed_at: "2026-09-30T19:00:00-05:00",
        },
      },
    });
  });
});

describe("the app and privacy", () => {
  it("marks the store removed when the app is uninstalled, and unlinks its orders everywhere", async () => {
    expect(await deliver("app/uninstalled", { id: 1, myshopify_domain: DOMAIN })).toEqual({
      writes: [
        {
          target: { holding: { key: STORE_KEY, value: DOMAIN } },
          set: { [FIELD.orders]: null, [STORE_KEY]: null },
        },
      ],
      status: { connection: "store", state: "removed" },
    });
  });

  it("unlinks each order a customer's redaction names", async () => {
    const run = await deliver("customers/redact", { shop_domain: DOMAIN, customer: { id: 1 }, orders_to_redact: [299938, 280263] });
    expect(run).toEqual({
      writes: ["gid://shopify/Order/299938", "gid://shopify/Order/280263"].map((ref) => ({
        target: { holding: { key: FIELD.orders, value: ref } },
        remove: { [FIELD.orders]: [ref] },
      })),
    });
  });

  it("has nothing to hand over or delete for the other privacy webhooks", async () => {
    expect(await deliver("customers/data_request", { shop_domain: DOMAIN, orders_requested: [299938] })).toEqual({});
    expect(await deliver("shop/redact", { shop_domain: DOMAIN })).toEqual({});
  });

  it("does something with every topic the app subscribes to", async () => {
    for (const topic of TOPICS) {
      const run = await deliver(topic, { ...ORDER, order: { admin_graphql_api_id: "gid://shopify/Order/1" }, location_id: 1, order_id: 1 });
      expect(Object.keys(run).length, topic).toBeGreaterThan(0);
    }
  });
});
