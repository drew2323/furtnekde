import React from 'react'
import './styles.css'

import { gaMeasurementId, robotsMeta } from '@/lib/site'
import { CookieConsent } from './_components/cookie-consent'

export async function generateMetadata() {
  return {
    title: { default: 'Furt někde', template: '%s · Furt někde' },
    description: 'Praktická pomoc pro rodiče, kteří chtějí cestovat s malými dětmi.',
    // Indexing stays off until the production launch sets SITE_INDEXING=true.
    robots: robotsMeta(),
  }
}

export default async function RootLayout(props: { children: React.ReactNode }) {
  const { children } = props

  return (
    <html lang="cs">
      <body>{children}<CookieConsent gaId={gaMeasurementId()} /></body>
    </html>
  )
}
