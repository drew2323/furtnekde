import Image from 'next/image'
import Link from 'next/link'
import { Caveat, Fraunces, Inter, JetBrains_Mono } from 'next/font/google'
import type { ReactNode } from 'react'

import { safeLinkHref } from '@/lib/safe-link'
import { type HomeSection, type HomeSectionBlock, lexicalNodes, planHomeSections, softCaps, splitHeroHeading } from '@/lib/home-letova'
import type { Media, Page, Post } from '@/payload-types'
import type { getSiteGlobals } from '../page-data'
import { CmsBlocks, mediaOf } from './cms-blocks'
import { CookieSettingsButton } from './cookie-consent'
import { LeadForm } from './lead-form'
import './home-letova.css'

/*
 * Homepage design "F · Letová" (approved 2026-12). All texts, images and links come from the CMS
 * page `/` and the navigation/footer globals; aviation details (gates, seats, stamps…) are decoration.
 */
const serif = Fraunces({ subsets: ['latin', 'latin-ext'], axes: ['opsz'], style: ['normal', 'italic'], variable: '--fnh-serif' })
const script = Caveat({ subsets: ['latin', 'latin-ext'], weight: '600', variable: '--fnh-script' })
const sans = Inter({ subsets: ['latin', 'latin-ext'], variable: '--fnh-sans' })
const mono = JetBrains_Mono({ subsets: ['latin', 'latin-ext'], variable: '--fnh-mono' })

type Globals = Awaited<ReturnType<typeof getSiteGlobals>>
const href = (value?: string | null) => safeLinkHref(value || '#')
const campaignId = (value: unknown): number | undefined => {
  const c = value && typeof value === 'object' ? (value as { id?: number; active?: boolean | null }) : null
  if (c) return c.active === false ? undefined : c.id
  return typeof value === 'number' ? value : undefined
}

function Img({ value, className, sizes = '(max-width: 900px) 100vw, 40vw', priority }: { value: unknown; className?: string; sizes?: string; priority?: boolean }) {
  const media = mediaOf(value)
  if (!media?.url) return null
  return <Image alt={media.alt || ''} className={className} height={media.height || 800} priority={priority} sizes={sizes} src={media.url} width={media.width || 1200} />
}

const Paragraphs = ({ value }: { value: unknown }) => <>{lexicalNodes(value).map((node, i) => <p key={i}>{node.text}</p>)}</>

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

function Hero({ section, coursesAnchor }: { section: Extract<HomeSection, { kind: 'hero' }>; coursesAnchor: string }) {
  const { block, mission, seen } = section
  const [lead, rest] = splitHeroHeading(block.heading || '')
  const buttons = block.buttons?.length ? block.buttons : [{ id: 'k', label: 'Co vás čeká?', href: `#${coursesAnchor}`, variant: 'primary' as const }, { id: 'b', label: 'Číst blog', href: '/blog', variant: 'secondary' as const }]
  return <>
    <section className="hero" id={block.anchor || undefined}>
      <div className="pass"><div className="main">
        <div aria-hidden="true" className="ptop"><span>PALUBNÍ VSTUPENKA</span><b>FURT NĚKDE AIRLINES</b></div>
        {block.eyebrow && <span className="eyebrow">✈ {block.eyebrow}</span>}
        <h1>{lead}{rest && <em>{rest}</em>}</h1>
        <Paragraphs value={block.body} />
        <div className="btns">{buttons.map((b) => <Link className={b.variant === 'secondary' ? 'btn line' : 'btn pink'} href={href(b.href)} key={b.id}>{b.label}{b.variant === 'secondary' ? '' : ' →'}</Link>)}</div>
      </div>
      <div aria-hidden="true" className="pstub"><span>PASAŽÉR<b>Vy + děti</b></span><span>Z<b>DOMA</b></span><span>DO<b>KAMKOLI</b></span><span>SEDADLO<b>U OKNA</b></span><div className="bar" /></div></div>
      {mediaOf(block.image) && <div className="hwin"><div className="win"><div className="pane"><Img priority sizes="(max-width: 900px) 320px, 420px" value={block.image} /><i /></div></div><span aria-hidden="true" className="tag">SEDADLO <i>12A</i> · výhled ♡</span></div>}
    </section>
    {seen && <div className="seen"><span>{seen.title}</span>{seen.logos.map((logo: Media) => <Img key={logo.id} sizes="160px" value={logo} />)}</div>}
    {mission && <section className="capt"><div aria-hidden="true" className="ic">📢</div><div><span className="eyebrow">Hlášení z kokpitu</span><h2>{mission.title}</h2></div><div><Paragraphs value={mission.body} /></div></section>}
  </>
}

const GATES = ['A1', 'B2', 'C3', 'D4', 'E5', 'F6']
const SEATS = ['12A', '07F', '01A', '03C', '21D', '15B']

