# Shopify (commerce)

Read-only access to your Shopify store for the Stores desk: store info, recent orders and products.
It never changes anything in your store.

Set `providers.commerce: "shopify"` in `config/attentionos.config.ts` and add to `.env`:

| Variable | What it is |
|---|---|
| `SHOPIFY_STORE_DOMAIN` | Your `<name>.myshopify.com` address |
| `SHOPIFY_CLIENT_ID`, `SHOPIFY_CLIENT_SECRET` | A Dev Dashboard app installed on the store with `read_orders`, `read_products` and `read_inventory`; exchanged for a 24-hour token with the client credentials grant |
| `SHOPIFY_ADMIN_TOKEN` | Instead of the two above: an Admin API access token from a custom app made in Shopify admin before 2026 |
