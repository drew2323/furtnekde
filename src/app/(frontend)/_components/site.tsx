import Link from 'next/link'
import type { ReactNode } from 'react'
import { ArrowRight, Menu } from 'lucide-react'

import { safeLinkHref } from '@/lib/safe-link'
import { getSiteGlobals } from '../page-data'
import { CookieSettingsButton } from './cookie-consent'
import { Container } from './ui'

type Globals = Awaited<ReturnType<typeof getSiteGlobals>>

const NavLink = ({ href, label }: { href: string; label: string }) => <Link href={safeLinkHref(href)}>{label}</Link>

export function SiteHeader({ navigation }: { navigation: Globals['navigation'] }) {
  const items = navigation.items || []
  return <header className="site-header"><Container className="header-inner">
    <Link className="brand" href="/" aria-label="Furt někde – domů"><span>furt někde</span><small>malá dobrodružství,<br />velký svět</small></Link>
    <nav aria-label="Hlavní navigace">
      {items.map((item) => item.children?.length
        ? <details className="nav-group" key={item.id}><summary>{item.label}</summary><div className="nav-dropdown">{item.children.map((child) => <NavLink key={child.id} {...child} />)}</div></details>
        : <NavLink key={item.id} {...item} />)}
    </nav>
    {navigation.cta?.href && navigation.cta.label && <Link className="header-cta" href={safeLinkHref(navigation.cta.href)}>{navigation.cta.label} <ArrowRight size={15} aria-hidden="true" /></Link>}
    <details className="mobile-menu"><summary aria-label="Otevřít navigaci"><Menu /></summary><nav aria-label="Mobilní navigace">
      {items.flatMap((item) => item.children?.length ? item.children : [item]).map((item) => <NavLink key={item.id} {...item} />)}
    </nav></details>
  </Container></header>
}

export function SiteFooter({ footer }: { footer: Globals['footer'] }) {
  return <footer className="site-footer"><Container>
    <div className="footer-main">
      <div><Link className="brand" href="/"><span>furt někde</span></Link>{footer.tagline && <p>{footer.tagline}</p>}</div>
      <nav aria-label="Navigace v patičce">{(footer.links || []).map((link) => <NavLink key={link.id} {...link} />)}</nav>
      <nav aria-label="Sociální sítě" className="socials">{(footer.socials || []).map((link) => <a href={safeLinkHref(link.href)} key={link.id} rel="noopener" target="_blank">{link.label}</a>)}</nav>
    </div>
    <div className="footer-bottom"><span>{footer.legal || '© Furt někde'}</span>{footer.email && <a href={`mailto:${footer.email}`}>{footer.email}</a>}<CookieSettingsButton /></div>
  </Container></footer>
}

export async function PageShell({ children }: { children: ReactNode }) {
  const { footer, navigation } = await getSiteGlobals()
  return <><a className="skip-link" href="#obsah">Přeskočit na obsah</a><SiteHeader navigation={navigation} /><main id="obsah">{children}</main><SiteFooter footer={footer} /></>
}
