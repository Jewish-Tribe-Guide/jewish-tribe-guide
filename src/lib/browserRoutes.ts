// The routes that may draw a page in a browser (renderPage.ts), so the build
// packs the browser with them (next.config.ts). Without it the drawing fails
// on the live site only, and quietly: the page just "wouldn't open".
//
// Three were listed until Jan 2, when the owner gave mikvah.org to the Add box
// and it wouldn't open: the site had turned the plain request away, and there
// was no browser there to draw it with. A dozen routes lacked it.
//
// Each is a pattern Next looks for anywhere in the route's address, so
// '/api/admin/watches' covers every route under it, and `*` stands for an id.
// browserRoutes.test.ts works out from the imports which routes need one.
export const BROWSER_ROUTES = [
  '/api/admin/drafts',
  '/api/admin/listings/*/found',
  '/api/admin/main-dishes',
  '/api/admin/read-now',
  '/api/admin/sent-posts',
  '/api/admin/setup/found',
  '/api/admin/submissions/*',
  '/api/admin/watches',
  '/api/cron/find-places',
  '/api/cron/look-again',
  '/api/cron/read-menus',
  '/api/cron/retry-emails',
  '/api/cron/shabbos-times',
  '/api/cron/watches',
  '/api/inbound/email',
  '/api/inbound/whatsapp',
  '/api/message/queue',
]
