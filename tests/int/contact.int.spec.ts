import { afterEach, describe, expect, it, vi } from 'vitest'

import { handleContact } from '@/lib/contact-handler'

const ok = { email: 'Jana@Example.cz', name: 'Jana', message: 'Ahoj, dotaz na kurz.', page: '/kontakt' }

describe('contact form', () => {
  afterEach(() => { delete process.env.RESEND_API_KEY })

  it('mails the team with reply-to set to the visitor', async () => {
    process.env.RESEND_API_KEY = 'test'
    const send = vi.fn().mockResolvedValue(undefined)
    const res = await handleContact(ok, send)
    expect(res.status).toBe(200)
    const mail = send.mock.calls[0][0]
    expect(mail.to).toEqual(['jsme@furtnekde.cz'])
    expect(mail.reply_to).toBe('Jana <jana@example.cz>')
    expect(mail.from).toMatch(/@furtnekde\.cz>$/)
    expect(mail.text).toContain('Ahoj, dotaz na kurz.')
  })

  it('rejects invalid input and silently drops bots', async () => {
    process.env.RESEND_API_KEY = 'test'
    const send = vi.fn()
    expect((await handleContact({ ...ok, email: 'x' }, send)).status).toBe(400)
    expect((await handleContact({ ...ok, message: ' ' }, send)).status).toBe(400)
    expect((await handleContact({ ...ok, website: 'http://spam' }, send)).body.ok).toBe(true)
    expect(send).not.toHaveBeenCalled()
  })

  it('handles missing key and provider errors without leaking details', async () => {
    expect((await handleContact(ok, vi.fn())).status).toBe(503)
    process.env.RESEND_API_KEY = 'test'
    const res = await handleContact(ok, vi.fn().mockRejectedValue(new Error('Resend -> 500')), () => {})
    expect(res.status).toBe(502)
    expect(res.body.message).not.toMatch(/Resend|500/)
  })
})