function Passes({ block, anchor }: { block: HomeSectionBlock; anchor: string }) {
  return <section id={anchor}>
    <div className="sec-h"><div>{block.eyebrow && <span className="eyebrow">{block.eyebrow} · vyberte si svůj let</span>}{block.heading && <h2>{block.heading}</h2>}</div></div>
    {lexicalNodes(block.body).length > 0 && <div className="sec-intro"><Paragraphs value={block.body} /></div>}
    <div className="passes">{(block.cards || []).map((card, i) => {
      const Tag = card.link?.href ? Link : 'div'
      return <Tag className="bp" href={href(card.link?.href)} key={card.id}>
        <Img sizes="(max-width: 900px) 100vw, 210px" value={card.image} />
        <div className="m"><span className="eyebrow">{card.eyebrow ? `${card.eyebrow} · ` : ''}GATE {GATES[i % GATES.length]}</span>{card.title && <h3>{card.title}</h3>}<p>{lexicalNodes(card.body).map((n) => n.text).join(' ')}</p></div>
        <div className="s"><div aria-hidden="true" className="row"><span className="fn">LET<b>FN{101 + i}</b></span><span>SEDADLO<b>{SEATS[i % SEATS.length]}</b></span></div><div aria-hidden="true" className="row"><span>PASAŽÉR<b>Vy + děti</b></span></div><div aria-hidden="true" className="bar" />{card.link?.label && <span className="go">{card.link.label} →</span>}</div>
      </Tag>
    })}</div>
  </section>
}

const STAMPS = [
  { t: 'NORIMBERK', s: 'left:0;top:6px;color:var(--pinkd);transform:rotate(-8deg)' },
  { t: 'POLSKO', c: true, s: 'left:118px;top:44px;color:#55663e;transform:rotate(6deg)' },
  { t: 'ITÁLIE', s: 'left:220px;top:0;color:var(--navy);transform:rotate(-4deg)' },
  { t: 'RAKOUSKO', s: 'left:30px;top:76px;color:var(--navy);transform:rotate(5deg)' },
  { t: 'USA ✈', c: true, s: 'left:232px;top:52px;color:var(--pinkd);transform:rotate(-10deg)' },
  { t: 'KANADA', s: 'left:330px;top:22px;color:#55663e;transform:rotate(8deg)' },
]
const css = (value: string) => Object.fromEntries(value.split(';').map((rule) => rule.split(':')).map(([k, ...v]) => [k.replace(/-(\w)/g, (_, c: string) => c.toUpperCase()), v.join(':')]))

function Passport({ block }: { block: HomeSectionBlock }) {
  const nodes = lexicalNodes(block.body)
  const names = (block.heading || '').replace(/^jsme\s+/i, '').split(/\s*,\s*|\s+a\s+/).filter(Boolean).map((n) => n.charAt(0).toUpperCase() + n.slice(1))
  return <section className="passport" id={block.anchor || undefined}>
    <div className="pg">
      <span className="eyebrow">Cestovní pas{block.eyebrow ? ` · ${block.eyebrow}` : ''}</span>
      <div className="ph"><Img sizes="150px" value={block.image} />{names.length > 0 && <dl aria-hidden="true"><dt>JMÉNA</dt><dd>{names.slice(0, -1).join(', ')}{names.length > 1 ? ' & ' : ''}{names[names.length - 1]}</dd><dt>DOMOVSKÉ LETIŠTĚ</dt><dd>PRG</dd><dt>BENŮV PRVNÍ VÝLET</dt><dd>ve 3 týdnech</dd></dl>}</div>
      <div aria-hidden="true" className="mrz">P&lt;CZEFURT&lt;NEKDE&lt;&lt;{names.map((n) => n.toUpperCase()).join('<')}&lt;&lt;&lt;&lt;</div>
    </div>
    <div className="pg">
      {block.heading && <h2>{block.heading}</h2>}
      {nodes.map((node, i) => node.type === 'heading' ? <h3 key={i}>{node.text}</h3> : <p key={i}>{node.text}</p>)}
      <div aria-hidden="true" className="stamps">{STAMPS.map((st) => <span className={st.c ? 'st c' : 'st'} key={st.t} style={css(st.s)}>{st.t}</span>)}</div>
    </div>
  </section>
}

