// Makes the read-only key for the live database (PROD_SUPABASE_READ_KEY),
// which the scripts that only read live use instead of the service key.
// The role it names is made by migration 134 (site_reader): it can read
// every table and write none.
//
// The key is signed with the project's JWT secret (Supabase dashboard →
// Project Settings → JWT Keys → Legacy JWT secret). Copy the secret, then:
//
//   pbpaste | node scripts/mint-read-key.mjs
//
// The secret is read from the pipe and never stored or shown. The key is
// written into .env.local as PROD_SUPABASE_READ_KEY (replacing an old one)
// and not printed either. Run it after migration 134 is on live, or
// every request with the key is refused.

import { createHmac } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export const READ_ROLE = 'site_reader'
const TEN_YEARS = 10 * 365 * 24 * 3600

const b64url = (value) =>
  Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url')

/** An HS256 JWT for the read-only role, as Supabase's own keys are made. */
export function mintReadKey(secret, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (!secret || secret.length < 32) throw new Error('That is not a JWT secret (they are at least 32 characters).')
  const head = b64url({ alg: 'HS256', typ: 'JWT' })
  const body = b64url({ iss: 'supabase', role: READ_ROLE, iat: nowSeconds, exp: nowSeconds + TEN_YEARS })
  const signature = createHmac('sha256', secret).update(`${head}.${body}`).digest('base64url')
  return `${head}.${body}.${signature}`
}

/** `env` with PROD_SUPABASE_READ_KEY set to `key`, in place of any old one. */
export function withReadKey(env, key) {
  const line = `PROD_SUPABASE_READ_KEY=${key}`
  if (/^PROD_SUPABASE_READ_KEY=.*$/m.test(env)) return env.replace(/^PROD_SUPABASE_READ_KEY=.*$/m, line)
  return `${env}${env === '' || env.endsWith('\n') ? '' : '\n'}${line}\n`
}

async function main() {
  if (process.stdin.isTTY) {
    console.error('Pipe the JWT secret in: pbpaste | node scripts/mint-read-key.mjs')
    process.exit(1)
  }
  let secret = ''
  for await (const chunk of process.stdin) secret += chunk
  const key = mintReadKey(secret.trim())
  const file = '.env.local'
  writeFileSync(file, withReadKey(existsSync(file) ? readFileSync(file, 'utf8') : '', key))
  console.log(`PROD_SUPABASE_READ_KEY written to ${file}. Clear your clipboard now.`)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((e) => {
    console.error(e.message)
    process.exit(1)
  })
}
