// The live project's gateway takes only the project's own API keys as
// `apikey` (anon, service role, publishable, secret), so the read-only key
// (migration 134, scripts/mint-read-key.mjs) is refused there on its own,
// though the database itself accepts it. Supabase's way to act as another
// role is the public anon key as `apikey` and the role's key as the bearer
// token. Found Dec 7: "Invalid API key" alone, the live rows with the anon
// key beside it.
//
// A script hands the read key to supabase-js (or to the app's own client) as
// if it were a service key; this puts the anon key in `apikey` on the way
// out, on any request that carries the read key there and on no other.
// supabase-js looks up the global fetch on every request, so one call at the
// top of a script covers every client it makes, before or after.

/** A fetch that sends the read key as the bearer token beside the anon key. */
export function readKeyFetch(base, keys) {
  return (input, init) => {
    const { readKey, anonKey } = keys()
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined))
    if (!readKey || headers.get('apikey') !== readKey) return base(input, init)
    if (!anonKey) {
      throw new Error(
        'Needs PROD_SUPABASE_ANON_KEY beside PROD_SUPABASE_READ_KEY: the live project only takes its own keys as apikey. It is the public anon key (Supabase, Project Settings, API keys).',
      )
    }
    headers.set('apikey', anonKey)
    headers.set('authorization', `Bearer ${readKey}`)
    return base(input, { ...init, headers })
  }
}

/** Every request this process makes with the read key goes out as above.
 *  @param {Record<string, string | undefined>} [env] */
export function readLiveWithReadKey(env = process.env) {
  if (globalThis.fetch.liveReadKey) return
  const wrapped = readKeyFetch(globalThis.fetch, () => ({ readKey: env.PROD_SUPABASE_READ_KEY, anonKey: env.PROD_SUPABASE_ANON_KEY }))
  wrapped.liveReadKey = true
  globalThis.fetch = wrapped
}
