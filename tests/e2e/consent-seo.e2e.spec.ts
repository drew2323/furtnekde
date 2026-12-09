import { expect, test } from '@playwright/test'

test.describe('cookie consent, robots, sitemap', () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  test('lišta se ukáže, bez souhlasu se nenačte GA a volba se pamatuje', async ({ page }) => {
    const gaRequests: string[] = []
    page.on('request', (r) => { if (/googletagmanager|google-analytics/.test(r.url())) gaRequests.push(r.url()) })
    await page.goto('http://localhost:3000')
    const bar = page.getByRole('dialog', { name: 'Nastavení cookies' })
    await expect(bar).toBeVisible()
    await bar.getByRole('button', { name: 'Jen nezbytné' }).click()
    await expect(bar).toBeHidden()
    await page.reload()
    await expect(page.getByRole('dialog', { name: 'Nastavení cookies' })).toBeHidden()
    await expect(page.locator('#ga4')).toHaveCount(0)
    expect(gaRequests).toEqual([])
    await page.getByRole('button', { name: 'Nastavení cookies' }).click()
    await expect(page.getByRole('dialog', { name: 'Nastavení cookies' })).toBeVisible()
  })

  test('mimo produkci robots zakazuje indexaci a sitemap vrací XML', async ({ request }) => {
    const robots = await request.get('http://localhost:3000/robots.txt')
    expect(robots.ok()).toBe(true)
    expect(await robots.text()).toMatch(/Disallow: \//)
    const sitemap = await request.get('http://localhost:3000/sitemap.xml')
    expect(sitemap.ok()).toBe(true)
    expect(await sitemap.text()).toContain('<urlset')
  })
})
