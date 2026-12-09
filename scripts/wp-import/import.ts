/**
 * Imports content/wp-snapshot.json (built by scripts/wp-import/extract.py) into Payload.
 *
 * Usage:   pnpm import:wp                      (dry run: prints what would change)
 *          WP_IMPORT_APPLY=1 pnpm import:wp    (writes pages, posts, media, navigation, footer)
 *
 * Idempotent: documents are matched by slug, media by original filename.
 * Never run against production data without a separate approved launch issue,
 * a fresh backup and a rollback plan (docs/OPERATIONS.md).
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { JSDOM } from 'jsdom'
import { getPayload } from 'payload'
import { convertHTMLToLexical, editorConfigFactory } from '@payloadcms/richtext-lexical'
import config from '../../src/payload.config'

type Img = { src: string; alt?: string | null } | null
type Link = { label?: string | null; href?: string | null } | null
type SnapBlock = Record<string, unknown> & { blockType: string }
type SnapPage = { slug: string; title: string; layout: SnapBlock[] }
type SnapPost = {
  slug: string; title: string; excerpt?: string | null; publishedAt: string
  categories?: string[]; image: Img; body: string
}
type Snapshot = {
  navigation: unknown; footer: unknown; pages: SnapPage[]; posts: SnapPost[]
}

/** Pages that are not imported; they are replaced by permanent redirects (next.config.ts). */
const SKIP_PAGES = new Set(['kurz-letadlem-s-detmi'])
const COURSE_SLUGS = new Set(['letadlem-s-miminky-a-malymi-detmi', 'planovani-dovolene'])

const LOCAL_MIME: Record<string, string> = {
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.avif': 'image/avif',
}

const apply = process.argv.includes('--apply') || process.env.WP_IMPORT_APPLY === '1'
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..')

const fixHref = (href?: string | null) =>
  !href ? href : href === '/kurz-letadlem-s-detmi' ? '/letadlem-s-miminky-a-malymi-detmi' : href.replace(/&amp;/g, '&')

// Sign-up forms of the old WP site and the Ecomail lists their automations hang on.
const CAMPAIGNS: Record<string, { name: string; listId: number }> = {
  'balici-seznam': { name: 'Balicí seznam zdarma', listId: 11 },
  'cestovaci-tip': { name: 'Cestovací tip každé úterý', listId: 19 },
  'jak-zacit-cestovat': { name: 'Jak začít cestovat s malými dětmi', listId: 22 },
  'ebook-10-chyb': { name: 'E-book 10 chyb při létání', listId: 23 },
  'tajny-podcast': { name: 'Tajná podcastová série', listId: 18 },
  'vip-planovani': { name: 'VIP plánování dovolené', listId: 20 },
}

