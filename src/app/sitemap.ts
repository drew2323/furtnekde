import type { MetadataRoute } from 'next'
import { getPayload } from 'payload'

import config from '@/payload.config'
import { siteUrl } from '@/lib/site'

export const dynamic = 'force-dynamic'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const payload = await getPayload({ config })
  const published = { _status: { equals: 'published' } } as const
  const [pages, posts] = await Promise.all([
    payload.find({ collection: 'pages', depth: 0, limit: 1000, pagination: false, where: published, select: { slug: true, pageType: true, updatedAt: true } }),
    payload.find({ collection: 'posts', depth: 0, limit: 1000, pagination: false, where: published, select: { slug: true, updatedAt: true } }),
  ])
  const base = siteUrl()
  return [
    ...pages.docs.map((p) => ({
      url: p.pageType === 'home' ? `${base}/` : `${base}/${p.slug}`,
      lastModified: p.updatedAt,
      priority: p.pageType === 'home' ? 1 : 0.7,
    })),
    ...posts.docs.map((p) => ({ url: `${base}/blog/${p.slug}`, lastModified: p.updatedAt, priority: 0.6 })),
  ].filter((entry, i, all) => all.findIndex((e) => e.url === entry.url) === i)
}
