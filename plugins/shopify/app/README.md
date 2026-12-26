# The official Shopify app

The "Initiative" app on the Shopify App Store, which connects a store to the
Shopify plug-in in one Initiative. One app serves every deployment
(`initiativetasks.com` and its subdomains), because Shopify gives an app one
page address and one webhook address, and both are the push relay's, in
[initiative_infra](https://github.com/beyonders-studio/initiative_infra/tree/main/push-relay):

- **The app's page** (`application_url`) is the relay's `/shopify`, built
  from [`pages/en/home.html`](./pages/en/home.html) and
  [`static/shopify.js`](./static/shopify.js). Inside a store's admin it shows
  the Initiative the store is connected to, or asks for one and opens the
  plug-in's connect page there.
- **Help**, in the app's menu, is the relay's `/shopify/help`, from
  [`pages/en/help.html`](./pages/en/help.html) and
  [`pages/help.css`](./pages/help.css).
- **Webhooks**, the compliance topics included, go to the relay's
  `/shopify/webhooks`, which checks Shopify's signature and forwards each to
  the deployments holding the store.
- **Redirect URLs** are each deployment's own connect callback.

[`shopify.app.toml`](./shopify.app.toml) is the app's configuration.

## Languages

Each folder in `pages/` is a language, named by its code: `en`, `de`, `es`
and `fr`. It holds that language's `home.html`, `help.html` and `nav.html`
(the app's menu), with the script's messages in `home.html`. The relay serves
the folder matching the admin's `locale`, and English for any other. A new
language is a new folder with the same three files, marked up as `en`'s are.

## Shipping a page change

The relay takes `pages/` and `static/` from this repository at the commit its
`push-relay/shopify-app.sh` names. Once a change here is on `main`, set that
commit to it and deploy the relay (initiative_infra's
`docs/runbooks/push-relay.md`).

## Deploying a configuration change

With [Shopify CLI](https://shopify.dev/docs/apps/build/cli-for-apps), from
this folder:

```bash
shopify app deploy
```

## Its IP allowlist

Shopify requires a public app to have an IP allowlist, set for the app in
Shopify's dashboard, and answers its Admin API calls from any other address
with 403. The Shopify plug-in calls from each deployment's cluster, which
leaves through Cloud NAT at fixed addresses, all of them on the list
(initiative_infra's `docs/runbooks/push-relay.md`, section 5).
