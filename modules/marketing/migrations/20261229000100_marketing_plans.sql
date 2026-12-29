-- marketing: one row per weekly plan (the products picked, what was written for them, and where it went).
create table if not exists marketing_plans (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null references workspaces(id) on delete cascade,
  week          date not null,
  status        text not null default 'picked' check (status in ('picked', 'written', 'failed')),
  picks         jsonb not null default '[]',
  written       jsonb,
  note          text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (workspace_id, week)
);
create index if not exists marketing_plans_ws_idx on marketing_plans (workspace_id, week desc);
