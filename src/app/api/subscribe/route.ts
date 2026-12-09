import config from '@payload-config'
import { getPayload } from 'payload'

import { handleSubscribe } from '@/lib/subscribe-handler'

export async function POST(request: Request) {
  let input: Record<string, unknown> = {}
  try {
    input = await request.json()
  } catch {
    return Response.json({ ok: false, message: 'Neplatný požadavek.' }, { status: 400 })
  }
  const payload = await getPayload({ config })
  const result = await handleSubscribe(payload, input)
  return Response.json(result.body, { status: result.status })
}
