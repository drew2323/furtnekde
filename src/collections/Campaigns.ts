import type { CollectionConfig } from 'payload'

import { ecomailConfigured, getLists } from '../lib/ecomail'

/**
 * A sign-up "campaign" (e-book zdarma, podcast, cestovací tip…): which Ecomail list a form
 * adds the contact to. Automations attached to that list in Ecomail do the rest.
 */
export const Campaigns: CollectionConfig = {
  slug: 'campaigns',
  labels: { singular: 'Kampaň (přihlášení)', plural: 'Kampaně (přihlášení)' },
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'ecomailListName', 'active', 'updatedAt'],
    description:
      'Každá kampaň = jeden přihlašovací formulář napojený na seznam v Ecomailu. Automatizace (e-book, série e-mailů) se nastavují v Ecomailu na daném seznamu. Formulář na stránku přidáte blokem „Přihlašovací formulář“.',
  },
  access: { read: () => true },
  fields: [
    { name: 'name', type: 'text', required: true, label: 'Název kampaně' },
    { name: 'active', type: 'checkbox', defaultValue: true, label: 'Aktivní', admin: { position: 'sidebar' } },
    {
      name: 'ecomailListId', type: 'number', required: true, label: 'ID seznamu v Ecomailu',
      admin: { description: 'Číslo seznamu z Ecomailu (Kontakty → Seznamy, číslo v adrese seznamu). Po uložení se ověří a doplní název.' },
    },
    { name: 'ecomailListName', type: 'text', label: 'Seznam v Ecomailu', admin: { readOnly: true } },
    {
      name: 'tags', type: 'text', hasMany: true, label: 'Štítky (nepovinné)',
      admin: { description: 'Štítky se přidají jen novým kontaktům.' },
    },
    { name: 'successMessage', type: 'textarea', label: 'Zpráva po přihlášení', defaultValue: 'Díky! Mrkněte do e-mailu.' },
    { name: 'thankYouHref', type: 'text', label: 'Děkovací stránka (nepovinné)', admin: { description: 'Např. /dekujeme. Pokud je vyplněná, má přednost před zprávou.' } },
  ],
  hooks: {
    beforeValidate: [
      async ({ data }) => {
        if (!data || data.ecomailListId == null || !ecomailConfigured()) return data
        const lists = await getLists()
        const hit = lists.find((l) => l.id === Number(data.ecomailListId))
        if (!hit) {
          const { ValidationError } = await import('payload')
          throw new ValidationError({
            errors: [{
              path: 'ecomailListId',
              message: `Seznam ${data.ecomailListId} v Ecomailu neexistuje. Dostupné: ${lists.map((l) => `${l.id} ${l.name}`).join(', ')}`,
            }],
          })
        }
        return { ...data, ecomailListName: hit.name }
      },
    ],
  },
}
