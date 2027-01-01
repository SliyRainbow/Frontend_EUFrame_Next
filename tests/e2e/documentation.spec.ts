import { apiProblem } from '../fixtures/api-problem'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'
import { expect, test, type BrowserContext, type Page, type Route } from '@playwright/test'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'

test.use({ locale: 'zh-CN' })
const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })
const category = { id: '1', slug: 'start', title: '开始使用', description: '使用方法', position: 0, version: 0 }
const guide = { id: '9007199254740993', categoryId: '1', categoryTitle: '开始使用', slug: 'account', title: '注册与登录', summary: '创建账号，开始探索。',
  status: 'PUBLISHED', position: 0, version: 0, updatedAt: '2026-11-08T12:00:00Z', publishedAt: '2026-11-08T12:00:00Z', bodyHtml: '<h2>注册账号</h2><p>填写邮箱与密码。</p><h2>登录站点</h2><p>从用户菜单进入。</p><h3>找回密码</h3><p>使用邮箱验证码。</p>' }
const list = (items: unknown[]) => ({ content: items, number: 0, totalPages: items.length ? 1 : 0, totalElements: items.length, size: 30, first: true, last: true })
function holdResponse() {
  let release!: () => void
  const wait = new Promise<void>((resolve) => { release = resolve })
  return { wait, release }
}
const catalog = [category,
  { ...category, id: '2', slug: 'creation', title: '创作与资源', position: 1 },
  { ...category, id: '3', slug: 'community', title: '社区交流', position: 2 },
  { ...category, id: '4', slug: 'about', title: '关于我们', position: 3 }]
const examples = [guide, ...[
  ['认识网站与内容分区', '从首页浏览作品，使用侧栏和移动端操作栏。', 0],
  ['搜索作品与标签', '使用关键词、分类筛选与标签定位作品。', 0],
  ['个人主页与用户中心', '了解个人资料与自己的记录。', 0],
  ['资源投稿指南', '选择作品类型、整理资料并提交审核。', 1],
  ['作品说明模板', '按作品特点选用正文结构和资源字段。', 1],
  ['论坛使用说明', '浏览板块、发布帖子与回复交流。', 2],
  ['帖子编辑与排版', '组织标题、段落、引用、链接和图片。', 2],
  ['论坛交流准则', '论坛发帖、回复和链接分享的基本规则。', 2],
  ['网站和项目发展目标', '了解项目宗旨与发展方向。', 3]
].map(([title, summary, index], i) => ({ ...guide, id: String(i + 2), slug: `guide-${i + 2}`, title: String(title), summary: String(summary), categoryId: catalog[Number(index)]!.id, categoryTitle: catalog[Number(index)]!.title }))]

async function login(page: Page, context: BrowserContext, target: string, role = 'EDITOR') {
  await mockAuthenticatedBackground(context)
  let signedIn = false
  const profile = { id: '42', username: 'document-editor', nickname: 'Document editor', role, level: 1, experience: 0 }
  await context.route('**/api/v1/me/profile', route => signedIn ? fulfill(route, profile) : route.fulfill({ status: 401, contentType: 'application/problem+json', json: apiProblem(401, 'api.authentication_required') }))
  await context.route('**/api/v1/messages/unread', route => fulfill(route, { total: 0 }))
  await context.route('**/api/v1/messages/notifications/unread', route => fulfill(route, { total: 0 }))
  await context.route('**/api/v1/admin/reports/summary', route => fulfill(route, { openTotal: 0, openByTargetType: {} }))
  await context.route('**/api/v1/auth/login', async (route) => {
    signedIn = true
    await context.addCookies([{ name: 'euframe_session_hint', value: '1', url: new URL(route.request().url()).origin }])
    await fulfill(route, profile)
  })
  await gotoWithLoginDialog(page, target)
  await page.waitForSelector('html[data-euframe-hydrated="true"]', { state: 'attached' })
  await page.getByTestId('auth-login-account').fill('document-editor')
  await page.getByTestId('auth-login-password').fill('Password1234')
  await page.getByTestId('auth-login-submit').click()
}

