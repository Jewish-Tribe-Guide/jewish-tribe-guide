import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";
import { optimizedImagePatterns, storageUrl } from "./src/lib/imageHosts";
import { buildCsp } from "./src/lib/csp";
import { BROWSER_ROUTES } from "./src/lib/browserRoutes";

// Security headers applied to every response. These are the "safe" set — they
// harden against clickjacking, MIME-sniffing, and referrer leakage without
// restricting which resources the app may load, and the Content-Security-Policy
// that does (src/lib/csp.ts).
const securityHeaders = [
  // Block the site from being embedded in an <iframe> elsewhere (clickjacking).
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  // The full policy, enforced since Dec 7 (item 83): its reports were quiet
  // after the Nov 22 fixes, and the one left (Dec 2, an eval probe in the
  // admin's polyfills) was removed the same day. A browser now blocks what
  // it doesn't allow, and still reports it to Sentry from production. A new
  // script or API host goes in src/lib/csp.ts, and e2e/csp.spec.ts fails on
  // any violation. It includes frame-ancestors, so it replaces the
  // frame-ancestors-only header that used to stand beside it.
  {
    key: 'Content-Security-Policy',
    value: buildCsp({
      supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
      posthogHost: process.env.NEXT_PUBLIC_POSTHOG_HOST,
      sentryDsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
      reportViolations: process.env.VERCEL_ENV === 'production',
      vercelToolbar: process.env.VERCEL_ENV === 'preview',
      dev: process.env.NODE_ENV !== 'production',
    }),
  },
  // Stop browsers from MIME-sniffing responses into a different content type.
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  // Don't leak full URLs (which can carry context) to other origins.
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  // Force HTTPS for two years, including subdomains. Vercel already serves HTTPS.
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  // Deny powerful features the app doesn't use; keep geolocation for "use my
  // current location" (self only).
  { key: 'Permissions-Policy', value: 'geolocation=(self), camera=(), microphone=(), payment=()' },
];

