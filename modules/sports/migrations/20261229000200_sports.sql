-- sports: its own space. Daily boards, the picks it made (for the scorecard) and the entries the owner logged.
create table if not exists sports_boards (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null references workspaces(id) on delete cascade,
  day           date not null,
  built_at      timestamptz not null default now(),
  games         int not null default 0,
  picks         jsonb not null default '[]',
  entries       jsonb not null default '[]',
  markets       jsonb not null default '[]',
  lines         jsonb not null default '[]',
  credits_used  int not null default 0,
  credits_left  int,
  note          text,
  unique (workspace_id, day)
);

create table if not exists sports_picks (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null references workspaces(id) on delete cascade,
  day           date not null,
  kind          text not null check (kind in ('player', 'game')),
  event_id      text not null,
  sport         text not null,
  starts_at     timestamptz not null,
  label         text not null,
  team          text,
  prob          numeric not null,
  result        text not null default 'open' check (result in ('open', 'won', 'lost', 'void')),
  graded_at     timestamptz,
  created_at    timestamptz not null default now(),
  unique (workspace_id, kind, event_id, label)
);
create index if not exists sports_picks_open_idx on sports_picks (workspace_id, result, starts_at);

create table if not exists sports_entries (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null references workspaces(id) on delete cascade,
  played_at     timestamptz not null default now(),
  app           text not null,
  amount        numeric not null check (amount >= 0),
  legs          jsonb not null default '[]',
  result        text not null default 'open' check (result in ('open', 'won', 'lost', 'void')),
  payout        numeric,
  note          text
);
create index if not exists sports_entries_ws_idx on sports_entries (workspace_id, played_at desc);