test('readers search the dedicated catalog and navigate the document outline', async ({ page, context }, info) => {
  if (!info.project.name.includes('mobile')) await page.setViewportSize({ width: 1600, height: 960 })
  const catalogResponse = holdResponse()
  const documentResponse = holdResponse()
  await context.route('**/api/v1/content/documents/categories', async (route) => { await catalogResponse.wait; return fulfill(route, catalog) })
  const queries: string[] = []
  await context.route(/\/api\/v1\/content\/documents(?:\?.*)?$/, async (route) => {
    await catalogResponse.wait
    const keyword = new URL(route.request().url()).searchParams.get('keyword') ?? ''
    queries.push(keyword)
    return fulfill(route, list(examples.filter(document => `${document.title}${document.summary}`.includes(keyword))))
  })
  await context.route('**/api/v1/content/documents/account', async (route) => { await documentResponse.wait; return fulfill(route, guide) })
  await login(page, context, '/docs', 'USER')
  try {
    await expect(page).toHaveURL(/\/docs$/)
    await expect(page.getByTestId('documentation-catalog-skeleton')).toBeVisible()
    await expect(page.getByRole('button', { name: '全部文档', exact: true })).toHaveCount(0)
    await expect(page.getByText('正在加载文档…', { exact: true })).toHaveCount(0)
    await expect(page.locator('.md3-toast')).toHaveCount(0, { timeout: 7000 })
    await page.screenshot({ path: info.outputPath('documentation-catalog-loading.png'), scale: 'css' })
  } finally { catalogResponse.release() }
  await expect(page.getByTestId('documentation-entry')).toHaveCount(10)
  await expect(page.getByRole('button', { name: '全部文档', exact: true })).toBeVisible()
  await expect(page.getByTestId('documentation-catalog-skeleton')).toHaveCount(0)
  await expect(page.locator('.md3-toast')).toHaveCount(0, { timeout: 7000 })
  await page.screenshot({ path: info.outputPath('documentation-index.png'), scale: 'css' })
  await page.getByTestId('documentation-search').fill('不存在')
  await page.getByTestId('documentation-search').press('Enter')
  await expect(page.getByText('没有找到相关文档', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: '全部文档', exact: true })).toBeVisible()
  await page.getByTestId('documentation-search').fill('账号')
  await page.getByTestId('documentation-search').press('Enter')
  await expect.poll(() => queries.at(-1)).toBe('账号')
  await page.getByTestId('documentation-entry').click()
  try {
    await expect(page).toHaveURL(/\/docs\/account$/)
    await expect(page.getByTestId('documentation-reader-skeleton')).toBeVisible()
    await expect(page.getByTestId('documentation-reader')).toHaveCount(0)
    await page.screenshot({ path: info.outputPath('documentation-reader-loading.png'), scale: 'css' })
  } finally { documentResponse.release() }
  const reader = page.getByTestId('documentation-reader')
  await expect(reader.getByRole('heading', { level: 1 })).toHaveText('注册与登录')
  await expect(reader.locator('#document-section-2')).toHaveText('登录站点')
  await expect.poll(() => reader.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
  await page.screenshot({ path: info.outputPath('documentation-reader.png'), scale: 'css' })
})

