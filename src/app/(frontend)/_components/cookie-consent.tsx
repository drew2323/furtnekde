'use client'

import { useEffect, useState } from 'react'

const KEY = 'fn-consent-v1'
const OPEN_EVENT = 'fn:open-cookie-settings'
type Consent = { statistics: boolean; at: string }

declare global {
  interface Window { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void }
}

const read = (): Consent | null => {
  try {
    const raw = window.localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as Consent) : null
  } catch {
    return null
  }
}

function loadAnalytics(id: string) {
  if (document.getElementById('ga4')) return
  window.dataLayer = window.dataLayer || []
  window.gtag = function gtag() { window.dataLayer!.push(arguments) } // eslint-disable-line prefer-rest-params
  window.gtag('js', new Date())
  window.gtag('config', id, { anonymize_ip: true })
  const script = document.createElement('script')
  script.id = 'ga4'
  script.async = true
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`
  document.head.appendChild(script)
}

/** Cookie bar: Google Analytics loads only after the visitor allows statistics. */
export function CookieConsent({ gaId }: { gaId?: string }) {
  const [open, setOpen] = useState(false)
  const [statistics, setStatistics] = useState(false)

  useEffect(() => {
    const saved = read()
    if (saved?.statistics && gaId) loadAnalytics(gaId)
    // Consent lives in localStorage, so the bar can only be decided after hydration.
    const init = window.setTimeout(() => {
      setStatistics(saved?.statistics ?? false)
      if (!saved) setOpen(true)
    }, 0)
    const reopen = () => { setStatistics(read()?.statistics ?? false); setOpen(true) }
    window.addEventListener(OPEN_EVENT, reopen)
    return () => {
      window.clearTimeout(init)
      window.removeEventListener(OPEN_EVENT, reopen)
    }
  }, [gaId])

  const save = (allowStatistics: boolean) => {
    const previous = read()
    window.localStorage.setItem(KEY, JSON.stringify({ statistics: allowStatistics, at: new Date().toISOString() }))
    setStatistics(allowStatistics)
    setOpen(false)
    if (allowStatistics && gaId) loadAnalytics(gaId)
    // Withdrawing consent: reload so the already-running analytics script is gone.
    if (previous?.statistics && !allowStatistics) window.location.reload()
  }

  if (!open) return null
  return (
    <section aria-label="Nastavení cookies" className="cookie-bar" role="dialog">
      <div className="cookie-bar__text">
        <strong>Cookies</strong>
        <p>Nezbytné cookies potřebujeme, aby web fungoval. Se statistickými (Google Analytics) zjistíme, co vás na webu zajímá. Souhlas můžete kdykoli změnit v patičce.</p>
        <label className="cookie-bar__option"><input checked disabled type="checkbox" /> Nezbytné</label>
        <label className="cookie-bar__option"><input checked={statistics} onChange={(e) => setStatistics(e.target.checked)} type="checkbox" /> Statistiky</label>
      </div>
      <div className="cookie-bar__actions">
        <button className="button" onClick={() => save(false)} type="button">Jen nezbytné</button>
        <button className="button" onClick={() => save(statistics)} type="button">Uložit výběr</button>
        <button className="button button--primary" onClick={() => save(true)} type="button">Přijmout vše</button>
      </div>
    </section>
  )
}

export function CookieSettingsButton() {
  return <button className="link-button" onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))} type="button">Nastavení cookies</button>
}
