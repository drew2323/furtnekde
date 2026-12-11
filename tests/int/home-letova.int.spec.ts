import { describe, expect, it } from 'vitest'

import { lexicalNodes, planHomeSections, splitHeroHeading } from '@/lib/home-letova'

const p = (text: string) => ({ type: 'paragraph', children: [{ type: 'text', text }] })
const h3 = (text: string) => ({ type: 'heading', tag: 'h3', children: [{ type: 'text', text }] })
const rich = (...children: unknown[]) => ({ root: { type: 'root', children } })
const img = (url: string) => ({ id: 1, url, alt: '', width: 10, height: 10 })

// Mirrors the shape of the imported WordPress homepage in the CMS.
const layout = [
  { id: 'a', blockType: 'section', style: 'hero', heading: 'jsme furt někde. a vy můžete taky.', body: rich(p('x')), image: img('/hero.webp'), cards: [
    { id: 'c1', title: 'nenechte se připravit o zážitky', body: rich(p('mise')) },
    { id: 'c2', title: 'MOHLI JSTE NÁS VIDĚT:', image: img('/1.png'), body: rich({ type: 'upload', value: img('/2.png') }) },
  ] },
  { id: 'b', blockType: 'section', style: 'default', eyebrow: 'O nás', heading: 'jsme tereza', body: rich(p('Rodina'), h3('Jenže')), image: img('/about.avif') },
  { id: 'c', blockType: 'section', style: 'default', heading: 'co vás čeká?', cards: [{ id: 'k', title: 'Let', link: { label: 'chci', href: '/kurz' } }] },
  { id: 'd', blockType: 'section', style: 'default', heading: 'Co říkají rodiče', body: rich(p('“Super.”'), p('— MICHAELA H.')) },
  { id: 'e', blockType: 'section', style: 'default', heading: 'PODCAST', body: rich(h3('Jak'), p('Ep1')), image: img('/pod.png'), buttons: [{ id: 'x', label: 'go', href: '/odber' }] },
  { id: 'f', blockType: 'section', style: 'default', heading: 'blog', body: rich(p('Píšeme')), image: img('/blog.png'), buttons: [{ id: 'y', label: 'vše', href: '/blog' }] },
  { id: 'g', blockType: 'postList', limit: 12 },
  { id: 'h', blockType: 'faq', heading: 'FAQ', items: [] },
  { id: 'i', blockType: 'leadForm', heading: 'Každé úterý 1 cestovací tip', buttonLabel: 'Odebírat' },
]

describe('homepage F · Letová plan', () => {
  it('maps every imported homepage block to its themed section, keeping order', () => {
    const plan = planHomeSections(layout as never)
    expect(plan.map((s) => s.kind)).toEqual(['hero', 'passport', 'passes', 'review', 'podcast', 'board', 'generic', 'newsletter'])
  })

  it('splits hero card into mission and "seen in" logos', () => {
    const hero = planHomeSections(layout as never)[0]
    if (hero.kind !== 'hero') throw new Error('expected hero')
    expect(hero.mission?.title).toBe('nenechte se připravit o zážitky')
    expect(hero.seen?.logos.map((l) => l.url)).toEqual(['/1.png', '/2.png'])
  })

  it('merges the blog section with the following post list into one departure board', () => {
    const board = planHomeSections(layout as never).find((s) => s.kind === 'board')
    if (board?.kind !== 'board') throw new Error('expected board')
    expect(board.intro?.heading).toBe('blog')
    expect(board.list.limit).toBe(12)
  })

  it('falls back to generic rendering for unknown blocks so editors can add anything', () => {
    const plan = planHomeSections([{ id: 'z', blockType: 'cta', heading: 'h', text: 't', label: 'l', href: '/x' }] as never)
    expect(plan).toEqual([{ kind: 'generic', block: expect.objectContaining({ id: 'z' }) }])
  })

  it('splits the hero heading after the first sentence', () => {
    expect(splitHeroHeading('jsme furt někde. a vy můžete taky.')).toEqual(['jsme furt někde.', 'a vy můžete taky.'])
    expect(splitHeroHeading('Jedna věta')).toEqual(['Jedna věta', ''])
  })

  it('flattens lexical rich text into typed text nodes', () => {
    expect(lexicalNodes(rich(p('a'), h3('b')))).toEqual([{ type: 'paragraph', text: 'a' }, { type: 'heading', text: 'b' }])
  })
})
