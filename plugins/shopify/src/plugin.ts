/**
 * The plug-in, declared once: the Shopify connections Initiative runs for it,
 * the calls Initiative makes to the store for each endpoint and how it
 * reshapes the answers, what the store's webhooks announce, its widgets and
 * dashboard, and its registry listing. `pnpm run manifest` builds
 * `manifest.json` and the registry source from it.
 *
 * Nothing of the plug-in runs anywhere: Initiative makes every call itself.
 */

import { definePlugin, type ConnectionFlow } from "initiative-plugin-sdk/manifest";

import {
  addImage,
  addToCollection,
  addVariant,
  createCollection,
  createProduct,
  publish,
  removeFromCollection,
  updateCollection,
  updateProduct,
  updateVariant,
} from "./endpoints/catalog.js";
import { createBlog, createPost, updateBlog, updatePost } from "./endpoints/content.js";
import { EMIT_ENDPOINTS, EVENTS } from "./endpoints/emissions.js";
import { clearMetafield, setMetafield, updateMetaobject } from "./endpoints/metadata.js";
import {
  bestSellers,
  fulfilAtLocation,
  getOrder,
  noteOrder,
  ordersToFulfil,
  returnsWaiting,
  salesByDay,
  tagOrder,
  updatedOrders,
} from "./endpoints/orders.js";
import { adjustStock, lowStock, setStock } from "./endpoints/stock.js";
import {
  findProducts,
  listArticles,
  listBlogs,
  listChannels,
  listCollections,
  listLocations,
  listMetafieldDefinitions,
  listMetafields,
  listMetaobjectDefinitions,
  listMetaobjects,
  listProductTypes,
  listTags,
  listVariants,
  listVendors,
} from "./endpoints/store.js";
import { adminAt, graphql } from "./endpoints/support.js";
import { ACTIONS, FIELDS, HELP, LINK_EVENTS, PARTS, SCHEDULES, SETTINGS, topic } from "./linking.js";
import { MISSING_SCOPE, SCOPES } from "./scopes.js";
import { ACCOUNT, DASHBOARD_UID, LISTING_UID, PUBLIC_ID, READ, SHOP, STORE, text, WRITE } from "./vocabulary.js";
// The plug-in's version is its package.json's, the one place a release moves it.
import pkg from "../package.json" with { type: "json" };

/** The store the install's setting names, at its own address. */
const STORE_HOST = `{settings.${SHOP}}.myshopify.com`;

/** That store's `myshopify.com` domain, as an expression, in Shopify's lowercase. */
const NAMED_DOMAIN = `$lowercase(settings.${SHOP}) & ".myshopify.com"`;

/**
 * Shopify's authorization at the store, which both connections run. Shopify
 * takes its scopes comma-separated, and no PKCE.
 */
const SHOPIFY_OAUTH = {
  type: "oauth2",
  authorize_url: `https://${STORE_HOST}/admin/oauth/authorize`,
  client_id: "{vendor.client_id}",
  client_secret: "{vendor.client_secret}",
  pkce: false,
} satisfies Partial<ConnectionFlow>;

/** The store's name and domain, and the access the app holds, asked of the store just connected. */
const SHOP_CHECK = graphql(
  `query { shop { name myshopifyDomain } currentAppInstallation { accessScopes { handle } } }`,
  "{}",
  { connection: null, url: adminAt(`(${NAMED_DOMAIN})`) }
);

