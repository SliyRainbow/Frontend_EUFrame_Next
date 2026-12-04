import { expect, test } from '@playwright/test'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'

test.use({ locale: 'zh-CN' })

test('sidebar navigation keeps submenus closed until their arrow is activated', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const sections = [{ key: 'video', type: 'VIDEO' }, { key: 'gallery', type: 'GALLERY' }, { key: 'games', type: 'GAME' }]
  const fulfill = (data: unknown) => ({ contentType: 'application/json', body: JSON.stringify({ code: 200, data }) })
  await page.route('**/api/content/taxonomy**', route => route.fulfill(fulfill({ dimensions: sections.map((section, index) => ({
    id: String(index + 1), articleType: section.type, key: 'genre', nameZh: '分类', nameEn: 'Category',
    active: true, selectionMode: 'SINGLE', position: index, description: null,
    terms: [{ id: String(index + 10), dimensionId: String(index + 1), key: 'first', nameZh: '第一分类', nameEn: 'First', active: true, position: 0, description: null, parentId: null }]
  })) })))
  await page.route(/\/api\/(?:content\/feed|recommendations)(?:\?.*)?$/, route => route.fulfill(fulfill({ items: [], nextCursor: null, hasMore: false, size: 20 })))
  await gotoWithLoginDialog(page)
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  const mobile = info.project.name.includes('mobile')
  async function sidebar() {
    if (!mobile) return page.getByTestId('desktop-sidebar-region')
    const drawer = page.getByTestId('mobile-sidebar-drawer')
    if (await drawer.getAttribute('data-open') !== 'true') await page.getByTestId('topbar-mobile-menu').click()
    return drawer
  }
  // Browser route mocks do not intercept SSR requests. Enter a content page so
  // its client-side catalog request supplies the mocked sidebar categories.
  await (await sidebar()).locator('[data-nav-key="video"]').click()
  await expect(page).toHaveURL(url => url.pathname === '/video')
  for (const section of sections) {
    let nav = await sidebar()
    await expect(nav.locator(`[data-nav-toggle="${section.key}"]`)).toHaveAttribute('aria-expanded', 'false')
    await nav.locator(`[data-nav-key="${section.key}"]`).click()
    await expect(page).toHaveURL(url => url.pathname === `/${section.key}` && !url.searchParams.has('category'))
    nav = await sidebar()
    const toggle = nav.locator(`[data-nav-toggle="${section.key}"]`)
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(nav.locator(`[data-nav-key="${section.key}"]`)).toHaveAttribute('data-active', 'true')
    await toggle.focus()
    await page.keyboard.press('Enter')
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await expect(page).toHaveURL(url => url.pathname === `/${section.key}` && !url.searchParams.has('category'))
    const child = nav.locator(`[data-nav-submenu="${section.key}"] a[href*="?category="]`).first()
    const category = new URL((await child.getAttribute('href'))!, 'http://localhost').searchParams.get('category')
    await child.click()
    await expect(page).toHaveURL(url => url.searchParams.get('category') === category)
    nav = await sidebar()
    await expect(nav.locator(`[data-nav-toggle="${section.key}"]`)).toHaveAttribute('aria-expanded', 'true')
    await nav.locator(`[data-nav-toggle="${section.key}"]`).click()
    await nav.locator(`[data-nav-key="${section.key}"]`).click()
    await expect(page).toHaveURL(url => !url.searchParams.has('category'))
    nav = await sidebar()
    await expect(nav.locator(`[data-nav-toggle="${section.key}"]`)).toHaveAttribute('aria-expanded', 'false')
    await expect(nav.locator(`[data-nav-submenu="${section.key}"]`)).toBeHidden()
  }
  await (await sidebar()).screenshot({ path: info.outputPath('manual-submenus.png'), scale: 'css' })
})
