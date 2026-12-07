// ─────────────────────────────────────────────────────────────────────────────
// Content-Security-Policy.
//
// A CSP tells the browser which origins a page may load scripts, frames, images
// and connections from, so that if something hostile ever does get into the
// page — an unescaped admin-edited string, a compromised dependency — it can't
// freely pull in more code or send what it finds somewhere else.
//
// It shipped report-only from Aug to Dec 7 (the browser reported what it
// would block and blocked nothing), and is enforced now (next.config.ts):
// the reports went quiet once the Nov 22 fixes were in. This site loads
// Google Maps, Supabase, Cloudflare Turnstile, PostHog and Sentry, so a
// wrong allowlist breaks the map or the forms for everyone. A new script or
// API host goes in this list, and e2e/csp.spec.ts fails on any violation;
// production's are still reported to Sentry (`npm run sentry:check`).
//
// What this does NOT do yet, and why:
//
//  - script-src has 'unsafe-inline'. Next's own inline scripts (the RSC payload,
//    hydration bootstrap) need either that or a per-request nonce, and a nonce
//    means the page can no longer be prerendered and cached — it would give up
//    the Cache Components work this site is built around. So inline script
//    injection is NOT stopped by this policy. What it does stop is loading
//    script from, and sending data to, origins that aren't listed — which is
//    most of what an attacker does next. Hashes are the way to close the rest.
//  - img-src allows any https: image, because listing photos and admin-pasted
//    category images come from arbitrary hosts.
// ─────────────────────────────────────────────────────────────────────────────

export type CspEnv = {
  supabaseUrl?: string
  posthogHost?: string
  sentryDsn?: string
  /** Send violation reports to Sentry. Off unless this is the real production
   *  deployment, the same gate Sentry itself uses — otherwise every local run
   *  and preview deployment would file reports into the production project. */
  reportViolations?: boolean
  /** `next dev`: React's dev build uses eval() and the dev server a websocket for
   *  hot reload, so without these nothing would run. Never true in production. */
  dev?: boolean
  /** A Vercel preview deployment: Vercel adds its toolbar (comments, the
   *  deploy's status) from vercel.live, which the owner uses to look at a
   *  change on their phone. Never on the live site. */
  vercelToolbar?: boolean
}

function originOf(value: string | undefined): string | null {
  if (!value) return null
  try {
    return new URL(value).origin
  } catch {
    return null
  }
}

/** Where Sentry wants violation reports, derived from the DSN — its "security"
 *  endpoint. Null for a missing or malformed DSN. */
export function cspReportUri(sentryDsn: string | undefined): string | null {
  if (!sentryDsn) return null
  try {
    const dsn = new URL(sentryDsn)
    const projectId = dsn.pathname.replace(/^\//, '')
    if (!dsn.username || !projectId) return null
    return `${dsn.protocol}//${dsn.host}/api/${projectId}/security/?sentry_key=${dsn.username}`
  } catch {
    return null
  }
}

export function buildCsp(env: CspEnv = {}): string {
  const supabase = originOf(env.supabaseUrl)
  const posthog = originOf(env.posthogHost)
  // posthog-js fetches its session-recording code from a sibling *-assets host
  // of its API host, so allow the whole product domain rather than one origin.
  const posthogDomain = posthog && new URL(posthog).hostname.endsWith('posthog.com') ? 'https://*.posthog.com' : null
  const sentryIngest = originOf(env.sentryDsn)
  const toolbar = env.vercelToolbar ? 'https://vercel.live' : null

  const uniq = (xs: (string | null)[]) => [...new Set(xs.filter((x): x is string => !!x))]

  const directives: Record<string, string[]> = {
    'default-src': ["'self'"],
    'script-src': uniq([
      "'self'",
      "'unsafe-inline'", // see the note above
      env.dev ? "'unsafe-eval'" : null,
      // Vercel Analytics and Speed Insights load their debug builds from here
      // under `next dev`; on Vercel they come from the site's own /_vercel/.
      env.dev ? 'https://va.vercel-scripts.com' : null,
      // Google Maps compiles WebAssembly. This allows that and not JS eval().
      "'wasm-unsafe-eval'",
      'https://maps.googleapis.com',
      'https://challenges.cloudflare.com',
      posthog,
      posthogDomain,
      toolbar,
    ]),
    // Tailwind and next/font emit inline styles.
    // Google Maps adds its own stylesheet and fonts to the page.
    'style-src': uniq(["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', toolbar]),
    // Any https: image (see above), and the database's own stored files,
    // which on a local database are plain http.
    'img-src': uniq(["'self'", 'data:', 'blob:', 'https:', supabase]),
    'font-src': uniq(["'self'", 'data:', 'https://fonts.gstatic.com', toolbar, toolbar && 'https://assets.vercel.com']),
    'connect-src': uniq([
      "'self'",
      supabase,
      // Realtime, if it's ever used, is a websocket to the same host.
      supabase ? supabase.replace(/^https:/, 'wss:') : null,
      'https://maps.googleapis.com',
      // Where Find the place's suggestions come from.
      'https://places.googleapis.com',
      // Google Maps: its map legend, and data: reads from its blob: worker.
      'https://www.gstatic.com',
      'data:',
      'https://nominatim.openstreetmap.org',
      env.dev ? 'ws://localhost:*' : null,
      posthog,
      posthogDomain,
      sentryIngest,
      toolbar,
      toolbar && 'wss://ws-us3.pusher.com',
    ]),
    // The site itself: the admin's Home page shows the page as it will
    // look in a frame (`?preview=1`), and each opening of it was reported
    // as a violation (Nov 22). Then Cloudflare's Turnstile challenge.
    'frame-src': uniq(["'self'", 'https://challenges.cloudflare.com', toolbar]),
    // posthog-js and Sentry run recorders/compression in blob: workers.
    'worker-src': ["'self'", 'blob:'],
    'manifest-src': ["'self'"],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    // Only this site may show it in a frame (the admin's Home preview).
    'frame-ancestors': ["'self'"],
  }

  const parts = Object.entries(directives).map(([name, values]) => `${name} ${values.join(' ')}`)
  const report = env.reportViolations ? cspReportUri(env.sentryDsn) : null
  if (report) parts.push(`report-uri ${report}`)
  return parts.join('; ')
}
