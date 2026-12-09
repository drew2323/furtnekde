import { connection } from 'next/server'
import { getPayload } from 'payload'

import config from '@/payload.config'

const client = async () => {
  await connection()
  return getPayload({ config })
}

export async function getPageBySlug(slug: string) {
  const payload = await client()
  const result = await payload.find({
    collection: 'pages',
    depth: 1,
    limit: 1,
    where: { and: [{ slug: { equals: slug } }, { _status: { equals: 'published' } }] },
  })
  return result.docs[0]
}

export async function getPosts(limit = 50) {
  const payload = await client()
  const result = await payload.find({
    collection: 'posts',
    depth: 1,
    limit,
    sort: '-publishedAt',
    where: { _status: { equals: 'published' } },
  })
  return result.docs
}

export async function getPostBySlug(slug: string) {
  const payload = await client()
  const result = await payload.find({
    collection: 'posts',
    depth: 1,
    limit: 1,
    where: { and: [{ slug: { equals: slug } }, { _status: { equals: 'published' } }] },
  })
  return result.docs[0]
}

export async function getSiteGlobals() {
  const payload = await client()
  const [navigation, footer] = await Promise.all([
    payload.findGlobal({ slug: 'navigation', depth: 0 }),
    payload.findGlobal({ slug: 'footer', depth: 0 }),
  ])
  return { footer, navigation }
}
