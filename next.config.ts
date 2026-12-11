import { withPayload } from '@payloadcms/next/withPayload'
import type { NextConfig } from 'next'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(__filename)

const nextConfig: NextConfig = {
  // Former WordPress URLs (issue #11). Posts used to live at the root, now under /blog/.
  async redirects() {
    const posts = [
      'jak-koupit-letenku-s-miminkem-a-nezblaznit-se-z-toho',
      '10-nejcastejsich-chyb-pri-letani-s-miminkem',
      'kompletni-pruvodce-nejlepsi-misto-v-letadle-pro-deti-vyhody-nevyhody-a-nase-zkusenosti',
      'cestovni-pojisteni-s-detmi-jak-vybrat-to-spravne',
      'cestovani-s-detmi-jak-na-to-aby-si-to-uzili-vsichni',
    ]
    return [
      { source: '/kurz-letadlem-s-detmi', destination: '/letadlem-s-miminky-a-malymi-detmi', permanent: true },
      ...posts.map((slug) => ({ source: `/${slug}`, destination: `/blog/${slug}`, permanent: true })),
      // WordPress category archives have no counterpart; send them to the blog listing.
      { source: '/kategorie/:path*', destination: '/blog', permanent: true },
    ]
  },
  images: {
    localPatterns: [
      {
        pathname: '/api/media/file/**',
      },
      {
        pathname: '/images/**',
      },
    ],
  },
  webpack: (webpackConfig) => {
    webpackConfig.resolve.extensionAlias = {
      '.cjs': ['.cts', '.cjs'],
      '.js': ['.ts', '.tsx', '.js', '.jsx'],
      '.mjs': ['.mts', '.mjs'],
    }

    return webpackConfig
  },
  turbopack: {
    root: path.resolve(dirname),
  },
}

export default withPayload(nextConfig, { devBundleServerPackages: false })
