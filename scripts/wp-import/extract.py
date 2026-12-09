#!/usr/bin/env python3
"""Convert the live WordPress/Elementor content of furtnekde.cz into a CMS snapshot.

Usage:
  python3 scripts/wp-import/extract.py fetch   # download WP REST API JSON into scripts/wp-import/.cache/
  python3 scripts/wp-import/extract.py build   # write content/wp-snapshot.json

Only the standard library is used. The snapshot is the reviewed input for
`scripts/wp-import/import.ts`; regenerate it only when the live site changes.

Rules:
- elements hidden on desktop (mobile duplicates) are skipped;
- Elementor template placeholders (lorem ipsum / English sales template copy) are skipped;
- FAPI order forms become `fapiForm` blocks, Elementor forms become `leadForm` placeholders.
"""
from __future__ import annotations

import html as H
import json
import re
import sys
import urllib.request
from html.parser import HTMLParser
from pathlib import Path

SITE = 'https://furtnekde.cz'
HERE = Path(__file__).resolve().parent
CACHE = HERE / '.cache'
OUT = HERE.parent.parent / 'content' / 'wp-snapshot.json'
VOID = {'br', 'img', 'hr', 'input', 'meta', 'link', 'source', 'col', 'area', 'base', 'wbr', 'embed', 'param', 'track'}
SKIP_TAGS = {'script', 'style', 'svg', 'noscript', 'template'}
LOREM = re.compile(
    r'Lorem ipsum|Describe (how|what)|Satisfaction Guarantee|Who is this for|Your Signature Offer|'
    r'Online Course Name|Tell Me More|Shop now|You do a ton of work|money-back|refund policy|'
    r'This is (not )?(perfect )?for you if|Click here|Add Your Heading Text Here|I am a (text|heading)',
    re.I,
)
SKIP_WIDGETS = {'divider', 'icon', 'spacer', 'nav-menu', 'social-icons', 'stratum-instagram', 'theme-site-logo',
                'table-of-contents', 'rating', 'counter'}


class Node:
    __slots__ = ('tag', 'attrs', 'children', 'parent')

    def __init__(self, tag: str, attrs: dict, parent: 'Node | None'):
        self.tag, self.attrs, self.children, self.parent = tag, attrs, [], parent

    @property
    def cls(self) -> list[str]:
        return (self.attrs.get('class') or '').split()


class Parser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = Node('root', {}, None)
        self.cur = self.root

    def handle_starttag(self, tag, attrs):
        n = Node(tag, {k: (v or '') for k, v in attrs}, self.cur)
        self.cur.children.append(n)
        if tag not in VOID:
            self.cur = n

    def handle_startendtag(self, tag, attrs):
        self.cur.children.append(Node(tag, {k: (v or '') for k, v in attrs}, self.cur))

    def handle_endtag(self, tag):
        n = self.cur
        while n is not None and n.tag != tag:
            n = n.parent
        if n is not None and n.parent is not None:
            self.cur = n.parent

    def handle_data(self, data):
        self.cur.children.append(data)


def parse(src: str) -> Node:
    p = Parser()
    p.feed(src)
    return p.root


def walk(n):
    for c in n.children:
        if isinstance(c, str):
            continue
        yield c
        yield from walk(c)


