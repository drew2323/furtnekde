import type { Media, Page } from '@/payload-types'

/**
 * Homepage design "F · Letová": maps the CMS blocks of the `/` page onto themed sections.
 * Pure functions only (unit-tested); rendering lives in `home-letova.tsx`.
 * Anything that doesn't match a themed slot is rendered by the generic CMS renderer,
 * so editors can keep adding blocks without development.
 */
export type HomeBlock = NonNullable<Page['layout']>[number]
export type HomeSectionBlock = Extract<HomeBlock, { blockType: 'section' }>
type PostListBlock = Extract<HomeBlock, { blockType: 'postList' }>
type LeadFormBlock = Extract<HomeBlock, { blockType: 'leadForm' }>
type Card = NonNullable<HomeSectionBlock['cards']>[number]

export type HomeSection =
  | { kind: 'hero'; block: HomeSectionBlock; mission?: Card; seen?: { title: string; logos: Media[] } }
  | { kind: 'passes'; block: HomeSectionBlock }
  | { kind: 'passport'; block: HomeSectionBlock }
  | { kind: 'review'; block: HomeSectionBlock }
  | { kind: 'podcast'; block: HomeSectionBlock }
  | { kind: 'board'; intro?: HomeSectionBlock; list: PostListBlock }
  | { kind: 'newsletter'; block: LeadFormBlock }
  | { kind: 'generic'; block: HomeBlock }

export type TextNode = { type: 'paragraph' | 'heading'; text: string }

const isMedia = (value: unknown): value is Media => Boolean(value && typeof value === 'object' && 'url' in value && (value as Media).url)

type LexNode = { type?: string; text?: string; value?: unknown; children?: LexNode[] }
const rootChildren = (value: unknown): LexNode[] =>
  (value && typeof value === 'object' && 'root' in value ? ((value as { root: LexNode }).root.children ?? []) : [])

const textOf = (node: LexNode): string => (node.type === 'text' ? node.text ?? '' : (node.children ?? []).map(textOf).join(''))

/** Flattens Lexical rich text into non-empty paragraph/heading texts (lists become paragraphs). */
export function lexicalNodes(value: unknown): TextNode[] {
  const out: TextNode[] = []
  const walk = (node: LexNode) => {
    if (node.type === 'list') return (node.children ?? []).forEach(walk)
    const text = textOf(node).replace(/\s+/g, ' ').trim()
    if (text) out.push({ type: node.type === 'heading' ? 'heading' : 'paragraph', text })
  }
  rootChildren(value).forEach(walk)
  return out
}

/** Media embedded as Lexical upload nodes (used for the "seen in" logos). */
export function lexicalUploads(value: unknown): Media[] {
  const out: Media[] = []
  const walk = (node: LexNode) => {
    if (node.type === 'upload' && isMedia(node.value)) out.push(node.value)
    ;(node.children ?? []).forEach(walk)
  }
  rootChildren(value).forEach(walk)
  return out
}

/** "jsme furt někde. a vy můžete taky." → ["jsme furt někde.", "a vy můžete taky."] */
export function splitHeroHeading(heading: string): [string, string] {
  const match = heading.match(/^(.+?[.!?])\s+(.+)$/)
  return match ? [match[1], match[2]] : [heading, '']
}

/** "MICHAELA H." → "Michaela H." (handwritten font reads badly in caps). */
export const softCaps = (value: string) =>
  value === value.toUpperCase() ? value.toLowerCase().replace(/(^|[\s.-])(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase()) : value

function splitHeroCards(block: HomeSectionBlock) {
  let mission: Card | undefined
  let seen: { title: string; logos: Media[] } | undefined
  for (const card of block.cards ?? []) {
    const logos = [card.image, ...lexicalUploads(card.body)].filter(isMedia)
    if (logos.length && !seen) seen = { title: card.title || '', logos }
    else if (!mission) mission = card
  }
  return { mission, seen }
}

export function planHomeSections(layout: Page['layout']): HomeSection[] {
  const blocks = layout ?? []
  const plan: HomeSection[] = []
  const used = new Set<string>()
  const take = (kind: string) => (used.has(kind) ? false : (used.add(kind), true))
  const consumed = new Set<number>()

  blocks.forEach((block, index) => {
    const next = blocks[index + 1]
    if (consumed.has(index)) return
    if (block.blockType === 'postList') return plan.push({ kind: 'board', list: block })
    if (block.blockType === 'leadForm' && take('newsletter')) return plan.push({ kind: 'newsletter', block })
    if (block.blockType !== 'section') return plan.push({ kind: 'generic', block })

    const hasImage = isMedia(block.image)
    const hasCards = Boolean(block.cards?.length)
    const hasButtons = Boolean(block.buttons?.length)

    if (block.style === 'hero' && take('hero')) return plan.push({ kind: 'hero', block, ...splitHeroCards(block) })
    if (hasCards && block.cards!.some((card) => card.link?.href) && take('passes')) return plan.push({ kind: 'passes', block })
    if (hasButtons && next?.blockType === 'postList' && take('board')) {
      consumed.add(index + 1)
      return plan.push({ kind: 'board', intro: block, list: next })
    }
    if (hasImage && hasButtons && !hasCards && take('podcast')) return plan.push({ kind: 'podcast', block })
    if (hasImage && !hasButtons && !hasCards && take('passport')) return plan.push({ kind: 'passport', block })
    if (!hasImage && !hasButtons && !hasCards && (block.style === 'testimonials' || /[“„"]/.test(lexicalNodes(block.body)[0]?.text ?? '')) && take('review'))
      return plan.push({ kind: 'review', block })
    plan.push({ kind: 'generic', block })
  })
  return plan
}
