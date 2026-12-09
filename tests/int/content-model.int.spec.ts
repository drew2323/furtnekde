import { getPayload, Payload } from 'payload'
import config from '@/payload.config'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const richText = (text: string) => ({
  root: {
    type: 'root', direction: 'ltr' as const, format: '' as const, indent: 0, version: 1,
    children: [{
      type: 'paragraph', direction: 'ltr' as const, format: '' as const, indent: 0, version: 1,
      children: [{ type: 'text', detail: 0, format: 0, mode: 'normal' as const, style: '', text, version: 1 }],
    }],
  },
})

let payload: Payload
const suffix = Date.now()

describe('WordPress content model', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
  })

  afterAll(async () => {
    await payload.delete({ collection: 'posts', where: { slug: { like: `int-${suffix}` } } })
    await payload.delete({ collection: 'pages', where: { slug: { like: `int-${suffix}` } } })
  })

  it('publishes posts and hides drafts from anonymous readers', async () => {
    const base = { content: richText('Obsah'), publishedAt: '2025-01-01T00:00:00.000Z', title: 'Článek' }
    await payload.create({ collection: 'posts', data: { ...base, _status: 'published', slug: `int-${suffix}-public` } })
    await payload.create({ collection: 'posts', data: { ...base, slug: `int-${suffix}-draft` }, draft: true })

    const visible = await payload.find({
      collection: 'posts', draft: true, overrideAccess: false, where: { slug: { like: `int-${suffix}` } },
    })
    expect(visible.docs.map((post) => post.slug)).toEqual([`int-${suffix}-public`])
  })

  it('rejects post slugs that would not form a clean /blog/<slug> URL', async () => {
    for (const slug of ['Velka-Pismena', 'blog/vnoreny', 'mezera v url']) {
      await expect(payload.create({
        collection: 'posts',
        data: { _status: 'published', content: richText('x'), publishedAt: '2025-01-01T00:00:00.000Z', slug, title: 'x' },
      })).rejects.toThrow()
    }
  })

  it('accepts only FAPI form UUIDs in the order block', async () => {
    const page = (formId: string, index: number) => payload.create({
      collection: 'pages',
      data: {
        _status: 'published', layout: [{ blockType: 'fapiForm', formId }], pageType: 'course',
        slug: `int-${suffix}-fapi-${index}`, title: 'Kurz',
      },
    })
    await expect(page('"><script>alert(1)</script>', 1)).rejects.toThrow()
    const created = await page('965e17d4-444d-46df-8087-ca5908b95635', 2)
    expect(created.layout?.[0]).toMatchObject({ anchor: 'form', blockType: 'fapiForm' })
  })

  it('rejects unsafe links in navigation', async () => {
    await expect(payload.updateGlobal({
      slug: 'navigation',
      data: { items: [{ href: 'javascript:alert(1)', label: 'Zlý odkaz' }] },
    })).rejects.toThrow()
  })
})
