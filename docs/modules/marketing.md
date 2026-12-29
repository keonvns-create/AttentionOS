# Marketing

The marketing desk works out what to push in your store each week and gets the work started. Every Monday morning
it reads your store, picks the products worth pushing, writes short-video post ideas for each one into **Scripts**,
and saves a promo email in your customer inbox's **Drafts**, addressed to you. You film, post and send.

It **never posts, never sends and never changes the store**. Code checks every word before anything is saved: prices
must be the store's own, "% off" must match a real sale, links must be the products' own pages, and it holds back
anything that promises a discount code, free shipping, a guarantee, a deadline, a ranking or a health claim.

| | |
|---|---|
| Agent | Marketer (`Mk`) |
| Tier | Opt-in |
| Setup level | [Level 1](../setup/level-1.md) |
| Needs | Your store (`providers.commerce`). The customer inbox (`providers.mailbox`) for the promo email draft |
| Schedule | `marketing.weekly-plan` Mondays at 8:17 (your time zone) |

## How it picks

1. Only products it can actually sell: live, priced above $0, in stock (or stock not tracked) and on the online store.
2. Best sellers from the last 30 days first, then products on sale, then the rest in a weekly rotation.
3. A product featured in the last 3 weeks rests, unless nothing else is ready.

Each pick comes with the reason in plain words ("3 sold in the last 30 days", "on sale: $15.00, was $25.00").

## Turn it on

1. Connect your store first (see [Stores](stores.md)).
2. Studio → **Settings → Modules** → switch on **Marketing**. Or `modules: { marketing: { enabled: true } }`.
3. To run it now: **Agents → Marketer → Plan this week's marketing now**.

## Settings

`modules.marketing.settings`:

| Setting | Default | What it does |
|---|---|---|
| `productsPerWeek` | `3` | Products to push each week (1 to 6) |
| `ideasPerProduct` | `2` | Post ideas per product (1 to 4) |
| `restWeeks` | `3` | Weeks a featured product waits before it's picked again |
| `salesLookbackDays` | `30` | Days of orders used to find best sellers |
| `promoEmail` | `true` | Save a promo email draft each week (needs the customer inbox) |
| `skipProducts` | `[]` | Exact product titles never picked |
| `notify` | `true` | Send the week's plan to your chat |

## Where the work goes

- **Post ideas** appear in **Scripts** as "Product post" ideas, with the hook, the shots to film, the caption and the
  product page. Press **Write scripts** there when you want the Copywriter to turn them into full scripts.
- **The promo email** is in your customer inbox's Drafts, addressed to you. Read it, then send it to your customers
  from your store's email tool.
- Ask the Chief of Staff "what are we promoting this week?" (`marketing_get_plan`).
