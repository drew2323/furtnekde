/** Public site URL (no trailing slash) used for sitemap/robots/canonical links. */
export const siteUrl = () => (process.env.SITE_URL || 'https://furtnekde.cz').replace(/\/+$/, '')

/** Search indexing is opt-in: only the production deployment sets SITE_INDEXING=true (at launch). */
export const indexingEnabled = () => process.env.SITE_INDEXING === 'true'

/** GA4 measurement id; unset on previews so test traffic never reaches production analytics. */
export const gaMeasurementId = () => {
  const id = process.env.GA_MEASUREMENT_ID || ''
  return /^G-[A-Z0-9]+$/.test(id) ? id : undefined
}

export const robotsMeta = () => (indexingEnabled() ? { index: true, follow: true } : { index: false, follow: false })
