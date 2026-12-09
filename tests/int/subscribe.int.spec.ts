import { getPayload, Payload } from 'payload'
import config from '@/payload.config'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { handleSubscribe } from '@/lib/subscribe-handler'

let payload: Payload
let campaignId: number
let inactiveId: number
const name = `int-campaign-${Date.now()}`

describe('Ecomail sign-up campaigns', () => {
  beforeAll(async () => {
    delete process.env.ECOMAIL_API_KEY // no live Ecomail calls (list validation hook is skipped)
    payload = await getPayload({ config: await config })
    campaignId = (await payload.create({ collection: 'campaigns', data: { name, ecomailListId: 999, tags: ['web'] } })).id
    inactiveId = (await payload.create({ collection: 'campaigns', data: { name: `${name}-off`, ecomailListId: 998, active: false } })).id
  })
  afterAll(async () => {
    await payload.delete({ collection: 'campaigns', where: { name: { like: name } } })
  })

  it('adds the contact to the campaign list resolved server-side', async () => {
    process.env.ECOMAIL_API_KEY = 'test'
    const send = vi.fn().mockResolvedValue({})
    const res = await handleSubscribe(payload, { campaign: campaignId, email: ' Jana@Example.cz ', name: 'Jana', listId: 1 } as never, send)
    expect(res.status).toBe(200)
    expect(res.body.ok).toBe(true)
    expect(send).toHaveBeenCalledWith(999, { email: 'jana@example.cz', name: 'Jana', tags: ['web'] })
  })

  it('rejects bad input and inactive campaigns without calling Ecomail', async () => {
    process.env.ECOMAIL_API_KEY = 'test'
    const send = vi.fn()
    expect((await handleSubscribe(payload, { campaign: campaignId, email: 'nope' }, send)).status).toBe(400)
    expect((await handleSubscribe(payload, { campaign: 'x', email: 'a@b.cz' }, send)).status).toBe(400)
    expect((await handleSubscribe(payload, { campaign: inactiveId, email: 'a@b.cz' }, send)).status).toBe(404)
    expect((await handleSubscribe(payload, { campaign: 99999999, email: 'a@b.cz' }, send)).status).toBe(404)
    const bot = await handleSubscribe(payload, { campaign: campaignId, email: 'a@b.cz', website: 'spam' }, send)
    expect(bot.body.ok).toBe(true)
    expect(send).not.toHaveBeenCalled()
  })

  it('reports Ecomail failures without leaking details', async () => {
    process.env.ECOMAIL_API_KEY = 'test'
    const send = vi.fn().mockRejectedValue(new Error('Ecomail POST /lists/999/subscribe -> 500'))
    const res = await handleSubscribe(payload, { campaign: campaignId, email: 'a@b.cz' }, send)
    expect(res.status).toBe(502)
    expect(res.body.message).not.toMatch(/Ecomail|500/)
  })

  it('is unavailable when the API key is missing', async () => {
    delete process.env.ECOMAIL_API_KEY
    expect((await handleSubscribe(payload, { campaign: campaignId, email: 'a@b.cz' }, vi.fn())).status).toBe(503)
  })
})
