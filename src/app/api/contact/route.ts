import { handleContact } from '@/lib/contact-handler'

export async function POST(request: Request) {
  let input: Record<string, unknown>
  try {
    input = await request.json()
  } catch {
    return Response.json({ ok: false, message: 'Neplatný požadavek.' }, { status: 400 })
  }
  const result = await handleContact(input)
  return Response.json(result.body, { status: result.status })
}
