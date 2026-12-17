// @vitest-environment node
import { getPayload, Payload } from 'payload'
import { REST_POST } from '@payloadcms/next/routes'
import config from '@/payload.config'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { isPublicAddress } from '@/lib/mcp'

let payload: Payload
const run = Date.now()
const email = `mcp-int-${run}@example.cz`
const fullKey = `mcp-full-${run}`
const readKey = `mcp-read-${run}`
const slug = `mcp-int-${run}`
const post = REST_POST(config)

async function mcp(method: string, params: object, key?: string) {
  const res = await post(
    new Request('http://localhost:3000/api/mcp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
        ...(key ? { Authorization: `Bearer ${key}` } : {}),
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    }),
    { params: Promise.resolve({ slug: ['mcp'] }) },
  )
  const body = await res.text()
  const line = body.split('\n').find((l) => l.startsWith('data: '))
  return { status: res.status, json: line ? JSON.parse(line.slice(6)) : null }
}

const call = async (name: string, args: object, key = fullKey) => {
  const { json } = await mcp('tools/call', { name, arguments: args }, key)
  return json.result.content[0].text as string
}
const docJson = (text: string) => JSON.parse(text.match(/```json\n([\s\S]*?)\n```/)![1])

describe('MCP agent access (issue #13)', () => {
  beforeAll(async () => {
    delete process.env.ECOMAIL_API_KEY // no live Ecomail list validation
    payload = await getPayload({ config: await config })
    const user = await payload.create({ collection: 'users', data: { email, password: `pw-${run}` } })
    const all = { find: true, create: true, update: true }
    await payload.create({
      collection: 'payload-mcp-api-keys',
      data: { user: user.id, label: fullKey, enableAPIKey: true, apiKey: fullKey, pages: all, campaigns: all, media: { find: true, update: true } },
    })
    await payload.create({
      collection: 'payload-mcp-api-keys',
      data: { user: user.id, label: readKey, enableAPIKey: true, apiKey: readKey, pages: { find: true } },
    })
  })

  afterAll(async () => {
    await payload.delete({ collection: 'pages', where: { slug: { like: slug } } })
    await payload.delete({ collection: 'campaigns', where: { name: { equals: slug } } })
    await payload.delete({ collection: 'media', where: { alt: { equals: slug } } })
    await payload.delete({ collection: 'payload-mcp-api-keys', where: { label: { in: [fullKey, readKey] } } })
    await payload.delete({ collection: 'users', where: { email: { equals: email } } })
  })

  it('rejects requests without a valid key', async () => {
    expect((await mcp('tools/list', {})).status).toBe(401)
    expect((await mcp('tools/list', {}, 'not-a-key')).status).toBe(401)
  })

  it('exposes only the tools a key allows and never delete', async () => {
    const names = (key: string) => mcp('tools/list', {}, key).then((r) => r.json.result.tools.map((t: { name: string }) => t.name))
    const full = await names(fullKey)
    expect(full).toEqual(expect.arrayContaining(['findPages', 'createPages', 'updatePages', 'createCampaigns', 'uploadMedia', 'markdownToRichText']))
    expect(full.some((n: string) => n.startsWith('delete'))).toBe(false)
    const read = await names(readKey)
    expect(read).toContain('findPages')
    expect(read).not.toContain('createPages')
    expect(read).not.toContain('updatePages')
  })

  it('builds a published landing page with an uploaded image and an Ecomail form', async () => {
    const png = await sharp({ create: { width: 40, height: 30, channels: 3, background: '#c86432' } }).png().toBuffer()
    const media = JSON.parse(await call('uploadMedia', { alt: slug, data_base64: png.toString('base64'), filename: 'Jaro v Alpách' }))
    expect(media).toMatchObject({ width: 40, height: 30, url: expect.stringMatching(/Jaro-v-Alpach.*\.png$/) })

    const body = JSON.parse(await call('markdownToRichText', { markdown: 'Text s **tučným** [odkazem](https://furtnekde.cz).' }))
    expect(body.root.children[0].type).toBe('paragraph')

    const campaign = docJson(await call('createCampaigns', { name: slug, ecomailListId: 999 }))
    const page = docJson(
      await call('createPages', {
        slug, pageType: 'standard', title: 'Jaro v Alpách',
        layout: [
          { blockType: 'section', style: 'hero', heading: 'Jaro', body, image: media.id },
          { blockType: 'leadForm', heading: 'Checklist', campaign: campaign.id, buttonLabel: 'Chci' },
        ],
      }),
    )
    expect(page._status).toBe('published')
    expect(page.layout.map((b: { blockType: string }) => b.blockType)).toEqual(['section', 'leadForm'])

    const draft = docJson(await call('createPages', { slug: `${slug}-draft`, pageType: 'standard', title: 'Koncept', _status: 'draft' }))
    expect(draft._status).toBe('draft')
  })

  it('rejects non-images and internal source URLs', async () => {
    expect(await call('uploadMedia', { alt: slug, data_base64: Buffer.from('<html></html>').toString('base64') })).toMatch(/Nečitelný obrázek/)
    expect(await call('uploadMedia', { alt: slug, source_url: 'http://127.0.0.1/x.png' })).toMatch(/Interní adresy/)
    expect(await call('uploadMedia', { alt: slug })).toMatch(/právě jeden zdroj/)
  })

  it('classifies addresses for the SSRF guard', () => {
    expect(isPublicAddress('8.8.8.8')).toBe(true)
    expect(isPublicAddress('2a00:1450::1')).toBe(true)
    for (const a of ['127.0.0.1', '10.1.2.3', '192.168.1.1', '172.20.0.1', '169.254.169.254', '100.100.1.1', '::1', 'fd00::1', '::ffff:127.0.0.1']) {
      expect(isPublicAddress(a), a).toBe(false)
    }
  })
})
