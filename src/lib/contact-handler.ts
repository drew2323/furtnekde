const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const RESEND = 'https://api.resend.com/emails'

export type ContactInput = { email?: unknown; name?: unknown; message?: unknown; website?: unknown; page?: unknown }
export type ContactResult = { status: number; body: { ok: boolean; message: string } }
type Send = (mail: { from: string; to: string[]; reply_to: string; subject: string; text: string }) => Promise<void>

export const contactConfig = () => ({
  apiKey: process.env.RESEND_API_KEY || '',
  from: process.env.CONTACT_FROM || 'Furt někde web <web@furtnekde.cz>',
  to: process.env.CONTACT_TO || 'jsme@furtnekde.cz',
})

export const sendViaResend: Send = async (mail) => {
  const res = await fetch(RESEND, {
    method: 'POST',
    headers: { Authorization: `Bearer ${contactConfig().apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(mail),
    signal: AbortSignal.timeout(10_000),
  })
  if (!res.ok) throw new Error(`Resend -> ${res.status}`)
}

const clean = (value: unknown, max: number) => (typeof value === 'string' ? value.replace(/\r/g, '').trim().slice(0, max) : '')

/** Validates a contact-form post and e-mails it to the team; replying answers the visitor directly. */
export async function handleContact(input: ContactInput, send: Send = sendViaResend, log: (e: unknown) => void = console.error): Promise<ContactResult> {
  if (clean(input.website, 200)) return { status: 200, body: { ok: true, message: 'Díky, zprávu jsme dostali.' } }
  const email = clean(input.email, 254).toLowerCase()
  const name = clean(input.name, 100).replace(/[\n<>"]/g, ' ')
  const message = clean(input.message, 5000)
  if (!EMAIL.test(email)) return { status: 400, body: { ok: false, message: 'Zadejte platný e-mail.' } }
  if (message.length < 2) return { status: 400, body: { ok: false, message: 'Napište nám prosím zprávu.' } }

  const cfg = contactConfig()
  if (!cfg.apiKey) return { status: 503, body: { ok: false, message: 'Odeslání je dočasně nedostupné, napište nám prosím na jsme@furtnekde.cz.' } }
  const page = clean(input.page, 200)
  try {
    await send({
      from: cfg.from,
      to: [cfg.to],
      reply_to: name ? `${name} <${email}>` : email,
      subject: `Zpráva z webu${name ? ` od ${name}` : ''}`,
      text: `${message}\n\n—\nJméno: ${name || '-'}\nE-mail: ${email}\nStránka: ${page || '-'}`,
    })
  } catch (error) {
    log(error)
    return { status: 502, body: { ok: false, message: 'Zprávu se nepodařilo odeslat, zkuste to prosím znovu nebo napište na jsme@furtnekde.cz.' } }
  }
  return { status: 200, body: { ok: true, message: 'Díky, zprávu jsme dostali. Ozveme se co nejdřív.' } }
}
