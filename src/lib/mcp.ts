import { lookup } from 'node:dns/promises'
import { BlockList, isIP } from 'node:net'
import path from 'node:path'
import { convertMarkdownToLexical, editorConfigFactory } from '@payloadcms/richtext-lexical'
import type { MCPPluginConfig } from '@payloadcms/plugin-mcp'
import type { CollectionBeforeOperationHook, PayloadRequest } from 'payload'
import sharp from 'sharp'
import { z } from 'zod'

type Tool = NonNullable<NonNullable<MCPPluginConfig['mcp']>['tools']>[number]

const MAX_IMAGE = 15 * 1024 * 1024
const text = (value: unknown) => ({ content: [{ type: 'text' as const, text: typeof value === 'string' ? value : JSON.stringify(value) }] })

// Non-public ranges a source_url must not reach (SSRF guard).
const blocked = new BlockList()
for (const [net, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.168.0.0', 16], ['224.0.0.0', 3]] as const) blocked.addSubnet(net, bits, 'ipv4')
for (const [net, bits] of [['::', 127], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]] as const) blocked.addSubnet(net, bits, 'ipv6')
export function isPublicAddress(address: string) {
  const ip = address.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i)?.[1] ?? address // IPv4-mapped IPv6
  return isIP(ip) !== 0 && !blocked.check(ip, isIP(ip) === 6 ? 'ipv6' : 'ipv4')
}

async function download(src: string): Promise<Buffer> {
  let url = new URL(src)
  for (let hop = 0; hop < 4; hop++) {
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error('Použij veřejnou HTTP(S) URL obrázku, ne sandbox: ani lokální cestu.')
    const addresses = await lookup(url.hostname.replace(/^\[|\]$/g, ''), { all: true })
    if (!addresses.length || !addresses.every((a) => isPublicAddress(a.address))) throw new Error('Interní adresy nejsou povolené.')
    // shortcut: DNS is checked before fetch, not pinned (rebinding window), fine for an authenticated editor tool.
    const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(60_000) })
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      url = new URL(res.headers.get('location')!, url)
      continue
    }
    if (!res.ok || !res.body) throw new Error(`Stažení obrázku selhalo (HTTP ${res.status}). Získej čerstvý odkaz nebo pošli data_base64.`)
    const chunks: Uint8Array[] = []
    let size = 0
    const reader = res.body.getReader()
    for (let r = await reader.read(); !r.done; r = await reader.read()) {
      const chunk = r.value
      size += chunk.length
      if (size > MAX_IMAGE) {
        await reader.cancel()
        throw new Error('Obrázek je větší než 15 MB.')
      }
      chunks.push(chunk)
    }
    return Buffer.concat(chunks)
  }
  throw new Error('Příliš mnoho přesměrování.')
}

export async function imageBytes(args: { data_base64?: string; source_url?: string; file?: { download_url: string } }) {
  const sources = [args.file, args.source_url, args.data_base64].filter((v) => v !== undefined)
  if (sources.length !== 1) throw new Error('Předej právě jeden zdroj: file, source_url nebo data_base64.')
  if (args.data_base64 !== undefined) {
    const raw = args.data_base64.replace(/^data:image\/[\w.+-]+;base64,/i, '').replace(/\s/g, '')
    if (raw.length > (MAX_IMAGE * 4) / 3) throw new Error('Obrázek je větší než 15 MB.')
    return Buffer.from(raw, 'base64')
  }
  return download(args.file?.download_url ?? args.source_url!)
}

/** Returns the real image format; rejects anything sharp cannot fully decode (HTML, SVG, truncated files). */
export async function imageFormat(bytes: Buffer) {
  try {
    const image = sharp(bytes, { limitInputPixels: 40_000_000, failOn: 'warning' })
    const { format } = await image.metadata()
    if (format && ['png', 'jpeg', 'webp', 'gif', 'avif', 'heif'].includes(format)) {
      await image.stats()
      return format === 'heif' ? 'avif' : format
    }
  } catch {
    // fall through
  }
  throw new Error('Nečitelný obrázek. Použij celý PNG, JPEG, WebP, GIF nebo AVIF do 40 Mpx.')
}

/** Agent-created pages/posts publish right away (owner decision, issue #13) unless the agent asks for draft. */
export const publishMcpCreates: CollectionBeforeOperationHook = ({ args, operation, req }) => {
  // Runs before field defaults, which would set _status to 'draft'.
  const a = args as { draft?: boolean; data?: Record<string, unknown> }
  if (operation === 'create' && (req.payloadAPI as string) === 'MCP' && !a.draft && a.data && a.data._status === undefined) {
    a.data = { ...a.data, _status: 'published' }
  }
  return args
}

