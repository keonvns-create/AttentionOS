-- websites: its own space. Businesses found on map listings with no website, the site built for each, and the pitch
-- and invoice drafted for the owner's yes. Nothing here is ever sent: the owner texts each one himself.
create table if not exists web_leads (
  id                   uuid primary key default gen_random_uuid(),
  workspace_id         uuid not null references workspaces(id) on delete cascade,
  place_id             text not null,
  name                 text not null,
  search               text not null,
  category             text,
  phone                text,
  address              text,
  maps_url             text,
  rating               numeric,
  review_count         int,
  why                  text not null,
  listing              jsonb not null,
  status               text not null default 'found'
                       check (status in ('found', 'built', 'held', 'pitch_ready', 'texted', 'said_yes', 'invoiced', 'paid', 'passed', 'not_interested')),
  slug                 text,
  copy                 jsonb,
  site_html            text,
  pitch                text,
  invoice              jsonb,
  invoice_no           int,
  note                 text,
  found_at             timestamptz not null default now(),
  built_at             timestamptz,
  updated_at           timestamptz not null default now(),
  unique (workspace_id, place_id),
  unique (workspace_id, slug),
  unique (workspace_id, invoice_no)
);
create index if not exists web_leads_status_idx on web_leads (workspace_id, status, found_at desc);
