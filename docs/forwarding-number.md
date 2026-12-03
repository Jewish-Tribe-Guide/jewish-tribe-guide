# A number to forward posts to (item 96, built Dec 3)

The user, Nov 27: the paste and the camera in "+ Add" will likely be
replaced by a phone number people forward posts to. Dec 3: start it
while the focus group is pending. The four decisions below were agreed Dec 3 and
the code is built; the account and the number are the user's to set up.

## What's already there

A forwarded message would go where "+ Add" posts already go.
`/api/message/queue` keeps the post as sent (`createSentMessage`), and
`readAndFile` (`messageFiling.ts`) reads it afterwards and files what it
says as suggestions for an admin. What it can't file waits on To do as
"Posts to sort by hand". So the number needs only a way in: a webhook
that turns a message into a sent message and calls the same
`readAndFile`. The reader, the admin's checks and To do don't change.

## Recommendation: WhatsApp, through Meta's own Cloud API

The posts people want to send are already in WhatsApp groups. On
WhatsApp, forwarding one to the guide is two taps (Forward, pick the
guide). By text message it's save the photo, open Messages, attach it,
send. The forwarding is what makes it cheaper than the paste box, so
the number should be a WhatsApp number.

- **Cost.** A message someone sends us, and our reply to it within 24
  hours, are free on Meta's Cloud API (from memory: Meta stopped
  charging for these "service" conversations in Nov 2024; to be checked
  on Meta's pricing page before signing up). We'd only reply to what
  someone sent, so we'd pay nothing to Meta. The reader's cost is the
  same as a post from "+ Add", under the same daily ceiling
  (`photoReaderSpend`).
- **Directly, not through Twilio.** Twilio can carry WhatsApp too, but
  adds its own fee per message and changes nothing we need.
- **Text messages later, if asked for.** The same webhook shape works for
  Twilio SMS/MMS. A US number that only receives is about $1–2 a month
  plus a cent or two a message (from memory, to be checked); sending
  replies by SMS needs A2P 10DLC registration, which is slow. Worth it
  only if people without WhatsApp ask.

## What the user sets up (Claude doesn't create accounts)

1. A Meta Business account (business.facebook.com) and an app with the
   WhatsApp product.
2. A phone number for it that isn't already on WhatsApp, its own SIM or
   a cheap virtual number that can receive one verification call or text.
3. The display name (e.g. "Philly Jewish Guide"), which Meta approves.
4. Four values into Vercel (and `.env.local` for dev), named in
   `.env.example`: `WHATSAPP_APP_SECRET`, `WHATSAPP_ACCESS_TOKEN` (a system
   user's permanent token), `WHATSAPP_VERIFY_TOKEN` (any long random word)
   and `WHATSAPP_NUMBERS` (`<phone number id>:philly`). The user enters
   them.
5. In the app's WhatsApp → Configuration: the webhook URL
   `https://<site>/api/inbound/whatsapp`, the same verify token, and a
   subscription to `messages`.

Before the deploy, migration `20240101000132_forwarded_posts.sql` runs on
dev, then on live with the user's OK.

## What was built

1. **`/api/inbound/whatsapp`.** GET answers Meta's verify handshake.
   POST checks `X-Hub-Signature-256` against the app secret (anything
   unsigned is refused), takes the message's text, caption and media
   (photos and PDFs; the rest gets a reply saying we read text and
   photos only), downloads the media through the Graph API into
   `site-assets/message-source/` as "+ Add" does, makes the sent message
   and runs `readAndFile` in `after()`. Meta sends a message more than
   once when we're slow, so a message's id is kept and a repeat files
   nothing.
2. **Where it came from.** Migration 132 adds the source (`whatsapp`),
   the sender's number and Meta's message id to a sent message, so To do
   marks it "On WhatsApp". The number itself never leaves the server.
3. **One reply.** "Got it, thanks. Someone checks it before it goes on
   the guide." Sent once, in the free window. Nothing more by default
   (see the decisions).
4. **Limits.** 20 messages per number in 10 minutes (a post with three
   photos is four messages), the readers' daily ceiling (past it a post
   waits, and To do's loading reads it later), and Block on To do,
   which adds the number to `blocked_sender`.
5. **Tests**, red first (`route.test.ts` beside the route,
   `whatsapp.test.ts`): unsigned refused, a repeat files once, a photo
   reaches `readAndFile` with its URL, blocked, contributions off, over
   the limit, one reply, over the ceiling, too large, an unknown number.
6. **The privacy page** says we keep the number a post was sent from.
   That's a production write to the live privacy policy, so it's shown
   to the user first and goes out only on their OK, after the code
   deploys.

Paste and camera stay in "+ Add" until the number has been used for a
while; taking them out is a separate call.

## Known limit

WhatsApp delivers a post forwarded with several photos as separate
messages, so each is kept and read on its own. If that files poorly,
messages from one number within a minute could be joined.

## Decisions (agreed Dec 3)

1. **WhatsApp through Meta's Cloud API** (recommended), or text messages
   through Twilio, or both.
2. **One number for the site, or one per community.** Recommended: one
   number per community, starting with Philly's. A message carries no
   community, and a shared number would need to ask "which city?" on
   every first message. A second community gets its own when it wants
   one (`WHATSAPP_NUMBERS` maps each number to its community).
3. **Unknown senders.** Recommended: take everyone. Every forward is
   already a suggestion an admin approves, so a stranger's post can't
   change the site; the limits and block list handle spam.
4. **Replies.** Recommended: the one "Got it" reply only. Telling the
   sender later what was filed ("Added to Food: ACME's new hours") is
   possible in a second step, but only within 24 hours of their message
   for free, and it means writing to someone's WhatsApp.
