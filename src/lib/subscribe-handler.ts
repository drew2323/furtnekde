import type { Payload } from 'payload'

import { ecomailConfigured, subscribe } from './ecomail'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export type SubscribeInput = { campaign?: unknown; email?: unknown; name?: unknown; website?: unknown; page?: unknown }
export type SubscribeResult = { status: number; body: { ok: boolean; message?: string; redirect?: string } }

/** Validates a form post and adds the contact to the campaign's Ecomail list (resolved server-side). */
export async function handleSubscribe(payload: Payload, input: SubscribeInput, send = subscribe): Promise<SubscribeResult> {
  // Honeypot: bots fill the hidden "website" field; pretend success.
  if (typeof input.website === 'string' && input.website.trim()) return { status: 200, body: { ok: true } }

  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : ''
  if (!EMAIL.test(email) || email.length > 254) return { status: 400, body: { ok: false, message: 'Zadejte platný e-mail.' } }
  const name = typeof input.name === 'string' ? input.name.trim().slice(0, 100) : ''
  const id = Number(input.campaign)
  if (!Number.isInteger(id) || id <= 0) return { status: 400, body: { ok: false, message: 'Formulář není správně nastavený.' } }

  const campaign = await payload.findByID({ collection: 'campaigns', id, depth: 0, disableErrors: true })
  if (!campaign || !campaign.active) return { status: 404, body: { ok: false, message: 'Tato kampaň už není aktivní.' } }
  if (!ecomailConfigured()) return { status: 503, body: { ok: false, message: 'Přihlášení je dočasně nedostupné.' } }

  try {
    await send(campaign.ecomailListId, {
      email, name: name || undefined, tags: (campaign.tags as string[] | null) || undefined,
    })
  } catch (error) {
    payload.logger.error({ err: error, campaign: id }, 'Ecomail subscribe failed')
    return { status: 502, body: { ok: false, message: 'Přihlášení se nepodařilo, zkuste to prosím znovu.' } }
  }
  return {
    status: 200,
    body: { ok: true, message: campaign.successMessage || 'Díky! Mrkněte do e-mailu.', redirect: campaign.thankYouHref || undefined },
  }
}
