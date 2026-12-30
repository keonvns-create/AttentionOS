-- trading: its own space. Trade ideas written after each close, each waiting for the owner's yes, and what happened.
-- Orders only ever go to the Alpaca paper (practice money) account.
create table if not exists trading_plans (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null references workspaces(id) on delete cascade,
  day           date not null,
  symbol        text not null,
  setup         text not null,
  why           text not null,
  entry         numeric not null,
  stop          numeric not null,
  target        numeric not null,
  qty           int not null check (qty > 0),
  risk_usd      numeric not null,
  status        text not null default 'planned' check (status in ('planned', 'asked', 'placed', 'skipped', 'refused')),
  order_id      text,
  note          text,
  created_at    timestamptz not null default now(),
  decided_at    timestamptz,
  unique (workspace_id, day, symbol)
);
create index if not exists trading_plans_ws_idx on trading_plans (workspace_id, day desc);
