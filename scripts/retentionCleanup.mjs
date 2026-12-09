// Retention cleanup script for MDMS.
// Calls POST /maintenance/retention-cleanup using Enterprise credentials to delete
// readings older than dataRetentionYears and audit logs older than auditRetentionYears.
// Usage:
//   npm run retention:cleanup

const API_URL = (process.env.API_URL ?? 'http://localhost:3000').replace(/\/+$/, '')
const EMAIL = process.env.SIM_EMAIL ?? 'meera.kulkarni@meterwise.in'
const PASSWORD = process.env.SIM_PASSWORD ?? 'Mdms@123'

async function main() {
  const loginRes = await fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  })
  if (!loginRes.ok) {
    throw new Error(`Login failed (${loginRes.status}): ${await loginRes.text()}`)
  }
  const { token } = await loginRes.json()

  const res = await fetch(`${API_URL}/maintenance/retention-cleanup`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) {
    throw new Error(`Retention cleanup failed (${res.status}): ${await res.text()}`)
  }
  const result = await res.json()
  console.log('Retention cleanup complete:', result)
}

main().catch((err) => {
  console.error('Retention cleanup error:', err.message)
  process.exit(1)
})
