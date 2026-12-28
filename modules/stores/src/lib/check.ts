import { jsonb, ToolError, type WorkspaceContext } from "@attentionos/core";
import { storesSettings } from "../settings.ts";
import { summarize, type StoreSummary } from "./summary.ts";

/** Reads the store now (read only) and returns what it found. Throws a plain ToolError when no store is connected. */
export async function checkStore(ws: WorkspaceContext): Promise<StoreSummary> {
  const store = ws.providers.commerce;
  if (!store) {
    throw new ToolError(
      "No store is connected.",
      'Set providers.commerce to "shopify" in config/attentionos.config.ts and add SHOPIFY_STORE_DOMAIN and SHOPIFY_ADMIN_TOKEN to .env.',
    );
  }
  const settings = storesSettings(ws.config);
  const now = ws.now();
  const since = new Date(now.getTime() - Math.max(8, settings.lateAfterDays + 30) * 86_400_000).toISOString();
  const [info, orders, products] = await Promise.all([
    store.storeInfo(),
    store.listOrders({ since, limit: 500 }),
    store.listProducts({ status: "active", limit: 500 }),
  ]);
  return summarize(info, orders, products, now, settings);
}

export async function saveSnapshot(ws: WorkspaceContext, s: StoreSummary): Promise<void> {
  await ws.sql`
    insert into store_snapshots (workspace_id, taken_at, store_name, summary)
    values (${ws.id}, ${new Date(s.checkedAt)}, ${s.store}, ${jsonb(ws.sql, s)})`;
}

export async function latestSnapshot(ws: WorkspaceContext): Promise<StoreSummary | null> {
  const rows = await ws.sql<{ summary: StoreSummary }[]>`
    select summary from store_snapshots where workspace_id = ${ws.id} order by taken_at desc limit 1`;
  return rows[0]?.summary ?? null;
}

/** Queues a chat message to the owner through the Ops outbox (delivered by ops.dispatch-outbox). */
export async function queueReport(ws: WorkspaceContext, text: string, dedupeKey: string): Promise<boolean> {
  const body = { text, format: "markdown", priority: "normal", dedupeKey };
  const rows = await ws.sql`
    insert into messages (workspace_id, channel, direction, dedupe_key, ref, body, status)
    values (${ws.id}, ${ws.config.providers.notifier}, 'out', ${dedupeKey}, ${null}, ${jsonb(ws.sql, body)}, 'queued')
    on conflict do nothing
    returning id`;
  return rows.length > 0;
}
