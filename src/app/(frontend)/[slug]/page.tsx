import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { CmsBlocks } from '../_components/cms-blocks'
import { PageShell } from '../_components/site'
import { Heading, Section } from '../_components/ui'
import { getPageBySlug, getPosts } from '../page-data'

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const page = await getPageBySlug(slug)
  if (!page) return {}
  return {
    description: page.meta?.description || page.summary || undefined,
    title: page.meta?.title || page.title,
  }
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const page = await getPageBySlug(slug)
  if (!page) notFound()
  const needsPosts = page.layout?.some((block) => block.blockType === 'postList')
  const posts = needsPosts ? await getPosts() : []
  const firstSection = page.layout?.find((block) => block.blockType === 'section')
  const hasOwnH1 = Boolean(firstSection && 'heading' in firstSection && firstSection.heading)
  return <PageShell>
    {!hasOwnH1 && <Section className="cms-section cms-section--hero"><Heading as="h1">{page.title}</Heading></Section>}
    <CmsBlocks blocks={page.layout} posts={posts} />
  </PageShell>
}
