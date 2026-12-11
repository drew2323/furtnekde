import Link from 'next/link'
import { Caveat, Fraunces, Inter, JetBrains_Mono } from 'next/font/google'
import type { ReactNode } from 'react'

import { safeLinkHref as href } from '@/lib/safe-link'
import type { getSiteGlobals } from '../page-data'
import { CookieSettingsButton } from './cookie-consent'
import './home-letova.css'
import './letova-pages.css'

type Globals = Awaited<ReturnType<typeof getSiteGlobals>>

const serif = Fraunces({ subsets: ['latin', 'latin-ext'], axes: ['opsz'], style: ['normal', 'italic'], variable: '--fnh-serif' })
const script = Caveat({ subsets: ['latin', 'latin-ext'], weight: '600', variable: '--fnh-script' })
const sans = Inter({ subsets: ['latin', 'latin-ext'], variable: '--fnh-sans' })
const mono = JetBrains_Mono({ subsets: ['latin', 'latin-ext'], variable: '--fnh-mono' })

function Header({ navigation }: { navigation: Globals['navigation'] }) {
  const items = navigation.items || []
  return <>
    <div aria-hidden="true" className="flightbar"><div className="wrap"><span className="fn"><b>●</b> FN 2026 PRG → KAMKOLI</span><span>NÁSTUP: KDYKOLI</span><span>POSÁDKA: TEREZA, MAREK &amp; BEN</span><span>STAV: <b>VČAS</b></span></div></div>
    <header className="wrap"><div className="hbar">
      <Link aria-label="Furt někde – domů" className="logo" href="/"><b>furt někde</b></Link>
      <nav aria-label="Hlavní navigace" className="main">
        {items.map((item) => item.children?.length
          ? <div className="dd" key={item.id}><button type="button">{item.label} <span aria-hidden="true">▾</span></button><div className="dd-menu">{item.children.map((child) => <Link href={href(child.href)} key={child.id}>{child.label}</Link>)}</div></div>
          : <Link href={href(item.href)} key={item.id}>{item.label}</Link>)}
      </nav>
      {navigation.cta?.href && navigation.cta.label && <Link className="btn pink hcta" href={href(navigation.cta.href)}>{navigation.cta.label} →</Link>}
      <details className="burger"><summary aria-label="Otevřít navigaci">☰</summary><nav aria-label="Mobilní navigace">
        {items.flatMap((item) => item.children?.length ? item.children : [item]).map((item) => <Link href={href(item.href)} key={item.id}>{item.label}</Link>)}
        {navigation.cta?.href && navigation.cta.label && <Link className="btn pink" href={href(navigation.cta.href)}>{navigation.cta.label} →</Link>}
      </nav></details>
    </div></header>
  </>
}

function Footer({ footer }: { footer: Globals['footer'] }) {
  return <footer><div className="wrap">
    <div className="fgrid">
      <div><Link className="logo" href="/"><b>furt někde</b></Link>{footer.tagline && <p>{footer.tagline}</p>}</div>
      {Boolean(footer.links?.length) && <nav aria-label="Navigace v patičce"><h4>Odkazy</h4>{footer.links!.map((link) => <Link href={href(link.href)} key={link.id}>{link.label}</Link>)}</nav>}
      {Boolean(footer.socials?.length) && <nav aria-label="Sociální sítě"><h4>Sledujte nás</h4>{footer.socials!.map((link) => <a href={href(link.href)} key={link.id} rel="noopener" target="_blank">{link.label}</a>)}</nav>}
    </div>
    <div className="fbot"><span>{footer.legal || '© Furt někde'}</span>{footer.email && <a href={`mailto:${footer.email}`}>{footer.email}</a>}<CookieSettingsButton /><span className="script">Děkujeme, že letíte s Furt někde ✈</span></div>
  </div></footer>
}

/** Design "F · Letová" frame (header, footer, fonts) shared by the homepage and every subpage. */
export function LetovaShell({ children, globals, mainClassName, variant = 'home' }: { children: ReactNode; globals: Pick<Globals, 'footer' | 'navigation'>; mainClassName?: string; variant?: 'home' | 'page' }) {
  return <div className={`fnh${variant === 'page' ? ' fnp' : ''} ${serif.variable} ${script.variable} ${sans.variable} ${mono.variable}`}>
    <a className="skip-link" href="#obsah">Přeskočit na obsah</a>
    <Header navigation={globals.navigation} />
    <main className={mainClassName} id="obsah">{children}</main>
    <Footer footer={globals.footer} />
  </div>
}