function Review({ block }: { block: HomeSectionBlock }) {
  const nodes = lexicalNodes(block.body)
  const quotes = nodes.filter((n) => !/^[—–-]\s/.test(n.text))
  const cite = nodes.find((n) => /^[—–-]\s/.test(n.text))
  return <section className="review" id={block.anchor || undefined}>
    {block.heading && <h2 className="eyebrow">{block.heading}</h2>}
    <figure className="ltag">{quotes.map((q, i) => <blockquote key={i}>{q.text.replace(/^[“"]/, '„')}</blockquote>)}{cite && <figcaption>{softCaps(cite.text)}</figcaption>}</figure>
  </section>
}

function Podcast({ block }: { block: HomeSectionBlock }) {
  const nodes = lexicalNodes(block.body)
  return <section className="podwrap" id={block.anchor || undefined}><div className="pod">
    <Img sizes="230px" value={block.image} />
    <div>{block.eyebrow && <span className="eyebrow">{block.eyebrow}</span>}{block.heading && <h2>{block.heading}</h2>}{nodes.filter((n) => n.type === 'heading').map((n, i) => <h3 key={i}>{n.text}</h3>)}
      {(block.buttons || []).map((b) => <Link className="btn pink" href={href(b.href)} key={b.id}>{b.label} →</Link>)}</div>
    <ol>{nodes.filter((n) => n.type === 'paragraph').map((n, i) => <li key={i}>{n.text}</li>)}</ol>
  </div></section>
}

function Newsletter({ section, fallback }: { section?: Extract<HomeSection, { kind: 'newsletter' }>; fallback?: { label: string; href: string } }) {
  if (section) {
    const b = section.block
    return <section className="news" id={b.anchor || undefined}><h2><small className="eyebrow">✉ zdarma do e-mailu</small>{b.heading}</h2><LeadForm askName={false} buttonLabel={b.buttonLabel} campaign={campaignId(b.campaign)} thankYouHref={b.thankYouHref || undefined} withMessage={false} /></section>
  }
  if (!fallback) return null
  return <section className="news"><h2><small className="eyebrow">✉ zdarma do e-mailu</small>{fallback.label}</h2><Link className="btn navy" href={href(fallback.href)}>Chci odebírat →</Link></section>
}

const dateCs = (value?: string | null) => (value ? new Date(value).toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'Europe/Prague' }) : '')

function Board({ section, posts }: { section: Extract<HomeSection, { kind: 'board' }>; posts: Post[] }) {
  const { intro, list } = section
  const rows = posts.slice(0, list.limit || 12)
  const sub = [intro?.heading || list.heading, lexicalNodes(intro?.body).map((n) => n.text).join(' ')].filter(Boolean).join(' · ')
  return <section className="board" id={intro?.anchor || undefined}>
    <div className="bh"><h2>Odlety {sub && <small>/ {sub}</small>}</h2>{(intro?.buttons || []).map((b) => <Link className="btn pink" href={href(b.href)} key={b.id}>{b.label} →</Link>)}</div>
    <div aria-hidden="true" className="bcols"><span>DATUM</span><span>LET</span><span /><span>DESTINACE</span><span>STAV</span></div>
    {rows.length ? rows.map((post, i) => <Link className="brow" href={`/blog/${post.slug}`} key={post.id}>
      <span className="d">{dateCs(post.publishedAt)}</span><span aria-hidden="true" className="fl">FN{201 + i}</span>
      {mediaOf(post.image) ? <Img sizes="96px" value={post.image} /> : <span />}<b>{post.title}</b><span aria-hidden="true" className="stt">{i % 2 ? 'VČAS' : 'NÁSTUP'}</span>
    </Link>) : <p className="brow-empty">Zatím tu nejsou žádné články.</p>}
  </section>
}

function Generic({ block, posts }: { block: NonNullable<Page['layout']>[number]; posts: Post[] }) {
  return <div className="generic"><CmsBlocks blocks={[block]} posts={posts} /></div>
}

export function HomeLetova({ page, posts, globals }: { page: Page; posts: Post[]; globals: Globals }) {
  const plan = planHomeSections(page.layout)
  const passes = plan.find((s) => s.kind === 'passes')
  const coursesAnchor = (passes?.kind === 'passes' && passes.block.anchor) || 'co-vas-ceka'
  const hasNewsletter = plan.some((s) => s.kind === 'newsletter')
  // Without a sign-up block in the CMS, the strip links to the newsletter page from the footer links.
  const newsletterLink = (globals.footer.links || []).find((l) => /odber.*(utery|tip)/i.test(l.href) || /úterý/i.test(l.label))

  const render = (section: HomeSection, i: number): ReactNode => {
    switch (section.kind) {
      case 'hero': return <Hero coursesAnchor={coursesAnchor} key={i} section={section} />
      case 'passes': return <Passes anchor={coursesAnchor} block={section.block} key={i} />
      case 'passport': return <Passport block={section.block} key={i} />
      case 'review': return <Review block={section.block} key={i} />
      case 'podcast': return <div className="podnews" key={i}><Podcast block={section.block} />{!hasNewsletter && <Newsletter fallback={newsletterLink && { label: newsletterLink.label, href: newsletterLink.href }} />}</div>
      case 'newsletter': return <Newsletter key={i} section={section} />
      case 'board': return <Board key={i} posts={posts} section={section} />
      case 'generic': return <Generic block={section.block} key={i} posts={posts} />
    }
  }

  return <div className={`fnh ${serif.variable} ${script.variable} ${sans.variable} ${mono.variable}`}>
    <a className="skip-link" href="#obsah">Přeskočit na obsah</a>
    <Header navigation={globals.navigation} />
    <main className="wrap" id="obsah">{plan.map(render)}</main>
    <Footer footer={globals.footer} />
  </div>
}
