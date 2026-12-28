# Shopify (commerce)

Read-only access to your Shopify store for the Stores desk: store info, recent orders and products.
It never changes anything in your store.

Set `providers.commerce: "shopify"` in `config/attentionos.config.ts` and add to `.env`:

| Variable | What it is |
|---|---|
| `SHOPIFY_STORE_DOMAIN` | Your `<name>.myshopify.com` address |
| `SHOPIFY_ADMIN_TOKEN` | Admin API access token of a custom app with `read_orders`, `read_products` and `read_inventory` |

To get the token: Shopify admin → Settings → Apps and sales channels → Develop apps → Create an app →
Configure Admin API scopes (the three read scopes above) → Install app → reveal the Admin API access token once.
