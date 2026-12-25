import { readActionData, readResponseText } from '../fixtures/live-action'
import { apiProblem } from '../fixtures/api-problem'
import { expect, test, type Page } from '@playwright/test'
import { loginLiveFixture } from '../fixtures/live-login'

test.use({ locale: 'zh-CN' })
test.skip(process.env.EUFRAME_E2E_LIVE_BACKEND !== '1', 'Requires disposable administrator/editor accounts')

async function field(page: Page, id: string, value: string) {
  await page.locator(`[data-testid="${id}"]:is(input, textarea), [data-testid="${id}"] :is(input, textarea)`).fill(value)
}

async function action(page: Page, path: string, click: () => Promise<void>, method = 'POST') {
  const [response] = await Promise.all([
    page.waitForResponse(response => response.request().method() === method && new URL(response.url()).pathname === path), click()
  ])
  expect(response.ok(), `${path}: ${await readResponseText(response)}`).toBe(true)
  return readActionData(response)
}

test('administrator settings and editor governance persist with separate role permissions', async ({ page: admin, browser, baseURL }, info) => {
  test.setTimeout(180_000)
  admin.setDefaultTimeout(15_000)
  const device = info.project.name.endsWith('mobile') ? 'mobile' : 'desktop'
  const context = await browser.newContext({ baseURL, locale: 'zh-CN', viewport: admin.viewportSize(),
    isMobile: Boolean(info.project.use.isMobile), hasTouch: Boolean(info.project.use.hasTouch) })
  const errors: string[] = []
  try {
    const editor = await context.newPage()
    editor.setDefaultTimeout(15_000)
    for (const page of [admin, editor]) page.on('pageerror', error => errors.push(error.message))
    await loginLiveFixture(admin, `review_admin_${device}`)
    await loginLiveFixture(editor, `review_editor_${device}`)

    await test.step('editor access is enforced on API reads and writes', async () => {
      for (const path of ['/api/v1/admin/system/storage/locations', '/api/v1/admin/commerce/orders', '/api/v1/admin/growth/levels',
        '/api/v1/admin/forum/moderators/applications']) {
        expect((await editor.request.get(path)).status(), path).toBe(403)
      }
      const configs = (await (await editor.request.get('/api/v1/admin/system/configs')).json()).data
      expect(configs.every((config: { configKey: string }) => config.configKey === 'announcement')).toBe(true)
      const forbidden = await editor.request.post('/api/v1/admin/system/config', {
        headers: { 'X-EUFrame-CSRF': '1' }, data: { configKey: 'announcement', configValue: { maintenanceMode: true } }
      })
      expect(forbidden.status()).toBe(403)
      await editor.goto('/admin')
      await expect(editor.getByTestId('admin-dashboard')).toBeVisible()
      await expect(editor.getByTestId('admin-dashboard').locator('a[href="/admin/commerce/refunds"]')).toHaveCount(0)
    })

    await test.step('editor creates a taxonomy root and child term and merges a tag alias', async () => {
      await editor.goto('/admin/content/taxonomy')
      await editor.getByTestId('admin-taxonomy-add-under-partition-VIDEO').click()
      await field(editor, 'admin-taxonomy-term-key', `acceptance-root-${device}`)
      await field(editor, 'admin-taxonomy-term-name-zh', `验收一级分类 ${device}`)
      await field(editor, 'admin-taxonomy-term-name-en', `Acceptance Root ${device}`)
      const rootTerm = await action(editor, '/api/v1/admin/content/taxonomy/terms',
        () => editor.getByTestId('admin-taxonomy-term-save').click())
      await editor.getByTestId(`admin-taxonomy-add-child-${rootTerm.id}`).click()
      await field(editor, 'admin-taxonomy-term-key', `acceptance-child-${device}`)
      await field(editor, 'admin-taxonomy-term-name-zh', `验收子类 ${device}`)
      await field(editor, 'admin-taxonomy-term-name-en', `Sample ${device}`)
      const childTerm = await action(editor, '/api/v1/admin/content/taxonomy/terms',
        () => editor.getByTestId('admin-taxonomy-term-save').click())
      await editor.reload()
      await expect(editor.getByTestId('admin-taxonomy-page')).toContainText(`验收子类 ${device}`)
      await action(editor, `/api/v1/admin/content/taxonomy/terms/${childTerm.id}`,
        () => editor.getByTestId(`admin-taxonomy-delete-${childTerm.id}`).click().then(() => editor.getByTestId('confirm-dialog-confirm').click()), 'DELETE')
      await action(editor, `/api/v1/admin/content/taxonomy/terms/${rootTerm.id}`,
        () => editor.getByTestId(`admin-taxonomy-delete-${rootTerm.id}`).click().then(() => editor.getByTestId('confirm-dialog-confirm').click()), 'DELETE')

      const tags = (await (await editor.request.get(`/api/v1/admin/content/tags?keyword=${device}&size=50`)).json()).data.content
      const canonical = tags.find((tag: { name: string }) => tag.name === `规范标签 ${device}`)
      const alias = tags.find((tag: { name: string }) => tag.name === `别名标签 ${device}`)
      expect(canonical).toBeTruthy()
      expect(alias).toBeTruthy()
      await editor.goto('/admin/content/tags')
      await editor.getByTestId('admin-content-tags-search').locator('input').fill(device)
      await editor.getByTestId('admin-content-tags-search').locator('input').press('Enter')
      await editor.getByTestId(`admin-content-tag-merge-${alias.id}`).click()
      await editor.getByTestId('admin-tag-merge-search').locator('input').fill(`规范标签 ${device}`)
      await editor.getByTestId('admin-tag-merge-search').locator('input').press('Enter')
      await editor.getByTestId(`admin-tag-merge-candidate-${canonical.id}`).click()
      await action(editor, `/api/v1/admin/content/tags/${alias.id}/alias`, () => editor.getByTestId('admin-tag-merge-confirm').click(), 'PUT')
      await expect(editor.getByTestId('admin-tag-merge-dialog')).toHaveCount(0)
      await expect(editor.getByTestId(`admin-content-tag-unalias-${alias.id}`)).toBeVisible()
      await action(editor, `/api/v1/admin/content/tags/${alias.id}/alias`, () => editor.getByTestId(`admin-content-tag-unalias-${alias.id}`).click(), 'DELETE')
      await expect(editor.getByTestId(`admin-content-tag-merge-${alias.id}`)).toBeVisible()
    })

    await test.step('administrator edits growth rules and restores the original persisted value', async () => {
      await admin.goto('/admin/operations/growth')
      const editButton = admin.getByTestId('admin-growth-page').locator('[data-testid^="admin-growth-level-edit-"]').first()
      await editButton.click()
      const nameInput = admin.getByTestId('admin-growth-level-name')
      await expect(nameInput).toBeVisible()
      const original = await nameInput.inputValue()
      await nameInput.fill(`验收等级 ${device}`)
      await action(admin, '/api/v1/admin/growth/levels', () => admin.getByTestId('admin-growth-level-save').click())
      await admin.reload()
      await expect(admin.getByTestId('admin-growth-levels-table')).toContainText(`验收等级 ${device}`)
      await admin.getByTestId('admin-growth-page').locator('[data-testid^="admin-growth-level-edit-"]').first().click()
      await admin.getByTestId('admin-growth-level-name').fill(original)
      await action(admin, '/api/v1/admin/growth/levels', () => admin.getByTestId('admin-growth-level-save').click())
    })

    await test.step('configuration and upload policy use saved values and can recover from failed reads', async () => {
      const original = (await (await admin.request.get('/api/v1/admin/system/config/site_basic')).json()).data
      await admin.goto('/admin/system/site-basics')
      await field(admin, 'field-slogan', `验收标语 ${device}`)
      await action(admin, '/api/v1/admin/system/config', () => admin.getByTestId('settings-save').click())
      await admin.reload()
      await expect(admin.getByTestId('field-slogan').locator('input')).toHaveValue(`验收标语 ${device}`)
      expect((await admin.request.post('/api/v1/admin/system/config', {
        headers: { 'X-EUFrame-CSRF': '1' }, data: original ?? { configKey: 'site_basic', configValue: {} }
      })).status()).toBe(204)

      await admin.route('**/api/v1/admin/system/config/upload_policy', route => route.fulfill({
        status: 503, contentType: 'application/problem+json', body: JSON.stringify(apiProblem(503, "api.unavailable"))
      }))
      await admin.goto('/admin/system/upload-policy')
      const policy = admin.getByTestId('upload-policy-editor')
      await expect(policy.getByRole('button', { name: '重试', exact: true })).toBeVisible()
      await expect(policy.locator('form')).toHaveCount(0)
      await admin.unroute('**/api/v1/admin/system/config/upload_policy')
      await policy.getByRole('button', { name: '重试', exact: true }).click()
      const size = policy.getByTestId('upload-size-subtitle').locator('input')
      await expect(size).toBeVisible()
      const oldSize = await size.inputValue()
      await size.fill(oldSize === '11' ? '12' : '11')
      await action(admin, '/api/v1/admin/system/config', () => policy.getByRole('button', { name: '保存', exact: true }).click())
      await admin.reload()
      await expect(size).toHaveValue(oldSize === '11' ? '12' : '11')
      await size.fill(oldSize)
      await action(admin, '/api/v1/admin/system/config', () => policy.getByRole('button', { name: '保存', exact: true }).click())

      await admin.goto('/admin/system/storage')
      await admin.locator('[data-location-code="local"]').click()
      await action(admin, '/api/v1/admin/system/storage/locations/local/test',
        () => admin.getByRole('button', { name: '连接测试', exact: true }).click())
    })
    await test.step('local footer quotes persist and remain restricted to administrator maintenance', async () => {
      const original = (await (await admin.request.get('/api/v1/admin/system/config/site_quotes')).json()).data
      const entries = [{ text: `故事在这里继续 ${device}`, source: '测试句库' }, { text: `下一次相遇 ${device}`, source: '' }]
      try {
        expect((await editor.request.get('/api/v1/admin/system/config/site_quotes')).status()).toBe(403)
        expect((await editor.request.post('/api/v1/admin/system/config', {
          headers: { 'X-EUFrame-CSRF': '1' }, data: { configKey: 'site_quotes', configValue: { enabled: true, entries } }
        })).status()).toBe(403)
        await admin.goto('/admin/system/site-quotes')
        await expect(admin.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
        await expect(admin.getByTestId('quote-library-editor')).toBeVisible()
        const enabled = admin.getByTestId('field-enabled')
        await expect(enabled).toHaveJSProperty('disabled', false)
        for (const [index, entry] of entries.entries()) {
          await admin.getByTestId('quote-add').click()
          await field(admin, `quote-text-${index}`, entry.text)
          if (entry.source) await field(admin, `quote-source-${index}`, entry.source)
        }
        if (!await enabled.evaluate(node => (node as HTMLElement & { selected: boolean }).selected)) {
          await enabled.click()
        }
        await expect(enabled).toHaveJSProperty('selected', true)
        await action(admin, '/api/v1/admin/system/config', () => admin.getByTestId('settings-save').click())
        const published = (await (await admin.request.get('/api/v1/system/settings')).json()).data.quotes
        expect(published).toEqual({ enabled: true, entries })
        await admin.reload()
        await expect(admin.getByTestId('quote-text-0').locator('textarea')).toHaveValue(entries[0]!.text)
        // The reader layout owns the public footer. The operations layout intentionally omits it.
        await admin.goto('/docs')
        await expect(admin.getByTestId('footer-quote')).toBeVisible()
        const before = await admin.getByTestId('footer-quote-text').innerText()
        await admin.getByTestId('footer-quote').click()
        await expect(admin.getByTestId('footer-quote-text')).not.toHaveText(before)
      } finally {
        expect((await admin.request.post('/api/v1/admin/system/config', {
          headers: { 'X-EUFrame-CSRF': '1' }, data: original ?? { configKey: 'site_quotes', configValue: { enabled: false, entries: [] } }
        })).status()).toBe(204)
      }
    })
    expect(errors).toEqual([])
  } finally { await context.close() }
})
