-- email: the email assistant for the owner's own inbox. Each morning sort, the emails it read and how it sorted them.
-- Nothing is ever sent from here; junk only moves to Trash after the owner's yes.
create table if not exists email_sorts (
  id             uuid primary key default gen_random_uuid(),
  workspace_id   uuid not null references workspaces(id) on delete cascade,
  since          timestamptz not null,
  started_at     timestamptz not null default now(),
  status         text not null default 'reading' check (status in ('reading', 'sorted', 'failed')),
  counts         jsonb not null default '{}',
  trash_status   text not null default 'none' check (trash_status in ('none', 'asked', 'trashed', 'kept')),
  note           text
);
create index if not exists email_sorts_ws_idx on email_sorts (workspace_id, started_at desc);

create table if not exists email_items (
  id             uuid primary key default gen_random_uuid(),
  workspace_id   uuid not null references workspaces(id) on delete cascade,
  sort_id        uuid not null references email_sorts(id) on delete cascade,
  message_id     text not null,
  from_addr      text not null,
  from_name      text,
  subject        text not null,
  received_at    timestamptz not null,
  bulk           boolean not null default false,
  snippet        text not null default '',
  references_ids jsonb,
  bucket         text check (bucket in ('important', 'reply', 'fyi', 'junk')),
  summary        text,
  draft_saved    boolean not null default false,
  trashed        boolean not null default false,
  unique (workspace_id, message_id)
);
create index if not exists email_items_sort_idx on email_items (sort_id, bucket);
