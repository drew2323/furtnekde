import type { CollectionConfig } from 'payload'
import { publishMcpCreates } from '@/lib/mcp'

export const Posts: CollectionConfig = {
  slug: 'posts',
  labels: { singular: 'Článek', plural: 'Články' },
  admin: { useAsTitle: 'title', defaultColumns: ['title', 'slug', 'publishedAt', 'updatedAt'] },
  access: {
    read: ({ req }) => (req.user ? true : { _status: { equals: 'published' } }),
  },
  defaultSort: '-publishedAt',
  fields: [
    {
      name: 'slug', type: 'text', required: true, unique: true, index: true, label: 'URL (slug)',
      admin: { description: 'Článek je dostupný na /blog/<slug>.' },
      validate: (value: null | string | undefined) =>
        typeof value === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)
          ? true
          : 'Použijte malá písmena, čísla a pomlčky.',
    },
    { name: 'title', type: 'text', required: true, label: 'Nadpis' },
    { name: 'excerpt', type: 'textarea', label: 'Perex' },
    { name: 'category', type: 'text', label: 'Rubrika' },
    { name: 'image', type: 'upload', relationTo: 'media', label: 'Úvodní obrázek' },
    { name: 'publishedAt', type: 'date', required: true, label: 'Datum publikace', admin: { position: 'sidebar' } },
    { name: 'content', type: 'richText', required: true, label: 'Obsah článku' },
  ],
  hooks: { beforeOperation: [publishMcpCreates] },
  versions: { drafts: true, maxPerDoc: 20 },
}
