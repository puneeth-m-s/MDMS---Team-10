// Development only. Set MDMS_ENVIRONMENT=Development and enterprise login variables before running.
if (process.env.MDMS_ENVIRONMENT !== 'Development') {
  process.stderr.write('Refusing to run: set MDMS_ENVIRONMENT=Development. The API also enforces Development mode.\n')
  process.exit(1)
}

const baseUrl = (process.env.MDMS_API_URL ?? 'http://localhost:3000').replace(/\/$/, '')
const email = process.env.MDMS_ENTERPRISE_EMAIL
const password = process.env.MDMS_ENTERPRISE_PASSWORD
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
  const result = await request('/billing/dev/settle-old', {
    method: 'POST',
    headers: { Authorization: `Bearer ${session.token}` },
  })
  process.stdout.write(`Old bills settled: ${result.paid} paid, ${result.pending} pending, ${result.overdue} overdue.\n`)
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : 'Bill settlement failed.'}\n`)
  process.exitCode = 1
}
