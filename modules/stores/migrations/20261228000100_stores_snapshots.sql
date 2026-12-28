-- stores: one row per evening check of the owner's online store (read only; numbers as computed at that time).
create table if not exists store_snapshots (
  id            bigserial primary key,
  workspace_id  uuid not null references workspaces(id) on delete cascade,
  taken_at      timestamptz not null default now(),
  store_name    text not null,
  summary       jsonb not null
);
create index if not exists store_snapshots_ws_idx on store_snapshots (workspace_id, taken_at desc);
