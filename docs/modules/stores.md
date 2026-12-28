# Stores

The Stores desk keeps an eye on your online store so you don't have to open it every day. Every evening it reads
the store and sends you one short message: how many orders and how much in sales today and this week, which orders
haven't shipped on time, any order with a free item, any product for sale at $0, and what's sold out or running low.

It is **read only**. It never changes prices, products, orders or refunds. When something needs fixing, it tells
you what and where.

| | |
|---|---|
| Agent | Chief of Staff (`Cs`) |
| Tier | Opt-in |
| Setup level | [Level 1](../setup/level-1.md) |
| Needs | A store: Shopify today (`providers.commerce: "shopify"`) |
| Schedule | `stores.daily-check` at 18:49 in your time zone |

## Turn it on

1. In Shopify admin: **Settings → Apps → Develop apps → Build apps in Dev Dashboard → Create app**. Give it the
   scopes `read_orders`, `read_products` and `read_inventory` (nothing else), release the version, then
   **Install app** on your store. On the app's **Settings** page, copy the **Client ID** and **Client secret**.
   (An app made in Shopify admin before 2026 can use its Admin API access token instead.)
2. In Studio → **Settings → Connections**, fill in **Shopify store address** (`<name>.myshopify.com`),
   **Shopify client ID** and **Shopify client secret**.
3. In `config/attentionos.config.ts` set `providers.commerce: "shopify"` and turn the module on:
   `modules: { stores: { enabled: true } }`. Studio's **Modules** page can switch it on too.
4. Run `attentionos doctor`: the Shopify line should say "Connected to" your store.

## Ask about it

In Telegram, Discord or Claude Code, ask the Chief of Staff "how's the store?" or "what needs shipping?". It answers
from `stores_get_summary` and `stores_list_orders`.

## Settings

`config.modules.stores.settings`:

| Setting | Default | What it does |
|---|---|---|
| `lateAfterDays` | `3` | An order not shipped after this many days counts as late |
| `lowStockAt` | `5` | Tracked products at or below this count as running low |
| `notify` | `true` | Send the evening report to your chat; off still saves it |
