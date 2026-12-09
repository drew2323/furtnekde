/**
 * Minimal server-side Ecomail client. The API key never leaves the server
 * (Ecomail rejects browser calls via CORS anyway).
 */
const BASE = 'https://api2.ecomailapp.cz'

export type EcomailList = { id: number; name: string }
type Fetch = typeof fetch

const apiKey = () => process.env.ECOMAIL_API_KEY || ''
export const ecomailConfigured = () => apiKey().length > 0

async function call(path: string, init: RequestInit = {}, f: Fetch = fetch) {
  const res = await f(`${BASE}${path}`, {
    ...init,
    headers: { key: apiKey(), 'Content-Type': 'application/json', ...(init.headers || {}) },
    signal: AbortSignal.timeout(10_000),
  })
  if (!res.ok) throw new Error(`Ecomail ${init.method || 'GET'} ${path.split('?')[0]} -> ${res.status}`)
  return res.json()
}

export async function getLists(f?: Fetch): Promise<EcomailList[]> {
  const data = await call('/lists', {}, f)
  const rows = Array.isArray(data) ? data : data?.data || []
  return rows.map((l: { id: number; name: string }) => ({ id: Number(l.id), name: String(l.name) }))
}

export async function subscribe(
  listId: number,
  subscriber: { email: string; name?: string; tags?: string[] },
  f?: Fetch,
) {
  const subscriber_data: Record<string, unknown> = { email: subscriber.email }
  if (subscriber.name) subscriber_data.name = subscriber.name
  if (subscriber.tags?.length) subscriber_data.tags = subscriber.tags
  return call(`/lists/${listId}/subscribe`, {
    method: 'POST',
    body: JSON.stringify({
      subscriber_data,
      // Automations on the list are triggered by the add, same as the old WP forms.
      trigger_autoresponders: true,
      // Never overwrite an existing contact's data/tags; never resubscribe someone who opted out.
      update_existing: false,
      resubscribe: false,
      skip_confirmation: true,
    }),
  }, f)
}