def text(n) -> str:
    if isinstance(n, str):
        return n
    if n.tag in SKIP_TAGS:
        return ''
    sep = ' ' if n.tag in ('br', 'p', 'li', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6') else ''
    return sep + ''.join(text(c) for c in n.children) + sep


def clean(s: str) -> str:
    return ' '.join(s.split())


def first(n, pred):
    return next((x for x in walk(n) if pred(x)), None)


def rel(href: str | None) -> str | None:
    if not href:
        return None
    href = href.strip()
    if href.startswith(SITE):
        href = href[len(SITE):] or '/'
    if href.startswith('/') and href != '/' and not href.startswith('//'):
        href = href.rstrip('/') if '#' not in href else href
    if href.startswith('http://'):
        href = 'https://' + href[len('http://'):]
    return href


def rich_html(n) -> str:
    """Simplified, safe HTML for rich text conversion (no styles, no layout wrappers)."""
    if isinstance(n, str):
        return H.escape(n, quote=False)
    if n.tag in SKIP_TAGS or n.tag == 'img' or 'ez-toc-container' in (n.attrs.get('id') or '') or 'ez-toc-container' in n.cls:
        return ''
    inner = ''.join(rich_html(c) for c in n.children)
    if n.tag in ('div', 'span', 'section', 'font', 'figure', 'root', 'u', 'mark', 'small'):
        return inner
    if n.tag == 'b':
        n.tag = 'strong'
    if n.tag == 'i':
        n.tag = 'em'
    if n.tag == 'a':
        href = rel(n.attrs.get('href'))
        if not href or href == '#':
            return inner
        return f'<a href="{H.escape(href)}">{inner}</a>'
    if n.tag == 'br':
        return '<br>'
    if n.tag in ('p', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'strong', 'em', 'blockquote'):
        if n.tag in ('p', 'li', 'h2', 'h3', 'h4') and not clean(re.sub('<[^>]+>', '', inner)):
            return ''
        return f'<{n.tag}>{inner}</{n.tag}>'
    if n.tag in ('h1',):
        return f'<h2>{inner}</h2>'
    if n.tag in ('table', 'thead', 'tbody', 'tr', 'td', 'th'):
        return inner + (' ' if n.tag in ('td', 'th') else '')
    return inner


def img_src(img) -> str | None:
    if img is None:
        return None
    src = img.attrs.get('data-src') or img.attrs.get('src') or ''
    if src.startswith('data:'):
        src = img.attrs.get('data-lazy-src') or ''
    if not src:
        return None
    # Elementor serves resized variants (photo-300x200.jpg); use the original upload.
    return re.sub(r'-\d+x\d+(\.[a-zA-Z]+)$', r'\1', src)


def widget(c, wt: str) -> dict:
    r: dict = {'w': wt}
    if wt == 'heading':
        t = first(c, lambda x: 'elementor-heading-title' in x.cls)
        r.update(tag=t.tag if t else 'p', text=clean(text(c)))
        a = first(c, lambda x: x.tag == 'a')
        r['href'] = rel(a.attrs.get('href')) if a else None
    elif wt in ('text-editor', 'theme-post-content'):
        cont = first(c, lambda x: 'elementor-widget-container' in x.cls) or c
        r.update(html=rich_html(cont).strip(), text=clean(text(c)))
    elif wt in ('image', 'theme-post-featured-image'):
        im = first(c, lambda x: x.tag == 'img')
        a = first(c, lambda x: x.tag == 'a')
        r.update(src=img_src(im), alt=(im.attrs.get('alt') if im else '') or '', href=rel(a.attrs.get('href')) if a else None)
    elif wt == 'button':
        a = first(c, lambda x: x.tag == 'a')
        r.update(label=clean(text(c)), href=rel(a.attrs.get('href')) if a else None)
    elif wt == 'icon-list':
        items = []
        for li in walk(c):
            if li.tag == 'li' and clean(text(li)):
                a = first(li, lambda x: x.tag == 'a')
                items.append({'text': clean(text(li)), 'href': rel(a.attrs.get('href')) if a else None})
        r['items'] = items
        r['text'] = ' '.join(i['text'] for i in items)
    elif wt == 'icon-box':
        t = first(c, lambda x: 'elementor-icon-box-title' in x.cls)
        dsc = first(c, lambda x: 'elementor-icon-box-description' in x.cls)
        r.update(title=clean(text(t)) if t else '', body=clean(text(dsc)) if dsc else '')
        r['text'] = r['title'] + ' ' + r['body']
    elif wt == 'nested-accordion' or wt == 'accordion' or wt == 'toggle':
        items = []
        for det in walk(c):
            if det.tag == 'details':
                sm = next((x for x in det.children if not isinstance(x, str) and x.tag == 'summary'), None)
                if sm is None:
                    continue
                body = ''.join(rich_html(x) for x in det.children if x is not sm)
                items.append({'question': clean(text(sm)), 'answer': clean(re.sub('<[^>]+>', ' ', body))})
        if not items:
            for t in walk(c):
                if 'elementor-tab-title' in t.cls:
                    content = t.parent and first(t.parent, lambda x: 'elementor-tab-content' in x.cls)
                    items.append({'question': clean(text(t)), 'answer': clean(text(content)) if content else ''})
        r['items'] = items
        r['text'] = ' '.join(i['question'] + ' ' + i['answer'] for i in items)
    elif wt == 'form':
        r['fields'] = [x.attrs.get('name') for x in walk(c)
                       if x.tag in ('input', 'textarea') and x.attrs.get('type') not in ('hidden', 'submit')]
        b = first(c, lambda x: x.tag == 'button')
        r['label'] = clean(text(b)) if b else ''
        r['text'] = r['label']
    elif wt == 'html':
        blob = json.dumps([x.attrs for x in walk(c)]) + ''.join(x for x in c.children if isinstance(x, str))
        blob += ''.join(''.join(y for y in s.children if isinstance(y, str)) for s in walk(c) if s.tag == 'script')
        m = re.search(r'form\.fapi\.cz/script\.php\?id=([0-9a-f-]{36})', blob)
        r['fapi'] = m.group(1) if m else None
        r['text'] = ''
    elif wt == 'shortcode':
        r['text'] = clean(text(c))
    else:
        r['text'] = clean(text(c))[:300]
    return r


def is_lorem(w: dict) -> bool:
    s = ' '.join(str(w.get(k) or '') for k in ('text', 'label', 'title'))
    return bool(LOREM.search(s))


def tree(n, bg: dict | None = None) -> list:
    bg = BG if bg is None else bg
    out = []
    for c in n.children:
        if isinstance(c, str):
            continue
        if 'elementor-hidden-desktop' in c.cls:
            continue
        et = c.attrs.get('data-element_type')
        wt = c.attrs.get('data-widget_type')
        if et == 'container':
            sub = tree(c, bg)
            image = bg.get(c.attrs.get('data-id') or '')
            if sub:
                out.append({'kids': sub, 'bg': image} if image else {'kids': sub})
            elif image:  # empty photo column next to the text column
                out.append({'w': 'bg', **image})
        elif wt:
            out.append(widget(c, wt.split('.')[0]))
        else:
            out += tree(c, bg)
    return out


# Elementor keeps section background photos in the per-page CSS file, not in the HTML.
BG: dict = {}
BG_RULE = re.compile(r'\.elementor-element-([0-9a-f]+)(?=[\s.:,{>])[^{}]*\{[^{}]*?background-image:url\("?([^")]+)"?\)')


def backgrounds(css: str) -> dict:
    found: dict = {}
    for el, url in BG_RULE.findall(css):
        if url.startswith(SITE + '/wp-content/uploads/') and '/elementor/' not in url:
            found.setdefault(el, {'src': re.sub(r'-\d+x\d+(\.[a-zA-Z]+)$', r'\1', url), 'alt': ''})
    return found


def flat(node) -> list:
    out = []
    for k in node['kids']:
        out += flat(k) if 'kids' in k else [k]
    return out


def has_heading(k) -> bool:
    return any(w['w'] in ('heading', 'icon-box') for w in flat(k))


def card_like(k) -> bool:
    if 'kids' not in k:
        return False
    if len([c for c in k['kids'] if 'kids' in c and has_heading(c)]) >= 2:
        return False
    ws = [w for w in flat(k) if w['w'] not in SKIP_WIDGETS and not is_lorem(w)]
    return (0 < len(ws) <= 8 and any(w['w'] in ('heading', 'icon-box') for w in ws)
            and not any(w['w'] in ('form', 'html', 'nested-accordion', 'accordion', 'posts', 'loop-grid', 'jet-listing-grid') for w in ws))


def esc(s: str) -> str:
    return H.escape(s, quote=False)


def make_card(k) -> dict | None:
    card = {'eyebrow': None, 'title': None, 'html': [], 'image': None, 'link': None,
            'quote': any(w['w'] == 'rating' for w in flat(k))}
    for w in flat(k):
        if is_lorem(w) or w['w'] in SKIP_WIDGETS:
            continue
        t = w['w']
        if t == 'heading':
            if card['title'] is None and w['tag'] in ('h2', 'h3', 'h4'):
                card['title'] = w['text']
            elif card['title'] is None and card['eyebrow'] is None:
                card['eyebrow'] = w['text']
            elif card['title'] is None:
                card['title'] = w['text']
            else:
                card['html'].append(f'<p><strong>{esc(w["text"])}</strong></p>')
            if w.get('href') and not card['link']:
                card['link'] = {'label': None, 'href': w['href']}
        elif t == 'text-editor' and w['html']:
            card['html'].append(w['html'])
        elif t == 'icon-list':
            card['html'].append('<ul>' + ''.join(f'<li>{esc(i["text"])}</li>' for i in w['items']) + '</ul>')
        elif t == 'icon-box':
            card['title'] = card['title'] or w['title']
            if w['body']:
                card['html'].append(f'<p>{esc(w["body"])}</p>')
        elif t == 'image' and w['src']:
            if card['image'] is None:
                card['image'] = {'src': w['src'], 'alt': w['alt']}
            else:  # e.g. a row of media logos; keep the extra ones as inline images
                card['html'].append(f'<p><img src="{H.escape(w["src"])}" alt="{H.escape(w["alt"] or "")}"></p>')
            if w.get('href') and not card['link']:
                card['link'] = {'label': None, 'href': w['href']}
        elif t == 'button':
            card['link'] = {'label': w['label'], 'href': w['href']}
    if card['title'] is None and card['eyebrow']:
        card['title'], card['eyebrow'] = card['eyebrow'], None
    if not (card['title'] or card['html'] or card['image']):
        return None
    card['body'] = ''.join(card.pop('html'))
    return card


def new_section() -> dict:
    return {'blockType': 'section', 'eyebrow': None, 'heading': None, 'html': [], 'images': [], 'buttons': [], 'cards': [],
            'backgrounds': []}


def convert(tr: list) -> list:
    blocks: list = []
    for sec in tr:
        cur = new_section()
        extra: list = []

        def add(w):
            t = w['w']
            if is_lorem(w) or t in SKIP_WIDGETS:
                return
            if t == 'heading':
                if cur['heading'] is None and w['tag'] in ('h1', 'h2') and not cur['html']:
                    cur['heading'] = w['text']
                elif cur['heading'] is None and cur['eyebrow'] is None and not cur['html']:
                    cur['eyebrow'] = w['text']
                elif cur['heading'] is None and not cur['html'] and cur['eyebrow']:
                    cur['heading'] = w['text']
                else:
                    tag = 'h3' if len(w['text']) < 90 else 'p'
                    cur['html'].append(f'<{tag}>{esc(w["text"])}</{tag}>')
            elif t in ('text-editor', 'theme-post-content') and w['html']:
                cur['html'].append(w['html'])
            elif t == 'icon-list':
                cur['html'].append('<ul>' + ''.join(f'<li>{esc(i["text"])}</li>' for i in w['items']) + '</ul>')
            elif t == 'image' and w['src']:
                cur['images'].append({'src': w['src'], 'alt': w['alt']})
            elif t == 'bg':
                cur['backgrounds'].append({'src': w['src'], 'alt': w['alt']})
            elif t == 'button' and w['label']:
                cur['buttons'].append({'label': w['label'], 'href': w['href'] or '#'})
            elif t == 'icon-box':
                cur['cards'].append({'eyebrow': None, 'title': w['title'], 'body': f'<p>{esc(w["body"])}</p>' if w['body'] else '', 'image': None, 'link': None})
            elif t in ('nested-accordion', 'accordion', 'toggle') and w['items']:
                extra.append({'blockType': 'faq', 'heading': None, 'items': w['items']})
            elif t == 'form':
                extra.append({'blockType': 'leadForm', 'askName': any('name' in f for f in w['fields']),
                              'withMessage': any('message' in f for f in w['fields']),
                              'buttonLabel': w['label'] or 'Odeslat'})
            elif t == 'html' and w.get('fapi'):
                extra.append({'blockType': 'fapiForm', 'anchor': 'form', 'formId': w['fapi']})
            elif t in ('posts', 'loop-grid', 'jet-listing-grid', 'archive-posts'):
                extra.append({'blockType': 'postList'})
            elif t == 'shortcode' and w['text']:
                cur['html'].append(f'<p>{esc(w["text"])}</p>')

        def visit(k):
            if 'kids' not in k:
                add(k)
                return
            if k.get('bg'):
                cur['backgrounds'].append(k['bg'])
            kids = k['kids']
            cards = [c for c in kids if card_like(c)]
            containers = [c for c in kids if 'kids' in c]
            if len(cards) >= 2 and len(cards) >= len(containers) - 1:
                for c in kids:
                    if any(c is x for x in cards):
                        cd = make_card(c)
                        if cd:
                            cur['cards'].append(cd)
                    else:
                        visit(c)
            else:
                for c in kids:
                    visit(c)

        visit(sec)
        if cur['heading'] or cur['html'] or cur['cards'] or cur['images'] or cur['buttons'] or cur['eyebrow']:
            blocks.append(cur)
        blocks += extra
    return postprocess(blocks)


def postprocess(bs: list) -> list:
    out: list = []
    for b in bs:
        if b['blockType'] == 'section':
            if (b['eyebrow'] or '').startswith('©') or re.match(r'^©', re.sub('<[^>]+>', '', ''.join(b['html'])).strip()):
                continue
            if not b['heading'] and not b['html'] and not b['cards'] and len(b['images']) <= 1 and not b['buttons'] and not out:
                continue  # stand-alone logo row of landing pages
            if b['heading'] is None and b['eyebrow']:
                b['heading'], b['eyebrow'] = b['eyebrow'], None
            c0 = b['cards'][0] if b['cards'] else None
            if b['heading'] is None and len(b['cards']) > 1 and c0['eyebrow'] and not c0['image']:
                b['cards'].pop(0)
                b['eyebrow'], b['heading'] = c0['eyebrow'], c0['title']
                b['html'].insert(0, c0['body'])
            if out and out[-1]['blockType'] == 'section' and out[-1].get('_heading_only'):
                prev = out.pop()
                if b['heading'] is None:
                    b['heading'], b['eyebrow'] = prev['heading'], b['eyebrow'] or prev['eyebrow']
                else:
                    b['eyebrow'] = b['eyebrow'] or prev['heading']
            b['_heading_only'] = bool(b['heading'] and not b['html'] and not b['cards'] and not b['images'] and not b['buttons'])
        if out and b['blockType'] == 'faq' and out[-1]['blockType'] == 'faq':
            out[-1]['items'] += b['items']
            continue
        if out and b['blockType'] == 'faq' and out[-1]['blockType'] == 'section' and out[-1].get('_heading_only'):
            prev = out.pop()  # "FAQS / otázky? máme odpovědi" becomes the FAQ heading
            b['heading'] = prev['heading']
        if (out and b['blockType'] == 'section' and out[-1]['blockType'] == 'section' and not b['heading']
                and not b['html'] and b['cards'] and not out[-1]['cards']):
            out[-1]['cards'] = b['cards']
            continue
        out.append(b)
    for b in out:
        b.pop('_heading_only', None)
        if b['blockType'] == 'section':
            b['body'] = ''.join(b.pop('html'))
            # A section background photo is used only when the section has no inline image.
            if not b['images'] and b['backgrounds']:
                b['images'].append(b['backgrounds'][0])
            b.pop('backgrounds')
            b['image'] = b['images'][0] if b['images'] else None
            b['gallery'] = b['images'][1:]
            b.pop('images')
            b['style'] = 'testimonials' if b['cards'] and all(c.get('quote') for c in b['cards']) else 'default'
            for c in b['cards']:
                c.pop('quote', None)
    if out and out[0]['blockType'] == 'section':
        out[0]['style'] = 'hero'
    forms = [b for b in out if b['blockType'] in ('fapiForm', 'leadForm')]
    for i, b in enumerate(forms):
        b['anchor'] = 'form' if i == 0 else None
    return out


# WP REST does not expose the Elementor header/footer templates; this mirrors the live
# furtnekde.cz header menu and footer (checked against the rendered home page).
NAVIGATION = {
    'items': [
        {'label': 'Kurzy', 'href': '/letadlem-s-miminky-a-malymi-detmi', 'children': [
            {'label': 'Létání s malými dětmi', 'href': '/letadlem-s-miminky-a-malymi-detmi'},
            {'label': 'Plánování dovolené', 'href': '/planovani-dovolene'},
        ]},
        {'label': 'Zdarma', 'href': '/odber-balici-seznam', 'children': [
            {'label': 'Balící seznam', 'href': '/odber-balici-seznam'},
            {'label': 'Podcast', 'href': '/odber-podcast'},
            {'label': 'Cestovatelské tipy', 'href': '/odber-cestovaci-utery'},
            {'label': 'Webinář cestování s dětmi', 'href': '/odber-cestovani-s-detmi-webinar-short'},
        ]},
        {'label': 'Blog', 'href': '/blog', 'children': []},
        {'label': 'Kontakt', 'href': '/kontakt', 'children': []},
    ],
    'cta': {'label': 'Kurz létání s dětmi', 'href': '/letadlem-s-miminky-a-malymi-detmi'},
}
FOOTER = {
    'tagline': 'Jsme Tereza, Marek a Ben. Milujeme cestování a chceme pomoct i dalším rodinám sbírat zážitky. '
               'Protože ty vám nikdo nevezme.',
    'links': [
        {'label': 'Každé úterý 1 cestovací tip', 'href': '/odber-cestovaci-utery'},
        {'label': 'Poslechnout podcast', 'href': '/odber-podcast'},
        {'label': 'Kurz létání s dětmi', 'href': '/letadlem-s-miminky-a-malymi-detmi'},
        {'label': 'Kontakt', 'href': '/kontakt'},
        {'label': 'Obchodní podmínky', 'href': '/obchodni-podminky'},
        {'label': 'Zásady cookies', 'href': '/zasady-cookies-eu'},
    ],
    'socials': [
        {'label': 'Instagram', 'href': 'https://www.instagram.com/jsme_furtnekde'},
        {'label': 'TikTok', 'href': 'https://www.tiktok.com/@jsme_furtnekde'},
        {'label': 'Facebook', 'href': 'https://www.facebook.com/profile.php?id=61555358873620'},
    ],
    'legal': '© Furt někde',
}


def fetch_json(url: str):
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (furtnekde content migration)'})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


def cmd_fetch():
    CACHE.mkdir(exist_ok=True)
    for kind in ('pages', 'posts', 'categories'):
        data = fetch_json(f'{SITE}/wp-json/wp/v2/{kind}?per_page=100')
        (CACHE / f'wp-{kind}.json').write_text(json.dumps(data, ensure_ascii=False))
        print(kind, len(data))
    media = fetch_json(f'{SITE}/wp-json/wp/v2/media?per_page=100')
    (CACHE / 'wp-media.json').write_text(json.dumps(media, ensure_ascii=False))
    print('media', len(media))
    css_dir = CACHE / 'elementor-css'
    css_dir.mkdir(exist_ok=True)
    for p in json.loads((CACHE / 'wp-pages.json').read_text()):
        req = urllib.request.Request(f'{SITE}/wp-content/uploads/elementor/css/post-{p["id"]}.css',
                                     headers={'User-Agent': 'Mozilla/5.0 (furtnekde content migration)'})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                (css_dir / f'post-{p["id"]}.css').write_bytes(r.read())
        except OSError as e:  # pages without Elementor styles have no CSS file
            print('no css for', p['slug'], e)


def plain(s: str) -> str:
    return clean(H.unescape(re.sub('<[^>]+>', ' ', s or '')))


# Editorial changes agreed during review (PR #12). Local images start with "/" and are read from public/.
HOME_HERO = {'src': '/images/home/hero.webp', 'alt': 'Rodina s dítětem se dívá na panorama New Yorku'}
COLLAGE_ALT = 'Koláž fotek z našich cest s dětmi'
COLLAGE_HEADING = 'blog'


# WP Elementor form -> Ecomail campaign key (see import.ts CAMPAIGNS). Keyed by page slug,
# with a heading override for pages that embed a second, different sign-up form.
PAGE_CAMPAIGN = {
    'odber-balici-seznam': 'balici-seznam',
    'odber-cestovaci-utery': 'cestovaci-tip',
    'odber-cestovani-s-detmi-webinar-short': 'jak-zacit-cestovat',
    'odber-e-book': 'ebook-10-chyb',
    'odber-podcast': 'tajny-podcast',
    'odber-vip-sluzba': 'vip-planovani',
    'odber-webinar-cesto-s-detmi': 'jak-zacit-cestovat',
}
HEADING_CAMPAIGN = {'cestovací tip': 'cestovaci-tip', 'podcast': 'tajny-podcast'}


def assign_campaigns(pages: list) -> None:
    for page in pages:
        default = PAGE_CAMPAIGN.get(page['slug'])
        if not default:
            continue
        heading = ''
        for block in page['layout']:
            if block.get('heading'):
                heading = block['heading'].lower()
            if block.get('blockType') == 'leadForm' and not block.get('withMessage'):
                hit = next((v for k, v in HEADING_CAMPAIGN.items() if k in heading), None)
                # The page's own first form always uses the page campaign.
                block['campaign'] = default if block.get('anchor') else (hit or default)


def apply_overrides(pages: list) -> None:
    assign_campaigns(pages)
    home = next((p for p in pages if p['slug'] == '/'), None)
    if not home:
        return
    hero = home['layout'][0]
    collage = hero.get('image')
    hero['image'] = HOME_HERO
    target = next((b for b in home['layout'] if b.get('blockType') == 'section' and b.get('heading') == COLLAGE_HEADING), None)
    if target is not None and collage and not target.get('image'):
        target['image'] = {**collage, 'alt': collage.get('alt') or COLLAGE_ALT}


def cmd_build():
    pages = json.loads((CACHE / 'wp-pages.json').read_text())
    posts = json.loads((CACHE / 'wp-posts.json').read_text())
    cat_file = CACHE / 'wp-categories.json'
    try:
        cats = {c['id']: c['name'] for c in json.loads(cat_file.read_text())}
    except (OSError, ValueError):
        cats = {}
    media = {m['id']: m for m in json.loads((CACHE / 'wp-media.json').read_text())}
    snap = {'source': SITE, 'navigation': NAVIGATION, 'footer': FOOTER, 'pages': [], 'posts': []}
    for p in sorted(pages, key=lambda x: x['slug']):
        slug = '/' if p['slug'] == 'home' else p['slug']
        css = CACHE / 'elementor-css' / f'post-{p["id"]}.css'
        layout = convert(tree(parse(p['content']['rendered']), backgrounds(css.read_text()) if css.exists() else {}))
        snap['pages'].append({
            'slug': slug,
            'title': plain(p['title']['rendered']),
            'wpModified': p['modified'],
            'layout': layout,
        })
    apply_overrides(snap['pages'])
    for p in sorted(posts, key=lambda x: x['date'], reverse=True):
        root = parse(p['content']['rendered'])
        body = rich_html(root).strip()
        fm = media.get(p.get('featured_media'))
        snap['posts'].append({
            'slug': p['slug'],
            'title': plain(p['title']['rendered']),
            'excerpt': plain(p['excerpt']['rendered']).replace(' [&hellip;]', '').replace(' […]', ''),
            'publishedAt': p['date'],
            'categories': [cats[c] for c in p['categories'] if c in cats and cats[c] != 'Nezařazené'],
            'image': {'src': fm['source_url'], 'alt': fm.get('alt_text') or plain(p['title']['rendered'])} if fm else None,
            'body': body,
        })
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(json.dumps(snap, ensure_ascii=False, indent=1) + '\n')
    print('pages', len(snap['pages']), 'posts', len(snap['posts']), '->', OUT)


if __name__ == '__main__':
    {'fetch': cmd_fetch, 'build': cmd_build}[sys.argv[1] if len(sys.argv) > 1 else 'build']()
