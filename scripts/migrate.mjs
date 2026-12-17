import pg from 'pg'
import { spawn } from 'node:child_process'
import { readdirSync } from 'node:fs'

const { Client } = pg
const lockId = 731_942_611

function fatal(message) {
  console.error(message)
  process.exit(1)
}

const DATABASE_URL = process.env.DATABASE_URL
if (!DATABASE_URL) fatal('DATABASE_URL is required')

const client = new Client({ connectionString: DATABASE_URL })

let child
// Forward termination signals to the migration child so the DB session lock is
// released only after the child actually exits.
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => {
    if (child && child.exitCode === null && !child.signalCode) {
      try { child.kill(signal) } catch { /* ignore */ }
    }
  })
}

await client.connect().catch((e) => fatal(`failed to connect: ${e.message}`))

try {
  await client.query("SET lock_timeout = '120s'")
  await client.query('SELECT pg_advisory_lock($1)', [lockId])
} catch (e) {
  fatal(`migration failed: could not acquire session lock within 120s: ${e.message}`)
}

const runMigrate = () =>
  new Promise((resolve, reject) => {
    child = spawn('corepack', ['pnpm', 'run', 'payload', 'migrate'], { stdio: 'inherit', env: process.env })
    child.once('error', (e) => reject(e))
    child.once('exit', (code, signal) => resolve(signal ? `signal ${signal}` : code ?? 1))
  })

// The Payload CLI can exit 0 without running anything (seen on a cold container start),
// so success is judged by payload_migrations, not by the exit code.
const expected = readdirSync(new URL('../src/migrations/', import.meta.url))
  .filter((f) => f.endsWith('.ts') && f !== 'index.ts')
  .map((f) => f.slice(0, -3))
const missing = async () => {
  const { rows } = await client.query('SELECT name FROM payload_migrations').catch(() => ({ rows: [] }))
  const applied = new Set(rows.map((r) => r.name))
  return expected.filter((name) => !applied.has(name))
}

let failure
try {
  for (let attempt = 1; attempt <= 2; attempt++) {
    const result = await runMigrate()
    if (result !== 0) {
      failure = `migration exited with ${typeof result === 'number' ? `code ${result}` : result}`
      break
    }
    const pending = await missing()
    failure = pending.length ? `migration did not apply: ${pending.join(', ')}` : undefined
    if (!failure) break
    console.error(`${failure} (attempt ${attempt})`)
  }
} catch (e) {
  failure = `migration failed: could not start: ${e.message}`
} finally {
  // The advisory lock is session-scoped; ending the client releases it.
  await client.query('SELECT pg_advisory_unlock($1)', [lockId]).catch(() => undefined)
  await client.end().catch(() => undefined)
}

if (failure) fatal(failure)
console.log(`migrations verified: ${expected.length} applied`)
