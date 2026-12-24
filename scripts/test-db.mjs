#!/usr/bin/env node
// Starts the write suites' database on this machine and loads the starting
// data, the same way every CI job does (.github/actions/own-test-database
// runs this too). See scripts/testDatabase.mjs for why it's always local.
//
//   npm run test:db          start it if it isn't running, then load the seed
//   npm run test:db -- seed  load the seed again (a clean start for a suite)
//   npm run test:db -- stop  stop it and throw its data away
//
// Needs Docker running, and about 3 GB. The seed replaces every row, so a
// suite run after it starts from the same data CI's does.
import { execFileSync } from 'node:child_process'
import { readFileSync, rmSync } from 'node:fs'
import { SUPABASE_CLI, isLocalAddress, parseStatus, startWithOneRetry } from './testDatabase.mjs'

// Only what the suites use: no Studio, Storage, Realtime, email or logs.
const LEFT_OUT = 'realtime,storage-api,imgproxy,mailpit,postgres-meta,studio,edge-runtime,logflare,vector,supavisor'
const DB_CONTAINER = `supabase_db_${readFileSync('supabase/config.toml', 'utf-8').match(/^project_id = "([^"]+)"/m)[1]}`

const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: 'inherit', ...opts })
const supabase = (...args) => run('npx', ['-y', SUPABASE_CLI, ...args])

// Its errors are kept (and still printed) so a taken port can be told apart.
function startOnce() {
  try {
    run('npx', ['-y', SUPABASE_CLI, 'start', '-x', LEFT_OUT], { stdio: ['inherit', 'inherit', 'pipe'], encoding: 'utf-8' })
  } catch (err) {
    if (err.stderr) process.stderr.write(err.stderr)
    throw err
  }
}
const RETRY_WAIT_MS = 5000

function seed() {
  const status = parseStatus(execFileSync('npx', ['-y', SUPABASE_CLI, 'status', '-o', 'env'], { encoding: 'utf-8' }))
  // restore.mjs writes wherever it's pointed: make sure that's this machine.
  if (!isLocalAddress(status.API_URL)) throw new Error(`Not a local Supabase: ${status.API_URL}`)
  run('node', ['scripts/restore.mjs', 'supabase/seed', '--no-files', '--replace'], {
    env: { ...process.env, RESTORE_URL: status.API_URL, RESTORE_KEY: status.SERVICE_ROLE_KEY },
  })
  const psql = (file) => run('docker', ['exec', '-i', DB_CONTAINER, 'psql', '-q', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1'], { input: readFileSync(file), stdio: ['pipe', 'inherit', 'inherit'] })
  // The seed keeps its ids; move the id counters past them.
  psql('scripts/reset-sequences.sql')
  // Its changes dated up to today: What changed shows the last 30 days.
  psql('scripts/seed-fresh-dates.sql')
  // What the tests need that the seed's real content hasn't got.
  psql('scripts/seed-test-fixtures.sql')
  forgetSavedReads()
}

/** The site's saved reads of the database, from before this seed. A build
 *  keeps them (.next/cache/fetch-cache) and `next start` serves them: the
 *  seed's fixture rows get new ids each time it loads, so an event the
 *  API listed had no page (404), on this machine only and only once a
 *  suite had run before (Dec 23: events.spec failed on the second full
 *  run of the night, and passed with the folder set aside). CI builds on
 *  a clean runner and never had them. */
function forgetSavedReads(dir = '.next/cache/fetch-cache') {
  rmSync(dir, { recursive: true, force: true })
}

const command = process.argv[2] ?? 'start'
try {
  if (command === 'start') {
    startWithOneRetry({
      start: startOnce,
      stop: () => supabase('stop', '--no-backup'),
      wait: () => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, RETRY_WAIT_MS),
    })
    seed()
  } else if (command === 'seed') {
    seed()
  } else if (command === 'stop') {
    supabase('stop', '--no-backup')
  } else {
    throw new Error(`Unknown command "${command}": start, seed or stop.`)
  }
} catch (err) {
  console.error(err.message)
  process.exit(1)
}
