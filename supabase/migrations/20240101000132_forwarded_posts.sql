-- Posts forwarded to the guide's WhatsApp number (Dec 3 2026, tracker 96,
-- docs/forwarding-number.md).
--
-- A forwarded message is kept as a sent message, like a post from the
-- "+ Add" box, and read the same way. This says where it came from:
--
--   sent_message.source       box:      the "+ Add" box (every row before this)
--                             whatsapp: forwarded to the WhatsApp number
--   sent_message.sender       the WhatsApp number it came from (digits, as
--                             Meta gives it), for the admin's Block; never
--                             shown on the site
--   sent_message.external_id  Meta's id for the message. Meta sends a
--                             message again when we answer slowly, so a
--                             second copy is refused by the unique index
--
--   blocked_sender            a number an admin blocked from To do: what it
--                             sends is not kept
--
-- Run in the Supabase SQL editor, dev then live, BEFORE deploying the code
-- that uses it. The "+ Add" box doesn't need it; only the WhatsApp route
-- does.
--
-- Server-only: RLS on, no policies, service_role grants alone.

alter table public.sent_message add column if not exists source text not null default 'box' check (source in ('box', 'whatsapp'));
alter table public.sent_message add column if not exists sender text;
alter table public.sent_message add column if not exists external_id text;
create unique index if not exists sent_message_external_id on public.sent_message (external_id) where external_id is not null;

create table if not exists public.blocked_sender (
  community_id text not null,
  sender       text not null,
  created_at   timestamptz not null default now(),
  primary key (community_id, sender)
);

alter table public.blocked_sender enable row level security;
grant select, insert, update, delete on public.blocked_sender to service_role;

insert into public.migration_ran (name) values ('20240101000132_forwarded_posts') on conflict (name) do nothing;
