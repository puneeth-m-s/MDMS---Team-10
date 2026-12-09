// Usage: set MDMS_ENTERPRISE_EMAIL and MDMS_ENTERPRISE_PASSWORD, then run node scripts/generateBills.mjs YYYY-MM
const month = process.argv[2]
const baseUrl = (process.env.MDMS_API_URL ?? 'http://localhost:3000').replace(/\/$/, '')
const email = process.env.MDMS_ENTERPRISE_EMAIL
const password = process.env.MDMS_ENTERPRISE_PASSWORD

const latestFinishedMonth = new Date()
latestFinishedMonth.setDate(0)
const maxMonth = `${latestFinishedMonth.getFullYear()}-${String(latestFinishedMonth.getMonth() + 1).padStart(2, '0')}`
if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month ?? '') || month > maxMonth) {
  process.stderr.write(`Choose a finished month no later than ${maxMonth} (YYYY-MM).\n`)
  process.exit(1)
}
if (!email || !password) {
  process.stderr.write('Set MDMS_ENTERPRISE_EMAIL and MDMS_ENTERPRISE_PASSWORD first.\n')
  process.exit(1)
}

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers },
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(body.message ?? `Request failed (${response.status}).`)
  return body
}

try {
  const session = await request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) })
  const result = await request('/billing/generate', {
    method: 'POST',
    headers: { Authorization: `Bearer ${session.token}` },
    body: JSON.stringify({ month }),
  })
  const skipped = result.skipped + result.noReadings
  process.stdout.write(`Bills for ${result.month}: ${result.created} created, ${skipped} skipped (${result.skipped} already billed, ${result.noReadings} without readings).\n`)
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : 'Bill generation failed.'}\n`)
  process.exitCode = 1
}
