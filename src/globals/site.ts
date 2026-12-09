import type { Field, GlobalConfig } from 'payload'
import { linkFields } from '../collections/blocks'

const links = (name: string, label: string): Field => ({
  name, type: 'array', label,
  fields: [
    ...linkFields(true),
    { name: 'children', type: 'array', label: 'Podnabídka', fields: linkFields(true) },
  ],
})

export const Navigation: GlobalConfig = {
  slug: 'navigation',
  label: 'Navigace',
  access: { read: () => true },
  fields: [
    links('items', 'Položky menu'),
    { name: 'cta', type: 'group', label: 'Tlačítko v hlavičce', fields: linkFields() },
  ],
}

export const Footer: GlobalConfig = {
  slug: 'footer',
  label: 'Patička',
  access: { read: () => true },
  fields: [
    { name: 'tagline', type: 'text', label: 'Podtitul', defaultValue: 'Malá dobrodružství, velký svět.' },
    { name: 'links', type: 'array', label: 'Odkazy', fields: linkFields(true) },
    { name: 'socials', type: 'array', label: 'Sociální sítě', fields: linkFields(true) },
    { name: 'email', type: 'email', label: 'Kontaktní e-mail' },
    { name: 'legal', type: 'text', label: 'Text v zápatí', defaultValue: '© Furt někde' },
  ],
}