async function main() {
  const snap = JSON.parse(await fs.readFile(path.join(root, 'content/wp-snapshot.json'), 'utf8')) as Snapshot
  const payload = await getPayload({ config })
  const editorConfig = await editorConfigFactory.default({ config: payload.config })
  const rich = (html?: string | null) =>
    html && html.trim()
      ? convertHTMLToLexical({ editorConfig, html: html.replace(/href="\/kurz-letadlem-s-detmi"/g, 'href="/letadlem-s-miminky-a-malymi-detmi"'), JSDOM })
      : null

  const mediaCache = new Map<string, Promise<number | null>>()
  const media = (img: Img): Promise<number | null> => {
    if (!img?.src) return Promise.resolve(null)
    const filename = decodeURIComponent(new URL(img.src, 'https://local.invalid').pathname.split('/').pop() || '')
    if (!mediaCache.has(filename)) mediaCache.set(filename, loadMedia(img.src, img.alt, filename))
    return mediaCache.get(filename)!
  }
  const loadMedia = async (src: string, alt: string | null | undefined, filename: string) => {
    const found = await payload.find({ collection: 'media', where: { filename: { equals: filename } }, limit: 1 })
    let id = found.docs[0]?.id as number | undefined
    if (!id && apply) {
      let data: Buffer
      let mimetype: string
      if (src.startsWith('/')) {
        // Local asset shipped with the app (public/), e.g. the home hero photo.
        data = await fs.readFile(path.join(root, 'public', src))
        mimetype = LOCAL_MIME[path.extname(src).toLowerCase()] || 'application/octet-stream'
      } else {
        const res = await fetch(src, { headers: { 'User-Agent': 'Mozilla/5.0 (furtnekde content migration)' } })
        if (!res.ok) throw new Error(`Image download failed ${res.status}: ${src}`)
        data = Buffer.from(await res.arrayBuffer())
        mimetype = res.headers.get('content-type') || 'image/png'
      }
      const doc = await payload.create({
        collection: 'media',
        data: { alt: alt || filename.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ').trim() },
        file: { data, mimetype, name: filename, size: data.length },
      })
      id = doc.id as number
    }
    return id ?? null
  }

  const link = (l: Link) => (l?.label && l?.href ? { label: l.label, href: fixHref(l.href) } : undefined)

  /** Uploads inline <img> to Media and tags them so the Lexical converter creates upload nodes. */
  const richWithMedia = async (html?: string | null) => {
    if (!html?.trim()) return null
    let out = html
    for (const tag of new Set(html.match(/<img\b[^>]*>/g) || [])) {
      const src = tag.match(/\ssrc="([^"]+)"/)?.[1]?.replace(/&amp;/g, '&')
      if (!src?.startsWith('http')) { out = out.split(tag).join(''); continue }
      const alt = tag.match(/\salt="([^"]*)"/)?.[1] || ''
      const id = await media({ src: src.replace(/-\d+x\d+(\.[a-z]+)$/i, '$1'), alt })
      out = out.split(tag).join(id ? `<img data-lexical-upload-relation-to="media" data-lexical-upload-id="${id}" src="${src}" alt="${alt}">` : '')
    }
    return numericUploadIds(rich(out))
  }

  /** The HTML importer stores upload ids as strings; Postgres ids are numbers. */
  const numericUploadIds = <T,>(node: T): T => {
    if (Array.isArray(node)) node.forEach(numericUploadIds)
    else if (node && typeof node === 'object') {
      const n = node as Record<string, unknown>
      if (n.type === 'upload' && typeof n.value === 'string' && /^\d+$/.test(n.value)) n.value = Number(n.value)
      Object.values(n).forEach(numericUploadIds)
    }
    return node
  }

  const block = async (b: SnapBlock): Promise<Record<string, unknown> | null> => {
    switch (b.blockType) {
      case 'section': {
        const cards = (b.cards as Record<string, unknown>[]) || []
        const gallery = await Promise.all(((b.gallery as Img[]) || []).map(media))
        return {
          blockType: 'section',
          style: b.style,
          eyebrow: b.eyebrow || undefined,
          heading: b.heading || undefined,
          body: await richWithMedia(b.body as string),
          image: await media(b.image as Img),
          gallery: gallery.filter((x): x is number => x !== null),
          buttons: ((b.buttons as Link[]) || []).map(link).filter(Boolean),
          cards: await Promise.all(cards.map(async (c) => ({
            eyebrow: c.eyebrow || undefined,
            title: c.title || undefined,
            body: await richWithMedia(c.body as string),
            image: await media(c.image as Img),
            link: link(c.link as Link) || {},
          }))),
        }
      }
      case 'faq':
        return { blockType: 'faq', heading: b.heading || 'Časté dotazy', items: b.items }
      case 'fapiForm':
        return { blockType: 'fapiForm', anchor: b.anchor || undefined, formId: b.formId }
      case 'leadForm':
        return {
          blockType: 'leadForm', anchor: b.anchor || undefined, askName: b.askName,
          withMessage: b.withMessage, buttonLabel: b.buttonLabel,
          campaign: b.campaign ? await campaign(b.campaign as string) : undefined,
        }
      case 'postList':
        return { blockType: 'postList', limit: 12 }
      default:
        console.warn(`  ! unknown block ${b.blockType} skipped`)
        return null
    }
  }

  const campaignIds = new Map<string, Promise<number | undefined>>()
  const campaign = (key: string) => {
    if (!campaignIds.has(key)) campaignIds.set(key, (async () => {
      const def = CAMPAIGNS[key]
      if (!def) { console.warn(`  ! unknown campaign ${key}`); return undefined }
      const found = await payload.find({ collection: 'campaigns', where: { name: { equals: def.name } }, limit: 1 })
      if (found.docs[0]) return found.docs[0].id
      console.log(`${apply ? '' : '[dry] '}create campaigns/${def.name} -> Ecomail list ${def.listId}`)
      if (!apply) return undefined
      const doc = await payload.create({ collection: 'campaigns', data: { name: def.name, ecomailListId: def.listId, active: true } })
      return doc.id
    })())
    return campaignIds.get(key)!
  }

  const upsert = async (collection: 'pages' | 'posts', slug: string, data: Record<string, unknown>) => {
    // Main table, not versions: legacy rows created before drafts were enabled have no version record.
    const found = await payload.find({ collection, where: { slug: { equals: slug } }, limit: 1 })
    const existing = found.docs[0]
    console.log(`${apply ? '' : '[dry] '}${existing ? 'update' : 'create'} ${collection}/${slug}`)
    if (!apply) return
    const doc = { ...data, _status: 'published' } as never
    if (existing) await payload.update({ collection, id: existing.id, data: doc })
    else await payload.create({ collection, data: doc })
  }

  for (const page of snap.pages) {
    if (SKIP_PAGES.has(page.slug)) { console.log(`skip pages/${page.slug} (redirect)`); continue }
    const layout = (await Promise.all(page.layout.map(block))).filter(Boolean)
    await upsert('pages', page.slug, {
      slug: page.slug,
      title: page.title,
      pageType: page.slug === '/' ? 'home' : COURSE_SLUGS.has(page.slug) ? 'course' : 'standard',
      meta: { title: page.title },
      layout,
    })
  }

  for (const post of snap.posts) {
    await upsert('posts', post.slug, {
      slug: post.slug,
      title: post.title,
      excerpt: post.excerpt || undefined,
      category: post.categories?.[0],
      publishedAt: post.publishedAt,
      image: await media(post.image),
      content: await richWithMedia(post.body),
    })
  }

  console.log(`${apply ? '' : '[dry] '}update globals navigation, footer`)
  if (apply) {
    await payload.updateGlobal({ slug: 'navigation', data: snap.navigation as Record<string, unknown> })
    await payload.updateGlobal({ slug: 'footer', data: snap.footer as Record<string, unknown> })
  }
  console.log(`done: ${snap.pages.length - SKIP_PAGES.size} pages, ${snap.posts.length} posts, ${mediaCache.size} media${apply ? '' : ' (dry run, nothing written)'}`)
  await payload.destroy?.()
}

await main().catch((err) => { console.error(err); process.exit(1) })