test('staff create a draft, publish it, and retain the server-generated identity', async ({ page, context }, info) => {
  let saved = { ...guide, title: '新文档', slug: 'new-guide', status: 'DRAFT', version: 0 }
  const mutations: Array<{ method: string, body: Record<string, unknown> }> = []
  const editorResponse = holdResponse()
  await context.route('**/api/v1/content/documents/categories', async (route) => { await editorResponse.wait; return fulfill(route, [category]) })
  await context.route('**/api/v1/admin/content/documents', (route) => {
    mutations.push({ method: route.request().method(), body: route.request().postDataJSON() })
    saved = { ...saved, ...route.request().postDataJSON() }
    return fulfill(route, saved)
  })
  await context.route(`**/api/v1/admin/content/documents/${guide.id}`, (route) => {
    mutations.push({ method: route.request().method(), body: route.request().postDataJSON() })
    saved = { ...saved, ...route.request().postDataJSON(), version: saved.version + 1 }
    return fulfill(route, saved)
  })
  await login(page, context, '/admin/content/documents/new')
  try {
    await expect(page.getByTestId('documentation-editor-skeleton')).toBeVisible()
    await expect(page.getByTestId('document-save')).toHaveCount(0)
    await expect(page.locator('.md3-toast')).toHaveCount(0, { timeout: 7000 })
    await page.screenshot({ path: info.outputPath('documentation-editor-loading.png'), scale: 'css' })
  } finally { editorResponse.release() }
  await page.getByTestId('document-title-input').locator('input').fill('新文档')
  await page.getByTestId('document-slug-input').locator('input').fill('new-guide')
  const editor = page.getByTestId('document-body').locator('[contenteditable="true"]')
  await editor.fill('说明正文')
  await page.getByTestId('document-save').click()
  await expect.poll(() => mutations.length).toBe(1)
  await expect(page.getByTestId('document-slug-input').locator('input')).toBeDisabled()
  await page.getByTestId('document-status-input').click()
  await page.getByRole('option', { name: '已发布', exact: true }).click()
  await page.getByTestId('document-save').click()
  await expect.poll(() => mutations.length).toBe(2)
  expect(mutations[0]?.method).toBe('POST')
  expect(mutations[1]).toMatchObject({ method: 'PUT', body: { version: 0, status: 'PUBLISHED' } })
  expect(saved.bodyHtml).toContain('说明正文')
  const surface = page.getByTestId('documentation-editor')
  expect(await surface.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true)
  await page.screenshot({ path: info.outputPath('documentation-editor.png'), scale: 'css' })
})

test('staff maintain categories alongside the document catalog', async ({ page, context }, info) => {
  if (!info.project.name.includes('mobile')) await page.setViewportSize({ width: 1600, height: 960 })
  const categories = [...catalog]
  const catalogResponse = holdResponse()
  await context.route('**/api/v1/content/documents/categories', async (route) => { await catalogResponse.wait; return fulfill(route, categories) })
  await context.route(/\/api\/v1\/admin\/content\/documents(?:\?.*)?$/, async (route) => {
    await catalogResponse.wait
    const filtered = new URL(route.request().url()).searchParams.has('categoryId')
    return fulfill(route, list(filtered ? [] : examples))
  })
  await context.route('**/api/v1/admin/content/documents/categories', (route) => {
    const added = { ...route.request().postDataJSON(), id: '5', version: 0 }
    categories.push(added)
    return fulfill(route, added)
  })
  await login(page, context, '/admin/content/documents')
  const manager = page.getByTestId('documentation-manager')
  try {
    await expect(page.getByTestId('documentation-manager-skeleton')).toBeVisible()
    await expect(manager).toHaveAttribute('aria-busy', 'true')
    await expect(page.getByTestId('documentation-toolbar')).toHaveCount(0)
    await expect(page.locator('.md3-toast')).toHaveCount(0, { timeout: 7000 })
    await page.screenshot({ path: info.outputPath('documentation-manager-loading.png'), scale: 'css' })
  } finally { catalogResponse.release() }
  await expect(manager).toContainText('注册与登录')
  await expect(page.getByTestId('documentation-manager-skeleton')).toHaveCount(0)
  await page.getByTestId('documentation-toolbar-tab-4').click()
  await expect(manager.getByText('没有找到相关文档', { exact: true })).toBeVisible()
  await expect(page.getByTestId('documentation-toolbar-tab-')).toBeVisible()
  await page.getByTestId('documentation-toolbar-tab-').click()
  await expect(manager).toContainText('注册与登录')
  await expect(page.locator('.md3-toast')).toHaveCount(0, { timeout: 7000 })
  await page.screenshot({ path: info.outputPath('documentation-manager.png'), scale: 'css' })
  async function openAdminDocSubmenu(targetPath: string) {
    const desktop = page.getByTestId('desktop-sidebar-region')
    const nav = (await desktop.isVisible())
      ? desktop
      : await (async () => {
          const drawer = page.getByTestId('mobile-sidebar-drawer')
          if ((await drawer.getAttribute('data-open')) !== 'true') await page.getByTestId('topbar-mobile-menu').click()
          return drawer
        })()
    const toggle = nav.locator('[data-nav-toggle="admin-documentation"]')
    if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click()
    await nav.locator(`a[href="${targetPath}"]`).last().click()
  }
  await openAdminDocSubmenu('/admin/content/document-categories')
  await expect(page).toHaveURL(/\/admin\/content\/document-categories$/)
  await page.getByTestId('document-category-new').click()
  await page.getByTestId('document-category-title').fill('资源管理')
  await page.getByTestId('document-category-slug').fill('resources')
  await page.getByTestId('document-category-save').click()
  await expect(page.getByTestId('document-category-title')).toHaveCount(0)
  await expect(page.getByTestId('admin-document-categories-table')).toContainText('资源管理')
  await openAdminDocSubmenu('/admin/content/documents')
  await expect(manager).toContainText('资源管理')
  expect(categories.at(-1)?.slug).toBe('resources')
})