export default definePlugin({
  publicId: PUBLIC_ID,
  uid: LISTING_UID,
  name: "Shopify",
  // The oldest plug-in API contract this runs on: the newest any of it needs.
  // A connection lent to the publisher's other plug-ins is 11.6's.
  minPluginApi: "11.6",
  // Until the Initiative app is listed on the Shopify App Store, only the
  // communities a deployment's owner picks can install it.
  availability: "beta",
  hosts: ["*.myshopify.com", "apps.shopify.com"],
  // Shopify takes the token in its own header, bare.
  auth: { header: "X-Shopify-Access-Token", prefix: "" },
  // The plug-in keeps its links on tasks, which Initiative allows on the
  // tasks the install can read.
  scopes: ["projects:read"],
  // Every role in an initiative starts with the plug-in's use there: its task
  // actions, fields and widgets. The community takes it off a role in that
  // role's settings.
  permissions: [
    {
      id: "use",
      level: "initiative",
      name: { en: "Use Shopify", de: "Shopify nutzen", es: "Usar Shopify", fr: "Utiliser Shopify" },
      members: true,
    },
  ],
  settings: SETTINGS,

  // What the operator supplies once per deployment for the Shopify app: the
  // flows and the webhooks below name them as {vendor.<key>}.
  vendor: {
    label: text("Shopify app", "Shopify-App", "App de Shopify", "App Shopify"),
    fields: [
      { key: "client_id", type: "string", required: true, label: text("Client ID", "Client-ID", "ID de cliente", "ID client") },
      {
        key: "client_secret",
        type: "secret",
        required: true,
        label: text("Client secret", "Client-Secret", "Secreto de cliente", "Secret client"),
      },
      // The app's listing on the Shopify App Store, where a community with no
      // store named yet is sent to install it. An app of one's own, which has
      // no listing, leaves it empty and names the store in the settings first.
      {
        key: "app_handle",
        type: "string",
        label: text(
          "App name in its App Store address",
          "App-Name in der App-Store-Adresse",
          "Nombre de la app en su dirección de la App Store",
          "Nom de l'app dans son adresse de l'App Store"
        ),
      },
    ],
  },

  connections: {
    // The community's store. Its seat connects it once, from Shopify or from
    // here: Initiative makes one authorization trip to the store the settings
    // name, keeps the store's offline token, which lasts an hour and is
    // renewed with a refresh token, and keeps the connection only if it
    // reached that store with every scope granted. It checks every 15 minutes
    // that the store still has the app. The publisher's other plug-ins may
    // use it once the community allows them to.
    [STORE]: {
      scope: "static",
      lend: true,
      label: text("Shopify store", "Shopify-Shop", "Tienda de Shopify", "Boutique Shopify"),
      fields: [
        {
          key: "domain",
          type: "string",
          required: true,
          managed: true,
          label: text("Store address", "Shop-Adresse", "Dirección de la tienda", "Adresse de la boutique"),
        },
      ],
      flow: {
        ...SHOPIFY_OAUTH,
        token_url: `https://${STORE_HOST}/admin/oauth/access_token?expiring=1`,
        authorize_params: { scope: SCOPES.join(",") },
        install_url: "https://apps.shopify.com/{vendor.app_handle}",
        after_connect: {
          request: SHOP_CHECK,
          map: `{"values": {"domain": response.body.data.shop.myshopifyDomain}, "account_label": response.body.data.shop.name}`,
          refuse_when: `(
            $granted := [response.body.data.currentAppInstallation.accessScopes.handle];
            result.values.domain != ${NAMED_DOMAIN} or ${MISSING_SCOPE}
          )`,
          code: "store-not-granted",
        },
      },
      // A store that uninstalled the app answers 401; one frozen for its bill
      // 402, and one Shopify has locked 423.
      health: {
        request: graphql(`query { shop { myshopifyDomain } }`, "{}", { connection: null, url: adminAt("connection.domain") }),
        every: "15m",
        states: [
          { status: 401, state: "removed" },
          { status: 402, state: "suspended" },
          { status: 423, state: "suspended" },
        ],
      },
    },
    // Each member's own Shopify staff account, for what the plug-in does as
    // them: Shopify's online token, held to their staff permissions. It lasts
    // a day at most, with no refresh, and the member connects again after.
    [ACCOUNT]: {
      scope: "interactive",
      label: text("Your Shopify account", "Dein Shopify-Konto", "Tu cuenta de Shopify", "Votre compte Shopify"),
      fields: [],
      flow: {
        ...SHOPIFY_OAUTH,
        // Shopify's online token: the staff member's own.
        authorize_url: `${SHOPIFY_OAUTH.authorize_url}?grant_options[]=per-user`,
        token_url: `https://${STORE_HOST}/admin/oauth/access_token`,
        authorize_params: { scope: SCOPES.join(",") },
        after_connect: {
          request: SHOP_CHECK,
          map: `{"account_label": response.body.data.shop.name}`,
          refuse_when: `response.body.data.shop.myshopifyDomain != ${NAMED_DOMAIN}`,
          code: "another-store",
        },
      },
      access_hint: { api: "Shopify", scopes: SCOPES },
    },
  },

  // Initiative receives the store's webhooks, checks they are signed with the
  // app's secret, and for the community whose store sent one announces what
  // it says, keeps the orders tasks link current, and notes the app being
  // uninstalled.
  webhooks: {
    verify: {
      scheme: "hmac_sha256",
      header: "X-Shopify-Hmac-Sha256",
      encoding: "base64",
      secret: "{vendor.client_secret}",
    },
    dedup: "X-Shopify-Webhook-Id",
    route: { header: "X-Shopify-Shop-Domain", connection: STORE, field: "domain" },
    events: [...EVENTS, ...LINK_EVENTS],
    status: [{ when: topic("app/uninstalled"), connection: STORE, state: "removed" }],
  },

  endpoints: {
    [READ.listLocations]: listLocations,
    [READ.listCollections]: listCollections,
    [READ.listBlogs]: listBlogs,
    [READ.listArticles]: listArticles,
    [READ.listChannels]: listChannels,
    [READ.listProductTypes]: listProductTypes,
    [READ.listVendors]: listVendors,
    [READ.listTags]: listTags,
    [READ.findProducts]: findProducts,
    [READ.listVariants]: listVariants,
    [READ.listMetafieldDefinitions]: listMetafieldDefinitions,
    [READ.listMetafields]: listMetafields,
    [READ.listMetaobjectDefinitions]: listMetaobjectDefinitions,
    [READ.listMetaobjects]: listMetaobjects,
    [READ.salesByDay]: salesByDay,
    [READ.ordersToFulfil]: ordersToFulfil,
    [READ.fulfilAtLocation]: fulfilAtLocation,
    [READ.returnsWaiting]: returnsWaiting,
    [READ.lowStock]: lowStock,
    [READ.bestSellers]: bestSellers,
    [READ.getOrder]: getOrder,
    [READ.updatedOrders]: updatedOrders,
    [WRITE.createProduct]: createProduct,
    [WRITE.updateProduct]: updateProduct,
    [WRITE.addVariant]: addVariant,
    [WRITE.updateVariant]: updateVariant,
    [WRITE.createCollection]: createCollection,
    [WRITE.updateCollection]: updateCollection,
    [WRITE.addToCollection]: addToCollection,
    [WRITE.removeFromCollection]: removeFromCollection,
    [WRITE.createBlog]: createBlog,
    [WRITE.updateBlog]: updateBlog,
    [WRITE.createArticle]: createPost,
    [WRITE.updateArticle]: updatePost,
    [WRITE.addImage]: addImage,
    [WRITE.setMetafield]: setMetafield,
    [WRITE.clearMetafield]: clearMetafield,
    [WRITE.updateMetaobject]: updateMetaobject,
    [WRITE.publish]: publish,
    [WRITE.setStock]: setStock,
    [WRITE.adjustStock]: adjustStock,
    [WRITE.tagOrder]: tagOrder,
    [WRITE.noteOrder]: noteOrder,
    ...EMIT_ENDPOINTS,
  },

  // Linking orders to the tasks about them.
  schedules: SCHEDULES,
  fields: FIELDS,
  parts: PARTS,
  actions: ACTIONS,
  help: HELP,

  // The dashboard tiles. Each module runs in Initiative's sandbox with one
  // data source, the endpoint its tile is bound to, and returns a scene.
  widgets: {
    sales: {
      meta: {
        name: { en: "Sales", de: "Umsatz", es: "Ventas", fr: "Ventes" },
        description: {
          en: "The store's sales over the last days, after refunds, and how many orders made them.",
          de: "Der Umsatz des Shops der letzten Tage, nach Erstattungen, und wie viele Bestellungen ihn brachten.",
          es: "Las ventas de la tienda de los últimos días, tras reembolsos, y cuántos pedidos las hicieron.",
          fr: "Les ventes de la boutique des derniers jours, après remboursements, et combien de commandes les ont faites.",
        },
      },
      endpoints: [READ.salesByDay],
      module: "src/widgets/sales.ts",
      sample_data: {
        [READ.salesByDay]: {
          days: ["2026-08-03"],
          sales: ["1284.50"],
          orders: [23],
          total_sales: "1284.50",
          total_orders: 23,
          currency: "EUR",
        },
      },
      requires: { all_of: [STORE] },
    },
    "daily-sales": {
      meta: {
        name: { en: "Sales by day", de: "Umsatz pro Tag", es: "Ventas por día", fr: "Ventes par jour" },
        description: {
          en: "Each day's sales over the last days, by the store's own calendar.",
          de: "Der Umsatz jedes Tages der letzten Tage, nach dem Kalender des Shops.",
          es: "Las ventas de cada día de los últimos días, según el calendario de la tienda.",
          fr: "Les ventes de chaque jour des derniers jours, selon le calendrier de la boutique.",
        },
      },
      endpoints: [READ.salesByDay],
      module: "src/widgets/daily-sales.ts",
      sample_data: {
        [READ.salesByDay]: {
          days: ["2026-07-28", "2026-07-29", "2026-07-30", "2026-07-31", "2026-08-01", "2026-08-02", "2026-08-03"],
          sales: ["842.00", "1190.40", "655.10", "1402.75", "1980.20", "1733.00", "1284.50"],
          orders: [15, 21, 12, 26, 35, 31, 23],
          total_sales: "9087.95",
          total_orders: 163,
          currency: "EUR",
        },
      },
      requires: { all_of: [STORE] },
    },
    "order-queue": {
      meta: {
        name: { en: "Orders waiting", de: "Wartende Bestellungen", es: "Pedidos pendientes", fr: "Commandes en attente" },
        description: {
          en: "The orders waiting to be fulfilled, or with a return to settle, oldest first.",
          de: "Die Bestellungen, die auf den Versand oder eine Rücksendung warten, die ältesten zuerst.",
          es: "Los pedidos que esperan preparación o una devolución por resolver, los más antiguos primero.",
          fr: "Les commandes qui attendent d'être traitées, ou un retour à régler, les plus anciennes d'abord.",
        },
      },
      endpoints: [READ.ordersToFulfil, READ.returnsWaiting, READ.fulfilAtLocation],
      module: "src/widgets/order-queue.ts",
      sample_data: {
        [READ.ordersToFulfil]: {
          order_ids: ["gid://shopify/Order/1", "gid://shopify/Order/2", "gid://shopify/Order/3"],
          names: ["#1041", "#1043", "#1044"],
          placed_at: ["2026-08-01T09:12:00Z", "2026-08-02T14:30:00Z", "2026-08-03T08:05:00Z"],
          urls: ["#", "#", "#"],
          count: 3,
          total: 3,
        },
      },
      requires: { all_of: [STORE] },
    },
    "low-stock": {
      meta: {
        name: { en: "Running low", de: "Wird knapp", es: "Quedan pocas", fr: "Bientôt épuisé" },
        description: {
          en: "Variants with little left to sell, lowest first, at one location or across all.",
          de: "Varianten mit wenig verbleibendem Bestand, die knappsten zuerst, an einem Standort oder über alle.",
          es: "Variantes con poco que vender, las más escasas primero, en una ubicación o en todas.",
          fr: "Variantes avec peu à vendre, les plus basses d'abord, à un emplacement ou sur tous.",
        },
      },
      endpoints: [READ.lowStock],
      module: "src/widgets/low-stock.ts",
      sample_data: {
        [READ.lowStock]: {
          variant_ids: ["gid://shopify/ProductVariant/1", "gid://shopify/ProductVariant/2", "gid://shopify/ProductVariant/3"],
          products: ["Sencha", "Earl Grey", "Genmaicha"],
          variants: ["100 g", "Default Title", "250 g"],
          skus: ["SEN-100", "EG-1", "GEN-250"],
          available: [0, 2, 4],
          count: 3,
        },
      },
      requires: { all_of: [STORE] },
    },
    "best-sellers": {
      meta: {
        name: { en: "Best sellers", de: "Bestseller", es: "Más vendidos", fr: "Meilleures ventes" },
        description: {
          en: "The products sold most over the last days, by units.",
          de: "Die meistverkauften Produkte der letzten Tage, nach Stück.",
          es: "Los productos más vendidos de los últimos días, por unidades.",
          fr: "Les produits les plus vendus des derniers jours, en unités.",
        },
      },
      endpoints: [READ.bestSellers],
      module: "src/widgets/best-sellers.ts",
      sample_data: {
        [READ.bestSellers]: {
          titles: ["Sencha", "Earl Grey", "Genmaicha", "Hojicha", "Assam"],
          units: [64, 51, 38, 22, 17],
          orders_read: 163,
          count: 5,
        },
      },
      requires: { all_of: [STORE] },
    },
  },

  // A store is one community's, so nothing here names one.
  dashboards: [
    {
      uid: DASHBOARD_UID,
      public_id: "beyonders-studio.shopify-store",
      name: "Store",
      description: "The store at a glance: today's and this week's sales, orders to fulfil, returns waiting, what is running low and the best sellers.",
      layout: { columns: 12 },
      widgets: [
        {
          id: "today",
          type: "sales",
          title: "Today's sales",
          grid: { x: 0, y: 0, w: 3, h: 3 },
          binding: { endpoint_id: READ.salesByDay, params: { days: 1 } },
        },
        {
          id: "week",
          type: "daily-sales",
          title: "This week's sales",
          grid: { x: 3, y: 0, w: 9, h: 3 },
          binding: { endpoint_id: READ.salesByDay, params: { days: 7 } },
        },
        {
          id: "fulfil",
          type: "order-queue",
          title: "Orders to fulfil",
          grid: { x: 0, y: 3, w: 4, h: 4 },
          binding: { endpoint_id: READ.ordersToFulfil },
        },
        {
          id: "returns",
          type: "order-queue",
          title: "Returns waiting",
          grid: { x: 4, y: 3, w: 4, h: 4 },
          binding: { endpoint_id: READ.returnsWaiting },
        },
        {
          id: "low",
          type: "low-stock",
          title: "Running low",
          grid: { x: 8, y: 3, w: 4, h: 4 },
          binding: { endpoint_id: READ.lowStock },
        },
        {
          id: "best",
          type: "best-sellers",
          title: "Best sellers this month",
          grid: { x: 0, y: 7, w: 12, h: 4 },
          binding: { endpoint_id: READ.bestSellers, params: { days: 30 } },
        },
      ],
    },
  ],

  // The registry listing. The dashboard is not a listing of its own: it is
  // bundled in the manifest, and a deployment publishes it from there.
  listing: {
    publisher: "beyonders-studio",
    summary: "Your Shopify store's sales, orders and stock on a dashboard, its orders on your tasks, and your catalog in your automations.",
    description: [
      "Bring a Shopify store into your community.",
      "",
      "Install Initiative from the Shopify App Store and connect the store to a community, or connect it from the plug-in here. A Store dashboard then shows today's and this week's sales, the orders waiting to be fulfilled, returns waiting, what is running low and the best sellers, for everyone, across every location.",
      "",
      "Tasks link to the orders they are about and show each one's payment, fulfilment and return as it changes. Automations start when an order is placed, paid, fulfilled, cancelled or refunded, a return is requested, a product changes or stock moves, and they can create and change products, variants, collections, blog posts, images, metafields and stock, as the store or as a member on their own Shopify account.",
      "",
      "The plug-in never reads a customer's name, email, phone or address.",
    ].join("\n"),
    avatar: "assets/avatar.png",
    images: [],
    version: pkg.version,
    // The oldest Initiative that lends a connection; an older one refuses
    // this manifest.
    minAppVersion: "0.84.0",
    releaseNotes: "An order changing is announced, and our other plug-ins can use the store's connection once a community allows them to. Needs Initiative 0.84.0.",
  },
});
