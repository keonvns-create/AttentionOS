# Stores: the Stores desk

Opt-in module, setup level 1. Reads the owner's online store every evening (18:49 in the workspace time zone)
and sends a short report: orders and sales today and this week, orders not shipped on time, orders with a free
item, products priced at $0, and low or sold-out stock. **Read only**: it never changes the store.

User guide: [docs/modules/stores.md](../../docs/modules/stores.md).

| Path | What it does |
|---|---|
| `src/lib/summary.ts` | Deterministic summary and report text (no model) |
| `src/lib/check.ts` | Reads the store through `ws.providers.commerce`, saves `store_snapshots`, queues the report in the Ops outbox |
| `src/jobs/daily-check.ts` | `stores.daily-check` (native) |
| `src/tools/stores.ts` | MCP tools `stores_get_summary`, `stores_list_orders` (read only) |
| `skills/stores-desk` | How the Chief of Staff answers store questions |
| `migrations/` | `store_snapshots` |

Needs a `commerce` provider (`providers.commerce: "shopify"`, see `packages/providers/commerce-shopify`).