test('failed catalog loads leave the skeleton and can retry without blocking navigation', async ({ page, context }, info) => {
  if (!info.project.name.includes('mobile')) await page.setViewportSize({ width: 1600, height: 960 })
  const initial = holdResponse()
  const retry = holdResponse()
  let retrying = false
  let hasDocuments = false
  await context.route('**/api/v1/content/documents/categories', route => fulfill(route, catalog))
  await context.route(/\/api\/v1\/content\/documents(?:\?.*)?$/, async (route) => {
    await (retrying ? retry.wait : initial.wait)
    return retrying ? fulfill(route, list(hasDocuments ? [guide] : [])) : route.fulfill({ status: 503, contentType: 'application/problem+json', json: apiProblem(503, 'api.unavailable', 'Unavailable') })
  })
  await login(page, context, '/docs', 'USER')
  try { await expect(page.getByTestId('documentation-catalog-skeleton')).toBeVisible() } finally { initial.release() }
  await expect(page.getByTestId('documentation-catalog-skeleton')).toHaveCount(0)
  const failure = page.getByTestId('documentation-load-error')
  await expect(failure.getByRole('heading')).toHaveText('文档加载失败')
  await expect(page.getByRole('button', { name: '全部文档', exact: true })).toHaveCount(0)
  const retryButton = failure.getByRole('button', { name: '重试', exact: true })
  await expect(retryButton).toBeVisible()
  await expect(page.locator('.md3-toast')).toHaveCount(0, { timeout: 7000 })
  await page.screenshot({ path: info.outputPath('documentation-error.png'), scale: 'css' })
  await page.evaluate(() => document.documentElement.classList.add('dark'))
  await page.screenshot({ path: info.outputPath('documentation-error-dark.png'), scale: 'css' })
  retrying = true
  await retryButton.click()
  try { await expect(page.getByTestId('documentation-catalog-skeleton')).toBeVisible() } finally { retry.release() }
  await expect(page.getByText('没有找到相关文档', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: '全部文档', exact: true })).toHaveCount(0)
  hasDocuments = true
  await page.getByTestId('documentation-search').fill('账号')
  await page.getByTestId('documentation-search').press('Enter')
  await expect(page.getByTestId('documentation-entry')).toHaveCount(1)
  await expect(page.getByRole('button', { name: '全部文档', exact: true })).toBeVisible()
  await expect(page.getByTestId('documentation-catalog-skeleton')).toHaveCount(0)
})
