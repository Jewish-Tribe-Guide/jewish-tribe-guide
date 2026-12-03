// The one name every Sentry event, span and cron check-in from the live site
// carries, set here rather than left to the SDK. Sentry 10 guessed
// `vercel-production`; Sentry 11 (Nov 22's upgrade) guesses `production`. The
// switch left the nightly email's cron monitor expecting check-ins under the
// old name, so it reported a missed run every morning while the job ran fine,
// and `npm run sentry:check`, asking for `production` only, never showed it.
// Sentry only starts on the live deployment (instrumentation.ts,
// instrumentation-client.ts), so this is only ever that.
export const SENTRY_ENVIRONMENT = 'production'
