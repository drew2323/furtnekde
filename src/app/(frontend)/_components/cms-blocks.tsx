import { RichText } from '@payloadcms/richtext-lexical/react'
import Image from 'next/image'
import Link from 'next/link'

import type { Media, Page, Post } from '@/payload-types'
import { FapiForm } from './fapi-form'
import { LeadForm } from './lead-form'
import { Button, Heading, Section } from './ui'

type Block = NonNullable<Page['layout']>[number]
type SectionData = Extract<Block, { blockType: 'section' }>

const campaignId = (value: unknown): number | undefined => {
  const c = value && typeof value === 'object' ? (value as { id?: number; active?: boolean | null }) : null
  if (c) return c.active === false ? undefined : c.id
  return typeof value === 'number' ? value : undefined
}

export const mediaOf = (value: unknown): Media | null =>
  value && typeof value === 'object' && 'url' in value ? (value as Media) : null

export function CmsImage({ value, priority, className }: { value: unknown; priority?: boolean; className?: string }) {
  const media = mediaOf(value)
  if (!media?.url) return null
  return (
    <Image
      alt={media.alt || ''}
      className={className}
      height={media.height || 800}
      priority={priority}
      sizes="(max-width: 900px) 100vw, 50vw"
      src={media.url}
      width={media.width || 1200}
    />
  )
}

export const hasRich = (value: unknown) =>
  Boolean(value && typeof value === 'object' && 'root' in value && (value as { root: { children?: unknown[] } }).root.children?.length)

function SectionBlock({ block, first }: { block: SectionData; first: boolean }) {
  const gallery = (block.gallery || []).map(mediaOf).filter(Boolean) as Media[]
  const image = mediaOf(block.image)
  return (
    <Section className={`cms-section cms-section--${block.style}${image ? ' cms-section--media' : ''}`} id={block.anchor || undefined}>
      <div className="cms-section__grid">
        <div className="cms-section__copy">
          {block.eyebrow && <p className="eyebrow">{block.eyebrow}</p>}
          {block.heading && <Heading as={first ? 'h1' : 'h2'}>{block.heading}</Heading>}
          {hasRich(block.body) && <div className="prose"><RichText data={block.body!} /></div>}
          {!!block.buttons?.length && (
            <div className="hero-actions">
              {block.buttons.map((button) => <Button href={button.href} key={button.id} variant={button.variant || 'primary'}>{button.label}</Button>)}
            </div>
          )}
        </div>
        {image && <figure className="cms-section__media"><CmsImage priority={first} value={image} /></figure>}
      </div>
      {!!block.cards?.length && (
        <div className="cms-cards">
          {block.cards.map((card) => (
            <article className="card cms-card" key={card.id}>
              <CmsImage className="cms-card__image" value={card.image} />
              {card.eyebrow && <p className="card-kicker">{card.eyebrow}</p>}
              {card.title && <h3>{card.title}</h3>}
              {hasRich(card.body) && <div className="prose"><RichText data={card.body!} /></div>}
              {card.link?.href && card.link.label && <Button href={card.link.href} variant="text">{card.link.label}</Button>}
            </article>
          ))}
        </div>
      )}
      {!!gallery.length && <div className="cms-gallery">{gallery.map((media) => <CmsImage key={media.id} value={media} />)}</div>}
    </Section>
  )
}

export function PostCards({ posts }: { posts: Post[] }) {
  if (!posts.length) return <p>Zatím tu nejsou žádné články.</p>
  return (
    <div className="articles-grid">
      {posts.map((post) => (
        <article className="card article-card" key={post.id}>
          <CmsImage value={post.image} />
          <div>
            {post.category && <p className="card-kicker">{post.category}</p>}
            <h3><Link href={`/blog/${post.slug}`}>{post.title}</Link></h3>
            {post.excerpt && <p>{post.excerpt}</p>}
          </div>
        </article>
      ))}
    </div>
  )
}

export function CmsBlocks({ blocks, posts = [] }: { blocks?: Page['layout']; posts?: Post[] }) {
  if (!blocks?.length) return null
  const firstSection = blocks.findIndex((block) => block.blockType === 'section')
  return (
    <>
      {blocks.map((block, index) => {
        switch (block.blockType) {
          case 'section':
            return <SectionBlock block={block} first={index === firstSection} key={block.id} />
          case 'fapiForm':
            return <Section className="cms-form" id={block.anchor || undefined} key={block.id}>{block.heading && <Heading>{block.heading}</Heading>}<FapiForm formId={block.formId} /></Section>
          case 'leadForm':
            return <Section className="cms-form" id={block.anchor || undefined} key={block.id}>{block.heading && <Heading>{block.heading}</Heading>}<LeadForm askName={block.askName ?? true} buttonLabel={block.buttonLabel} campaign={campaignId(block.campaign)} thankYouHref={block.thankYouHref || undefined} withMessage={block.withMessage ?? false} /></Section>
          case 'postList':
            return <Section className="articles" key={block.id}>{block.heading && <Heading>{block.heading}</Heading>}<PostCards posts={posts.slice(0, block.limit || 12)} /></Section>
          case 'text':
            return <Section className="cms-text" key={block.id}><Heading>{block.heading}</Heading><div className="prose"><RichText data={block.content} /></div></Section>
          case 'cta':
            return <Section className="callout" key={block.id}><div className="callout-inner"><Heading>{block.heading}</Heading><p>{block.text}</p><Button href={block.href}>{block.label}</Button></div></Section>
          case 'faq':
            return <Section className="faq" key={block.id}><Heading>{block.heading || 'Časté dotazy'}</Heading><div className="faq-list">{block.items.map((item) => <details key={item.id}><summary>{item.question}</summary><p>{item.answer}</p></details>)}</div></Section>
          default:
            return null
        }
      })}
    </>
  )
}
