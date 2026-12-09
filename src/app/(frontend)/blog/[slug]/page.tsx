import type { Metadata } from 'next'
import { RichText } from '@payloadcms/richtext-lexical/react'
import { notFound } from 'next/navigation'

import { CmsImage } from '../../_components/cms-blocks'
import { PageShell } from '../../_components/site'
import { Button } from '../../_components/ui'
import { getPostBySlug } from '../../page-data'

const dateFormat = new Intl.DateTimeFormat('cs-CZ', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Prague' })

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const post = await getPostBySlug(slug)
  if (!post) return {}
  return { description: post.excerpt || undefined, title: post.title }
}

export default async function PostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const post = await getPostBySlug(slug)
  if (!post) notFound()
  const published = new Date(post.publishedAt)
  return (
    <PageShell>
      <header className="article-hero">
        <div className="article-hero-inner">
          {post.category && <p className="eyebrow">{post.category}</p>}
          <h1>{post.title}</h1>
          {post.excerpt && <p className="lead">{post.excerpt}</p>}
          <p className="article-meta"><time dateTime={post.publishedAt.slice(0, 10)}>{dateFormat.format(published)}</time></p>
        </div>
      </header>
      <article className="post-body">
        <CmsImage className="post-cover" priority value={post.image} />
        <div className="prose article-body"><RichText data={post.content} /></div>
        <p><Button href="/blog" variant="text">Zpět na blog</Button></p>
      </article>
    </PageShell>
  )
}