const uploadMedia: Tool = {
  name: 'uploadMedia',
  description:
    'Nahraje obrázek do knihovny médií a vrátí jeho id (to pak dej do pole image/gallery bloku nebo článku). Právě jeden zdroj: file (příloha nebo vygenerovaný obrázek v ChatGPT), source_url (veřejná URL) nebo data_base64.',
  _meta: { 'openai/fileParams': ['file'] },
  parameters: {
    alt: z.string().min(1).max(300).describe('Popis obrázku česky (alt text)'),
    file: z.object({ download_url: z.string(), file_id: z.string(), mime_type: z.string().optional(), file_name: z.string().optional() }).optional(),
    source_url: z.string().optional().describe('Přímá veřejná HTTPS URL obrázku'),
    data_base64: z.string().optional().describe('Celý obrázek v Base64 (do 15 MB)'),
    filename: z.string().optional().describe('Název souboru bez přípony, např. pláž-krk'),
  },
  handler: async (args, req: PayloadRequest) => {
    try {
      const a = args as { alt: string; filename?: string; file?: { download_url: string; file_name?: string }; source_url?: string; data_base64?: string }
      const bytes = await imageBytes(a)
      const format = await imageFormat(bytes)
      const base = path.parse(a.filename || a.file?.file_name || (a.source_url && new URL(a.source_url).pathname) || 'obrazek').name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '-').slice(0, 80) || 'obrazek'
      const doc = await req.payload.create({
        collection: 'media',
        data: { alt: a.alt },
        file: { data: bytes, mimetype: `image/${format}`, name: `${base}.${format === 'jpeg' ? 'jpg' : format}`, size: bytes.length },
        req,
        overrideAccess: false,
      })
      return text({ id: doc.id, url: doc.url, alt: doc.alt, width: doc.width, height: doc.height })
    } catch (e) {
      return text(`Chyba: ${e instanceof Error ? e.message : 'nahrání selhalo'}`)
    }
  },
}

const markdownToRichText: Tool = {
  name: 'markdownToRichText',
  description:
    'Převede Markdown (odstavce, nadpisy ##, **tučně**, *kurzíva*, odkazy, seznamy, citace) na rich text JSON pro pole typu richText (content, body). Výsledek vlož beze změny do pole.',
  parameters: { markdown: z.string().min(1) },
  handler: async (args, req: PayloadRequest) => {
    const editorConfig = await editorConfigFactory.default({ config: req.payload.config })
    return text(convertMarkdownToLexical({ editorConfig, markdown: String(args.markdown) }))
  },
}

const instructions = `CMS webu Furt někde (cestovatelský web, čeština). Nové stránky a články se publikují hned; koncept jen když ho uživatel chce (_status: "draft"). Mazání není dostupné; historie verzí je v adminu.
- Stránky (pages): slug je cesta bez úvodního lomítka, malá písmena a pomlčky (např. "jaro-v-alpach", "kurzy/novy-kurz"); homepage má slug "/". Obsah stránky je pole layout = seznam bloků s blockType: section (hero/default/tinted/testimonials/logos; eyebrow, heading, body, image, gallery, buttons, cards), text, cta, faq, leadForm, fapiForm, postList.
- Update přepíše celé pole, které pošleš: u layout vždy nejdřív stránku načti (find) a pošli celý upravený seznam bloků.
- Rich text pole (content, body) piš přes nástroj markdownToRichText a výsledek vlož do pole.
- Obrázky: uploadMedia vrátí id; to dej do image / gallery / posts.image. Alt text vždy česky.
- Odkazy (href): interní cesta "/…", kotva "#…" nebo plná https:// adresa.
- Landing page s e-mailovým formulářem: 1) najdi nebo vytvoř kampaň (campaigns: name, ecomailListId = číslo seznamu v Ecomailu, successMessage nebo thankYouHref), 2) vytvoř stránku s blokem {blockType:"leadForm", heading, campaign: <id kampaně>, buttonLabel}. Automatizace (e-book apod.) se nastavují v Ecomailu na daném seznamu.
- Navigace (global navigation) a patička (global footer) se mění přes update global; pošli celé pole items/links bez klíčů "id" (find je vrací, update global je odmítne).
- Po změně stránky vrať uživateli odkaz na https://furtnekde.cz/<slug>.`

export const mcpOptions: MCPPluginConfig = {
  collections: {
    pages: { enabled: { find: true, create: true, update: true }, description: 'Stránky webu včetně landing pages a homepage (slug "/"); obsah v poli layout (bloky).' },
    posts: { enabled: { find: true, create: true, update: true }, description: 'Články blogu (/blog/<slug>).' },
    media: { enabled: { find: true, update: true }, description: 'Knihovna obrázků. Nové nahrávej nástrojem uploadMedia; update jen pro alt text.' },
    campaigns: { enabled: { find: true, create: true, update: true }, description: 'Přihlašovací kampaně = formulář napojený na seznam v Ecomailu.' },
  },
  globals: {
    navigation: { enabled: true, description: 'Hlavní menu a tlačítko v hlavičce.' },
    footer: { enabled: true, description: 'Patička: podtitul, odkazy, sociální sítě, e-mail.' },
  },
  mcp: {
    tools: [uploadMedia, markdownToRichText],
    serverOptions: { serverInfo: { name: 'furtnekde-cms', version: '1.0.0' }, instructions },
  },
}
