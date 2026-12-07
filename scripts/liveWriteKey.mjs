// The live write key, for one approved --prod --apply run (AGENTS.md: never
// write to production without the owner's go-ahead in the same exchange).
//
// It is not kept in .env.local. Either the owner gives it on the command
// line (PROD_SUPABASE_SERVICE_ROLE_KEY=… node …), or it waits in the Mac's
// Keychain, stored so that every read asks the owner (Dec 7):
//
//   security add-generic-password -a "$USER" -s jtg-prod-write -T "" -w
//
// `-T ""` trusts no program with it, so each read pops up macOS's own
// "allow?" dialog: a write reaches live only after the owner clicks Allow.

import { execFileSync } from 'node:child_process'

export const KEYCHAIN_SERVICE = 'jtg-prod-write'

/** The key from the command line, else from the Keychain (asking the owner),
 *  else undefined. Call it only on --prod --apply.
 *  @param {Record<string, string | undefined>} [env]
 *  @param {(service: string) => string | undefined} [read] */
export function liveWriteKey(env = process.env, read = readKeychain) {
  if (env.PROD_SUPABASE_SERVICE_ROLE_KEY) return env.PROD_SUPABASE_SERVICE_ROLE_KEY
  if (process.platform !== 'darwin' && read === readKeychain) return undefined
  return read(KEYCHAIN_SERVICE) || undefined
}

function readKeychain(service) {
  try {
    return execFileSync('security', ['find-generic-password', '-s', service, '-w'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    // Not stored, or the owner clicked Deny.
    return undefined
  }
}
