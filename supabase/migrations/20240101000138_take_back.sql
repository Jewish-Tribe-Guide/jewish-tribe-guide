-- Take back (Dec 12, board take-back): someone who sent a suggestion can
-- pull it while it still waits, from Your updates on You. It's kept as a
-- record, not deleted:
--
--   submission.status   'withdrawn': its sender took it back. It leaves the
--                       admin's To do, and approve and reject (both only on
--                       'pending') can't reach it. Undo puts it back to
--                       'pending'. reviewed_at is when it was taken back.
--   sent_message.status 'taken_back': a post taken back whole, before an
--                       admin decided anything from it. Undo puts it back
--                       to 'left' if it had left items for an admin, else 'reading'.
--
-- Run in the Supabase SQL editor, dev then live, BEFORE the code that uses
-- it deploys: without it Take back says it couldn't, and nothing else
-- changes. Running it twice changes nothing.

alter table public.submission drop constraint if exists submission_status_check;
alter table public.submission add constraint submission_status_check
  check (status in ('pending', 'approved', 'rejected', 'withdrawn'));

alter table public.sent_message drop constraint if exists sent_message_status_check;
alter table public.sent_message add constraint sent_message_status_check
  check (status in ('reading', 'filed', 'left', 'done', 'taken_back'));

insert into public.migration_ran (name) values ('20240101000138_take_back') on conflict (name) do nothing;
