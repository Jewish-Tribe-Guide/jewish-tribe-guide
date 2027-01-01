# Running the site

What keeps watch over the live site, and what to do when it speaks up.
Checked end to end on Nov 22, 2026 (the operations sweep). How to get
data back is in `docs/backups.md`.

## What watches what

| If this goes wrong | What notices | How you hear |
| --- | --- | --- |
| The whole site is down | UptimeRobot, every 5 minutes, on `/philly` | Email to the Jewish Tribe Guide Gmail |
| A nightly job fails or doesn't run | The nightly email (09:45 UTC) lists every job's run | The nightly email |
| Resend stops handing the guide its email (its webhook switched off), or a newsletter misses two weeks | Each newsletter's nightly check fails and says which (`receivingSwitchedOff`, `quietError`; Dec 28, after 18 days unseen) | The nightly email |
| A newsletter came and couldn't be read | Retried hourly, 4 tries (`/api/cron/retry-emails`, Jan 1); its nightly check says it came and why it wasn't read; each failure goes to Sentry (`[inbound/email]`, `[retry-emails]`). If the retry job itself stops, the nightly check still names the email | The nightly email; To do once the tries are spent |
| A new community's finder is cut off (`/api/cron/find-places`) | The nightly watches run takes it up again; one place failing goes to Sentry (`[city-finder]`) | `npm run sentry:check` |
| Friday's hourly Shabbos re-read fails | Sentry (`[shabbos-times]`); it isn't in the nightly email's job list | `npm run sentry:check` |
| The nightly email itself doesn't run | Sentry cron monitor `job-nightly-email` | Email from Sentry |
| The production smoke run fails after a push to `main` | `prod-smoke-report` in CI | A GitHub issue, assigned to whoever pushed |
| Speed misses its targets (visitors and admin) | The Sundays speed email (`speedReport.ts`, from Sentry) | The site owners (`SUPERADMIN_EMAILS`) |
| A visitor hits an error | Sentry | `npm run sentry:check`; Sentry's own alert emails |
| Sentry is over its quota and dropping errors | `npm run sentry:check` fails with "dropped N event(s)" | Only when someone runs it |
| The database is lost or damaged | Supabase's daily backups (7 days), and our own weekly copy with the photos | A notification on this Mac if the weekly copy fails |
| The certificate expires | Vercel renews it (Let's Encrypt; good to Jan 5, 2027 when checked) | — |
| The domain expires | Namecheap, registered to Jul 24, 2027 | Namecheap's renewal emails |

## Found and fixed Nov 22

- **Sentry was blind from Nov 13 to Nov 22.** The map's security-policy
  reports used up the monthly error quota, so real errors were dropped
  too, and `sentry:check` printed a green tick. Fixed in PR 432: the
  policy allows what Google Maps loads, and the check says when events
  are being dropped. The quota resets about Nov 30; until then the check
  fails, as it should.
- **The nightly email's heartbeat called every good run a timeout.** The
  job ran and sent, but its "finished" check-in was lost when Vercel
  froze the function (`cronHeartbeat.ts` now waits for it to be sent).
  A Sentry "missed" or "timed out" email about it before this fix
  deployed was this, not a real failure.

## Found and fixed Dec 2

- **A "Cron failure: job-nightly-email" every morning since Nov 23, while
  the email ran fine.** Sentry 11 (Nov 22's upgrade) files the live site
  under `production`; Sentry 10 filed it under `vercel-production`. The
  monitor kept expecting check-ins under the old name too, so it marked
  that one missed every day at 10:15 UTC, and `sentry:check`, asking for
  `production` only, never listed the issue. The name is now set in code
  (`src/lib/sentryEnvironment.ts`), and the check asks for both names.
  In Sentry, delete (or mute) the `vercel-production` environment on the
  `job-nightly-email` monitor, then resolve JAVASCRIPT-NEXTJS-11.

## Only you can do these (a few minutes each)

Done Nov 22: Supabase keeps 7 days of daily backups (`docs/backups.md`);
the Turnstile keys are set for Production and the Upstash ones for
Production and Preview; UptimeRobot is green and its emails arrive; the domain's auto-renew is
on at Namecheap (held in an account other than jewishtribeguide); and
Sentry's two alert rules email on a new issue, and their email arrived
(the false nightly-email timeout, 4:47 AM Nov 22). Sentry's plan allows
one user, so only the signed-in account gets them.


Nothing left here.

## Habits

- **Weekly, by itself:** this Mac copies live every Sunday at 10:00
  (`scripts/weekly-backup.sh`, read only; asleep then, it runs on wake).
  Each run adds a line to `backups/weekly.log`, and a failure shows a
  notification. About 18 MB a copy, all kept. Installed Nov 22 and run
  once by launchd that night. To install on another Mac, or after moving
  the repo (the plist holds its path):

  ```bash
  cp scripts/weekly-backup.plist ~/Library/LaunchAgents/com.jewishtribeguide.weekly-backup.plist && launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.jewishtribeguide.weekly-backup.plist
  ```

  Glance at `backups/weekly.log` once a month: a Mac that's off for weeks
  makes no copies, and nothing else will say so.
- **Before calling work done:** `npm run sentry:check`.
- **When a community is made visible:** add an UptimeRobot monitor for
  `/<slug>`.
