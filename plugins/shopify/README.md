# Shopify for Initiative

Brings a Shopify store into an [Initiative](https://github.com/beyonders-studio/initiative)
community: a Store dashboard of its sales, orders, returns and stock, its orders
linked on tasks, and its products, collections, blogs, images, metadata and
stock as steps an automation can call.

It runs inside Initiative: the plug-in is a manifest that says which Admin API
calls each endpoint makes and how to read the answers, and Initiative makes
them. There is no service to run beside it. It never asks Shopify for a
customer's name, email, phone or address.

## What it offers

| | |
|---|---|
| **Twenty-two reads** | Locations · collections · blogs · posts · sales channels · product types · vendors · tags · find products · variants · metafield definitions · metafields · metaobject definitions · metaobjects · sales by day · orders to fulfil · orders to fulfil at a location · returns waiting · low stock · best sellers · one order · orders changed since a time |
| **Twenty-one writes** | Create and change a product · add and change a variant · create and change a collection · add to and remove from a collection · create and change a blog · create and change a post · add a product image · set and clear a metafield · change a metaobject · publish to sales channels · set and adjust stock · tag an order · note an order |
| **Eleven announcements** | An order was placed · changed · paid · fulfilled · cancelled · refunded · a return was requested · a product was created · changed · deleted · stock changed at a location |
| **A Store dashboard** | Today's sales, the last 7 days, orders to fulfil, returns waiting, low stock and best sellers. |
| **Task links** | A task's orders, each with its payment, fulfilment and return, kept current by Shopify's webhooks and a re-read every 15 minutes; a *Shopify* section with **Link an order** and **Unlink**. |

Reads run on the store's connection, so a tile answers the same for everyone.
A write runs on a member's own Shopify account when a member makes it, and on
the store's when the community does.

Our other plug-ins can use the store's connection once a community allows
them to: the store is connected once, and each of them acts on it with the
access the store granted this app.

## Installing it

It is in beta: on each server, only the communities its operator picks, under
**Settings → Platform → Integrations → Plug-in services** on the Shopify
plug-in's registration, can find and install it.

On Initiative's cloud, install **Shopify** from Initiative's marketplace, or
Initiative from the Shopify App Store, and connect the store. Nothing else is
needed.

A self-hosted Initiative uses a Shopify app of its own. In Shopify's Dev
Dashboard, create an app and set, with `{APP_URL}` for Initiative's public
address:

| Setting | Value |
|---|---|
| Redirect URL | `{APP_URL}/api/v1/plugin-connections/callback` |
| Scopes | `read_products,write_products,read_inventory,write_inventory,read_files,write_files,read_publications,write_publications,read_content,write_content,read_metaobjects,write_metaobjects,read_orders,write_orders,read_locations,read_metaobject_definitions,read_customers,read_returns,read_draft_orders` |
| Webhooks | API version `2026-10`, to `{APP_URL}/api/v1/plugin-hooks/beyonders-studio.shopify`: `orders/create` · `orders/paid` · `orders/fulfilled` · `orders/cancelled` · `orders/updated` · `refunds/create` · `returns/request` · `products/create` · `products/update` · `products/delete` · `inventory_levels/update` · `app/uninstalled` |
| Compliance webhooks | `customers/data_request` · `customers/redact` · `shop/redact`, to the same address |

Enter the app's client ID and client secret on the Shopify plug-in's
registration in Initiative, under **Settings → Platform → Integrations →
Plug-in services**. Then, in a community, install the plug-in, enter the
store's name in its settings (`name` in `name.myshopify.com`) and press
**Connect** on *Store*.

## Working on it

The plug-in is built on [initiative-plugin-sdk](https://github.com/beyonders-studio/initiative-plugin-sdk):
`src/plugin.ts` declares everything it does.

```sh
pnpm install
pnpm run typecheck
pnpm test
pnpm run manifest        # rebuild manifest.json from src/plugin.ts, widgets bundled
pnpm run manifest:check  # CI: fail if manifest.json is stale
pnpm run listing         # at a release: manifest.json and the registry source
```

It needs an Initiative serving plug-in API 11.6 (Initiative 0.84.0).
`pnpm run listing` writes its registry source under
`registry/sources/beyonders-studio/VMKDKVZJYVEWYS/`, which publishes it once
merged.

MIT licensed.
