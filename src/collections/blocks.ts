import type { Block, Field } from 'payload'
import { validateLinkHref } from '@/lib/safe-link'

export const linkFields = (required = false): Field[] => [
  { name: 'label', type: 'text', required, label: 'Text odkazu' },
  { name: 'href', type: 'text', required, label: 'Cíl odkazu', validate: validateLinkHref },
]

export const TextBlock: Block = {
  slug: 'text',
  labels: { singular: 'Textová sekce', plural: 'Textové sekce' },
  fields: [
    { name: 'heading', type: 'text', required: true, label: 'Nadpis' },
    { name: 'content', type: 'richText', required: true, label: 'Obsah' },
  ],
}

export const CtaBlock: Block = {
  slug: 'cta',
  labels: { singular: 'Výzva k akci', plural: 'Výzvy k akci' },
  fields: [
    { name: 'heading', type: 'text', required: true, label: 'Nadpis' },
    { name: 'text', type: 'textarea', required: true, label: 'Text' },
    { name: 'label', type: 'text', required: true, label: 'Text tlačítka' },
    { name: 'href', type: 'text', required: true, label: 'Cíl odkazu', validate: validateLinkHref },
  ],
}

export const FaqBlock: Block = {
  slug: 'faq',
  labels: { singular: 'Časté dotazy', plural: 'Časté dotazy' },
  fields: [
    { name: 'heading', type: 'text', defaultValue: 'Časté dotazy', label: 'Nadpis' },
    {
      name: 'items', type: 'array', required: true, minRows: 1, label: 'Otázky a odpovědi',
      fields: [
        { name: 'question', type: 'text', required: true, label: 'Otázka' },
        { name: 'answer', type: 'textarea', required: true, label: 'Odpověď' },
      ],
    },
  ],
}

export const SectionBlock: Block = {
  slug: 'section',
  labels: { singular: 'Sekce', plural: 'Sekce' },
  fields: [
    {
      name: 'style', type: 'select', required: true, defaultValue: 'default', label: 'Vzhled',
      options: [
        { label: 'Úvodní (hero)', value: 'hero' },
        { label: 'Běžná', value: 'default' },
        { label: 'Zvýrazněná (podbarvená)', value: 'tinted' },
        { label: 'Reference', value: 'testimonials' },
        { label: 'Loga / galerie', value: 'logos' },
      ],
    },
    { name: 'anchor', type: 'text', label: 'Kotva (id)', admin: { description: 'Volitelné, např. objednavka pro odkaz #objednavka.' } },
    { name: 'eyebrow', type: 'text', label: 'Text nad nadpisem' },
    { name: 'heading', type: 'text', label: 'Nadpis' },
    { name: 'body', type: 'richText', label: 'Text' },
    { name: 'image', type: 'upload', relationTo: 'media', label: 'Obrázek' },
    { name: 'gallery', type: 'upload', relationTo: 'media', hasMany: true, label: 'Další obrázky' },
    {
      name: 'buttons', type: 'array', label: 'Tlačítka',
      fields: [
        ...linkFields(true),
        { name: 'variant', type: 'select', defaultValue: 'primary', options: [{ label: 'Hlavní', value: 'primary' }, { label: 'Vedlejší', value: 'secondary' }] },
      ],
    },
    {
      name: 'cards', type: 'array', label: 'Karty',
      fields: [
        { name: 'eyebrow', type: 'text', label: 'Text nad nadpisem' },
        { name: 'title', type: 'text', label: 'Nadpis' },
        { name: 'body', type: 'richText', label: 'Text' },
        { name: 'image', type: 'upload', relationTo: 'media', label: 'Obrázek' },
        { name: 'link', type: 'group', label: 'Odkaz', fields: linkFields() },
      ],
    },
  ],
}

export const FapiFormBlock: Block = {
  slug: 'fapiForm',
  labels: { singular: 'FAPI objednávka', plural: 'FAPI objednávky' },
  fields: [
    { name: 'anchor', type: 'text', defaultValue: 'form', label: 'Kotva (id)', admin: { description: 'Tlačítka s odkazem #form vedou sem.' } },
    { name: 'heading', type: 'text', label: 'Nadpis' },
    {
      name: 'formId', type: 'text', required: true, label: 'ID FAPI formuláře',
      admin: { description: 'UUID z embed kódu FAPI (form.fapi.cz/script.php?id=…).' },
      validate: (value: null | string | undefined) =>
        typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value)
          ? true
          : 'Zadejte UUID formuláře z FAPI.',
    },
  ],
}

export const LeadFormBlock: Block = {
  slug: 'leadForm',
  labels: { singular: 'Přihlašovací formulář', plural: 'Přihlašovací formuláře' },
  fields: [
    { name: 'anchor', type: 'text', label: 'Kotva (id)' },
    { name: 'heading', type: 'text', label: 'Nadpis' },
    {
      name: 'campaign', type: 'relationship', relationTo: 'campaigns', label: 'Kampaň (seznam v Ecomailu)',
      admin: { description: 'Kam se kontakt přihlásí. Kontaktní formulář (se zprávou) kampaň nepotřebuje – zprávy chodí e-mailem.' },
    },
    { name: 'askName', type: 'checkbox', defaultValue: true, label: 'Ptát se na jméno' },
    { name: 'withMessage', type: 'checkbox', defaultValue: false, label: 'Pole pro zprávu' },
    { name: 'buttonLabel', type: 'text', required: true, defaultValue: 'Odeslat', label: 'Text tlačítka' },
    {
      name: 'thankYouHref', type: 'text', label: 'Děkovací stránka', validate: validateLinkHref,
      admin: { description: 'Nepovinné; přebije děkovací stránku nastavenou v kampani.' },
    },
  ],
}

export const PostListBlock: Block = {
  slug: 'postList',
  labels: { singular: 'Výpis článků', plural: 'Výpisy článků' },
  fields: [
    { name: 'heading', type: 'text', label: 'Nadpis' },
    { name: 'limit', type: 'number', min: 1, max: 50, defaultValue: 12, label: 'Počet článků' },
  ],
}

export const pageBlocks = [SectionBlock, FapiFormBlock, LeadFormBlock, PostListBlock, FaqBlock, TextBlock, CtaBlock]