const nextConfig: NextConfig = {
  // Lets the cache-round-trip e2e suite (scripts/run-cache-e2e-server.mjs)
  // build into its own directory instead of overwriting whatever `.next` the
  // real e2e/dev build left behind — it needs its own real production build
  // (Cache Components only behaves correctly there), just pointed at the
  // disposable test Supabase project instead of the real one.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  // The menu reader draws a page built by a script in a headless Chromium
  // (src/lib/renderPage.ts). On Vercel that's @sparticuz/chromium, whose
  // browser is a compressed file it unpacks at run time, found by a path
  // the build's file tracing can't see; and playwright-core loads parts of
  // itself by paths tracing can miss (it traced 87 of its files). So both
  // are listed whole for every route that may draw a page (browserRoutes.ts). (Both are already left
  // unbundled: they're on Next's own serverExternalPackages list.)
  //
  // The shul watch draws a calendar PDF as a picture to read it a week at a
  // time (src/lib/calendarRows.ts), with @napi-rs/canvas: a native module,
  // left unbundled here, whose build for the machine is a package of its
  // own that it loads by a name tracing can miss.
  serverExternalPackages: ['@napi-rs/canvas'],
  outputFileTracingIncludes: Object.fromEntries(
    BROWSER_ROUTES.map((route) => [
      route,
      ['./node_modules/@sparticuz/chromium/**', './node_modules/playwright-core/**'],
    ]).concat([
      // Any route that may read a shul's page (Read now, the watches, cron).
      ['/api/**/*', ['./node_modules/@napi-rs/canvas/**', './node_modules/@napi-rs/canvas-linux-x64-gnu/**']],
      // The Gmail script, read at run time and handed out filled in for the
      // community (newsletterScript.ts): a path tracing can't see.
      ['/api/admin/watches/newsletters', ['./scripts/newsletter-apps-script.js']],
    ]),
  ),
  images: {
    // Shared with the components that render these images, so the config and
    // the "can this be optimized?" check can't drift apart — see
    // src/lib/imageHosts.ts for why the list is narrow rather than a wildcard.
    remotePatterns: optimizedImagePatterns(storageUrl()),
    // Next's own default is 8 deviceSizes (640-3840) + 8 imageSizes (16-384)
    // — every distinct (photo, width) pair the optimizer is ever asked for
    // counts as its own Image Optimization Transformation, so a wide,
    // mostly-unused ladder is pure waste against a metered quota. Narrowed to
    // what this app actually requests, not a generic guess:
    //
    //   imageSizes — every fixed-px `sizes` prop in the app (CategoryIcon,
    //   the header logo) asks for 32/36/40/44/48px, never the default's
    //   16/128/256/384. [32, 48, 64, 96] covers those at both 1x and 2x
    //   density (36/40/44/48 all round up to 48; their 2x doubles round up
    //   to 64 or 96) with nothing left over.
    //
    //   384 was added after the ladder started at 640 and that turned out to
    //   be too coarse at the small end: a home-screen tile is half a phone's
    //   width (~187px) or a quarter of a desktop grid (~290px), and with 640
    //   as the smallest step every one of them downloaded a 640px image for a
    //   slot a third that wide — measured at 20-58 KB each. 384 covers a phone
    //   at 2x density and a desktop at 1x. It adds one variant per photo
    //   rather than replacing one (phones and 1x desktops move from 640 to
    //   384; the rest still use what they did), so the extra transformations
    //   are bounded by the number of tile photos.
    //
    //   deviceSizes — every viewport-relative `sizes` prop (the hero photo,
    //   category tile cards) sits inside a max-w-6xl (1152px) container;
    //   nothing here is a true edge-to-edge layout except the category
    //   band photo, kept in mind with the 1920 tier. Content-uploaded photos
    //   are themselves capped at 1200px on upload anyway (ImageCropModal's
    //   OUTPUT_MAX_PX), so anything above that produces the same source
    //   image again under a different label, not a sharper one.
    //
    // Same visual result at every size that's actually used — this doesn't
    // trade quality for quota, it just stops generating variants nobody
    // requests. Not a monthly lever like imageHosts.ts's kill switches;
    // this is a permanent fix, safe to leave in place regardless of usage.
    imageSizes: [32, 48, 64, 96],
    deviceSizes: [384, 640, 828, 1080, 1280, 1920],
  },
  // Cache Components. Two things this buys:
  //
  //   1. `use cache` + cacheTag on the content reads, so a category directory
  //      isn't a fresh Supabase query for every visitor of every page. The
  //      content is public, identical for everyone, and changes when an admin
  //      edits it — so it's cached until an admin edit invalidates the tag,
  //      rather than on a timer that's either too slow or too eager.
  //
  //   2. Route state preservation. Next keeps recent routes mounted behind
  //      React's <Activity> instead of unmounting them, which is exactly what
  //      the old page.tsx hand-rolled for the map — kept permanently mounted
  //      under `display: none` so pan/zoom and the selected pin survived a tab
  //      switch. That hack is gone; this replaces it properly.
  //
  // The trade-off is that component state now survives navigating away and
  // back, which it didn't before. Anything that relied on unmounting to reset
  // needs to say so explicitly — see the wizard and dropdown reset patterns.
  cacheComponents: true,
  // Partial Prefetching (Next 17 makes it the default). The community
  // layout's ensureStatic = 'navigation' keeps an address that wasn't
  // prerendered from being sent a shell before it's known to exist.
  partialPrefetching: true,
  allowedDevOrigins: ['192.168.1.176', '*.ngrok-free.dev', '*.ngrok-free.app', '*.ngrok.io'],
  async headers() {
    return [{ source: '/(.*)', headers: securityHeaders }];
  },
  // /admin and /inbox live outside /[community] (see
  // src/app/admin/[community]/layout.tsx's own comment), but the URL should
  // still read as /{community}/admin and /philly/inbox rather than sitting
  // at the bare root alongside the public site. A rewrite masks that without
  // literally moving the files under [community] — which would force them
  // to inherit [community]/layout.tsx's public SiteChrome (header/nav/
  // footer), wrong for an internal console. beforeFiles so this always wins
  // over [community]/[slug] ever trying to resolve "admin"/"inbox" as a
  // category/form slug.
  //
  // Admin is per-community now (src/app/admin/[community]/...): the
  // internal route order is /admin/{community}/..., reversed from the
  // external /{community}/admin/... — this rewrite is what reconciles the
  // two. /inbox stays hardcoded to 'philly' — same known limitation as
  // before, it's a single hospital-facing queue, not per-community.
  //
  // `:community((?!api\b).*)` — NOT plain `:community` — because 'api' is a
  // syntactically valid community slug shape (looksLikeCommunitySlug would
  // accept it) and /api/admin/submissions etc. are real, unrelated routes
  // that happen to match "/:anything/admin/:path*" too. Without this
  // exclusion the rewrite silently ate every /api/admin/* request and
  // rewrote it to a nonexistent /admin/api/... route — 404 in place of every
  // admin API call, caught by e2e/api.spec.ts's anonymous-caller coverage
  // (which expects 401, not 404) the first time this ran against a full
  // build rather than just typecheck/unit tests.
  async rewrites() {
    return {
      beforeFiles: [
        { source: '/:community((?!api\\b).*)/admin/:path*', destination: '/admin/:community/:path*' },
        { source: '/philly/inbox', destination: '/inbox' },
      ],
    };
  },
  // /admin used to redirect to /philly/admin (the shared console, back when
  // there was only one). Now it's a real, standalone page of its own — the
  // superadmin console (src/app/admin/page.tsx) — so no redirect for it.
  // /inbox keeps its redirect: it has no per-community split (one
  // hospital-facing queue) and no standalone page of its own, so the old
  // bare bookmark still needs somewhere real to land.
  // /<community>/pinned became You (Oct 14, saved places and searches): an
  // old link or a phone's bookmark lands there. Here, not in a page, so it's
  // a real 308 before anything renders (see proxy.ts on why a page's own
  // redirect can end up a JavaScript one under Cache Components).
  async redirects() {
    return [
      { source: '/inbox', destination: '/philly/inbox', permanent: true },
      { source: '/:community/pinned', destination: '/:community/you', permanent: true },
      // Not 'api' as the community, as in rewrites() above: /api/admin/eruvim
      // (gone Nov 30) was an API route, and this sent it to
      // /api/admin/categories (nextConfigRoutes.test.ts).
      // Main dishes became the Watches tab's Dishes job (Oct 21), and the
      // job pages became the tab's kinds of place (Oct 25).
      { source: '/:community((?!api\\b).*)/admin/dishes', destination: '/:community/admin/watches', permanent: false },
      // Eruvim became part of the Categories tab's Eruv row (Oct 22).
      { source: '/:community((?!api\\b).*)/admin/eruvim', destination: '/:community/admin/category-pages', permanent: false },
      // Read questions joined the missed searches in one list (Oct 29):
      // To do's searches, and the Searches page for the taught words.
      { source: '/:community((?!api\\b).*)/admin/questions', destination: '/:community/admin/searches', permanent: false },
      // Archived is a filter on Places now (the admin redesign's step 3).
      { source: '/:community((?!api\\b).*)/admin/archived', destination: '/:community/admin/places?show=archived', permanent: false },
      // Site by screen, not by device (the admin redesign's step 4): the old
      // On a computer tab held the home page's words, On a phone its tabs.
      { source: '/:community((?!api\\b).*)/admin/desktop', destination: '/:community/admin/home', permanent: false },
      { source: '/:community((?!api\\b).*)/admin/mobile', destination: '/:community/admin/home', permanent: false },
      // The name and logo were Settings' Community tab until Nov 4.
      { source: '/:community((?!api\\b).*)/admin/community', destination: '/:community/admin/home', permanent: false },
      // Header and menus joined the Home page (Nov 4): one screen, on a
      // computer or a phone.
      { source: '/:community((?!api\\b).*)/admin/menus', destination: '/:community/admin/home', permanent: false },
      // The guide's Gmail and its script went (Nov 29): the community email is
      // the site's own address, on Newsletters, and a shul's or eruv's email is a
      // source on that place.
      { source: '/:community((?!api\\b).*)/admin/team/email', destination: '/:community/admin/newsletters', permanent: false },
      { source: '/:community((?!api\\b).*)/admin/watches/newsletters', destination: '/:community/admin/newsletters', permanent: false },
      // The menu became To do, Places, Categories and Settings (Jan 2). Site's
      // list of screens is rows in Settings; a category's fields are edited
      // at /category-pages, and /categories is every admin's.
      { source: '/:community((?!api\\b).*)/admin/site', destination: '/:community/admin/settings', permanent: false },
      // Lists left Places for Settings, each list still named in the address.
      { source: '/:community((?!api\\b).*)/admin/places', has: [{ type: 'query', key: 'lists' }], destination: '/:community/admin/lists', permanent: false },
    ];
  },
};

// Wraps the build to upload source maps to Sentry so stack traces show real
// file/line instead of minified output. Silently skips the upload (build still
// succeeds) until SENTRY_ORG/SENTRY_PROJECT/SENTRY_AUTH_TOKEN are set — see
// .env.example.
export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  silent: true,
  widenClientFileUpload: true,
});
