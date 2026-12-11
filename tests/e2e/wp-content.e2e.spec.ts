import { expect, test } from '@playwright/test'
import { getPayload } from 'payload'

import config from '../../src/payload.config.js'

const FORM_ID = '965e17d4-444d-46df-8087-ca5908b95635'
const suffix = Date.now()
const pageSlug = `e2e-kurz-${suffix}`
const postSlug = `e2e-clanek-${suffix}`

const richText = (text: string) => ({
  root: {
    type: 'root', direction: 'ltr' as const, format: '' as const, indent: 0, version: 1,
    children: [{
      type: 'paragraph', direction: 'ltr' as const, format: '' as const, indent: 0, version: 1,
      children: [{ type: 'text', detail: 0, format: 0, mode: 'normal' as const, style: '', text, version: 1 }],
    }],
  },
})

test.describe('Obsah převedený z WordPressu', () => {
  test.beforeAll(async () => {
    const payload = await getPayload({ config })
    await payload.create({
      collection: 'pages',
      data: {
        _status: 'published', pageType: 'course', slug: pageSlug, title: 'E2E kurz',
        layout: [
          {
            blockType: 'section', style: 'hero', eyebrow: 'Online kurz', heading: 'Létání s miminkem',
            body: richText('Praktický kurz pro rodiče.'),
            buttons: [{ href: '#form', label: 'Chci kurz' }],
            cards: [{ title: 'Co vás čeká', body: richText('Příprava, letiště i přistání.') }],
          },
          { blockType: 'fapiForm', formId: FORM_ID },
          { blockType: 'faq', heading: 'otázky? máme odpovědi', items: [{ question: 'Kdy dostanu přístup?', answer: 'Ihned po zaplacení.' }] },
          { blockType: 'leadForm', anchor: 'odber', askName: true, buttonLabel: 'Chci tipy' },
        ],
      },
    })
    await payload.create({
      collection: 'posts',
      data: {
        _status: 'published', category: 'Létání', content: richText('Text migrovaného článku.'),
        excerpt: 'Perex článku', publishedAt: '2025-01-15T10:00:00.000Z', slug: postSlug, title: 'E2E článek',
      },
    })
  })

  test.afterAll(async () => {
    const payload = await getPayload({ config })
    await payload.delete({ collection: 'pages', where: { slug: { equals: pageSlug } } })
    await payload.delete({ collection: 'posts', where: { slug: { equals: postSlug } } })
  })

  test('stránka z CMS vykreslí sekce, FAQ, placeholder formuláře a FAPI embed', async ({ page }) => {
    await page.route('https://form.fapi.cz/**', (route) => route.fulfill({
      contentType: 'application/javascript',
      body: 'document.querySelector("[data-fapi-form]").insertAdjacentHTML("beforeend", "<form class=fapi-stub><input name=email></form>")',
    }))
    const response = await page.goto(`http://localhost:3000/${pageSlug}`)
    expect(response?.status()).toBe(200)
    await expect(page.getByRole('heading', { level: 1, name: 'Létání s miminkem' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Co vás čeká' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Chci kurz' })).toHaveAttribute('href', '#form')
    await expect(page.locator('#form [data-fapi-form]')).toHaveAttribute('data-fapi-form', FORM_ID)
    await expect(page.locator('#form .fapi-stub')).toHaveCount(1)
    await page.getByText('Kdy dostanu přístup?').click()
    await expect(page.getByText('Ihned po zaplacení.')).toBeVisible()

    await page.locator('#odber input[type=email]').fill('rodic@example.com')
    await page.getByRole('button', { name: 'Chci tipy' }).click()
    await expect(page.getByRole('status')).toContainText('nic neodeslal')
  })

  test('článek je pod /blog/<slug> a stará WP adresa přesměruje', async ({ page, request }) => {
    await page.goto(`http://localhost:3000/blog/${postSlug}`)
    await expect(page.getByRole('heading', { level: 1, name: 'E2E článek' })).toBeVisible()
    await expect(page.getByText('Text migrovaného článku.')).toBeVisible()
    await expect(page.locator('time')).toHaveAttribute('datetime', '2025-01-15')

    const legacy = await request.get('http://localhost:3000/cestovni-pojisteni-s-detmi-jak-vybrat-to-spravne', { maxRedirects: 0 })
    expect(legacy.status()).toBe(308)
    expect(legacy.headers().location).toBe('/blog/cestovni-pojisteni-s-detmi-jak-vybrat-to-spravne')
    const duplicate = await request.get('http://localhost:3000/kurz-letadlem-s-detmi', { maxRedirects: 0 })
    expect(duplicate.headers().location).toBe('/letadlem-s-miminky-a-malymi-detmi')

    // Former WordPress category archives (old sitemap) land on the blog listing.
    for (const category of ['/kategorie/cestovani/', '/kategorie/cestovani/prakticke-tipy/', '/kategorie/%E2%81%A0letani-s-detmi/']) {
      // /blog is a CMS page (absent from the test DB), so assert the redirect target, not its content.
      const archive = await request.get(`http://localhost:3000${category}`, { maxRedirects: 2, failOnStatusCode: false })
      expect(new URL(archive.url()).pathname, category).toBe('/blog')
    }
  })

  test('neexistující stránka vrací 404', async ({ page }) => {
    const response = await page.goto(`http://localhost:3000/neexistuje-${suffix}`)
    expect(response?.status()).toBe(404)
  })
})
