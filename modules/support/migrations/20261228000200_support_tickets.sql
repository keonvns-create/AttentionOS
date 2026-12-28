-- support: customer emails read by the customer service desk, with the reply draft saved for the owner.
create table if not exists support_tickets (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null references workspaces(id) on delete cascade,
  message_id    text not null,
  from_email    text not null,
  from_name     text,
  subject       text not null default '',
  received_at   timestamptz not null,
  body          text not null default '',
  order_info    jsonb,
  -- new: waiting for a draft; drafted: draft saved in the inbox; skipped: needs no reply; failed: see note
  status        text not null default 'new' check (status in ('new', 'drafted', 'skipped', 'failed')),
  note          text,
  verdict       jsonb,
  draft         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (workspace_id, message_id)
);
create index if not exists support_tickets_ws_status_idx on support_tickets (workspace_id, status, received_at desc);
