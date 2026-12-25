import { expect, test } from '@playwright/test'
import { apiProblem } from '../fixtures/api-problem'
import { gotoWithLoginDialog } from '../fixtures/auth-dialog'
import { mockAuthenticatedBackground } from '../fixtures/authenticated-background'

test.use({ locale: 'zh-CN' })

test('admin taxonomy, unified forum boards tree, growth level icon, MD3 selects and visual icon picker render cleanly on desktop and mobile', async ({ page }, info) => {
  await mockAuthenticatedBackground(page)
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' })
  const mobile = info.project.name.includes('mobile')
  await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1440, height: 920 })

  const consoleIssues: string[] = []
  page.on('pageerror', e => consoleIssues.push(`pageerror: ${e.message}`))
  page.on('console', (msg) => {
    const text = msg.text()
    if (msg.type() === 'error' || msg.type() === 'warning') {
      if (
        text.includes('Lit is in dev mode')
        || text.includes('<Suspense> is an experimental feature')
        || text.includes('Images loaded lazily')
        || text.includes('GL Driver Message')
        || /^Failed to load resource: the server responded with a status of (?:401|403|503)\b/.test(text)
      ) {
        return
      }
      consoleIssues.push(`${msg.type()}: ${text}`)
    }
  })

  let signedIn = false
  const admin = { id: '1', username: 'admin', nickname: '管理员', role: 'ADMIN', level: 6, experience: 1200 }
  const fulfill = (data: unknown) => ({ contentType: 'application/json', body: JSON.stringify({ data }) })

  await page.route('**/api/v1/me/profile', route =>
    signedIn
      ? route.fulfill(fulfill(admin))
      : route.fulfill({ status: 401, contentType: 'application/problem+json', json: apiProblem(401, 'api.authentication_required') })
  )
  await page.route('**/api/v1/auth/login', async (route) => {
    signedIn = true
    await page.context().addCookies([{ name: 'euframe_session_hint', value: '1', url: new URL(route.request().url()).origin }])
    return route.fulfill(fulfill(admin))
  })
  await page.route('**/api/v1/system/settings', route => route.fulfill(fulfill({})))
  await page.route('**/api/v1/content/documents**', route => route.fulfill(fulfill({ items: [], categories: [] })))
  await page.route('**/api/v1/admin/content', route => route.fulfill(fulfill({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 20 })))
  await page.route('**/api/v1/admin/content?**', route => route.fulfill(fulfill({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 20 })))

  // 1. 作品分类（含自定义图标）
  const taxonomyTerms = [
    {
      id: '101',
      articleType: 'VIDEO',
      key: 'animation',
      nameZh: '同人动画',
      nameEn: 'Animation',
      icon: 'i-lucide-film',
      description: '完整帧动画与短片',
      parentId: null,
      active: true,
      position: 10
    },
    {
      id: '102',
      articleType: 'GALLERY',
      key: 'illustrations',
      nameZh: '单幅插画',
      nameEn: 'Illustrations',
      icon: 'i-lucide-palette',
      description: null,
      parentId: null,
      active: true,
      position: 10
    }
  ]
  await page.route('**/api/v1/admin/content/taxonomy**', route => route.fulfill(fulfill({ terms: taxonomyTerms })))
  await page.route('**/api/v1/content/taxonomy**', route => route.fulfill(fulfill({ terms: taxonomyTerms })))

  // 2. 论坛版块与版块分类（一体式折叠树表）
  const forumCategories = [
    { id: '10', slug: 'plaza', name: '社区广场', sort: 10, boardCount: 2 },
    { id: '20', slug: 'creative', name: '创作工坊', sort: 20, boardCount: 1 }
  ]
  const forumBoards = [
    {
      id: '201',
      slug: 'tea-house',
      name: '小马茶话会',
      description: '日常闲聊与见闻分享',
      icon: 'i-lucide-coffee',
      sort: 10,
      status: 'ACTIVE',
      categoryId: '10',
      categoryName: '社区广场',
      viewAccess: 'PUBLIC',
      postAccess: 'SIGNIN',
      topicCount: 128,
      replyCount: 640,
      followCount: 42
    },
    {
      id: '202',
      slug: 'notice',
      name: '站务公告栏',
      description: '版规更新与活动速报',
      icon: 'i-lucide-megaphone',
      sort: 20,
      status: 'ACTIVE',
      categoryId: '10',
      categoryName: '社区广场',
      viewAccess: 'PUBLIC',
      postAccess: 'MODERATOR',
      topicCount: 16,
      replyCount: 84,
      followCount: 95
    },
    {
      id: '203',
      slug: 'art-workshop',
      name: '画师与写手互助',
      description: '企划招募、草稿点评与技法交流',
      icon: 'i-lucide-brush',
      sort: 10,
      status: 'ACTIVE',
      categoryId: '20',
      categoryName: '创作工坊',
      viewAccess: 'PUBLIC',
      postAccess: 'SIGNIN',
      topicCount: 54,
      replyCount: 210,
      followCount: 31
    }
  ]
  await page.route('**/api/v1/admin/forum/categories**', route => route.fulfill(fulfill(forumCategories)))
  await page.route('**/api/v1/admin/forum/boards**', route => route.fulfill(fulfill(forumBoards)))
  await page.route('**/api/v1/forum/boards**', route => route.fulfill(fulfill([])))

  // 3. 成长体系
  await page.route('**/api/v1/admin/growth/levels**', route => route.fulfill(fulfill([
    { id: 1, level: 1, minExp: 0, name: '初来乍到', icon: '', privileges: '基础发帖与互动' },
    { id: 2, level: 2, minExp: 200, name: '小马居民', icon: '', privileges: '解锁签名与投票发起' },
    { id: 3, level: 3, minExp: 800, name: '云中城常客', icon: '', privileges: '解锁高清附件直传' }
  ])))
  await page.route('**/api/v1/admin/growth/tasks**', route => route.fulfill(fulfill([
    { id: 1, taskCode: 'DAILY_POST', name: '每日发帖或回帖', description: '参与社区友善讨论', expReward: 15, pointsReward: 5, dailyLimit: 2, type: 'DAILY', isActive: true }
  ])))
  await page.route('**/api/v1/admin/growth/signin**', route => route.fulfill(fulfill([
    { id: 1, dayNumber: 1, rewardPoints: 5, rewardExp: 10, extraReward: '', isCycleEnd: false }
  ])))

  // 登录进入管理端「作品分类」
  await gotoWithLoginDialog(page, '/admin/content/taxonomy')
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await page.getByTestId('auth-login-account').fill('admin')
  await page.getByTestId('auth-login-password').fill('Password1234')
  await page.getByTestId('auth-login-submit').click()
  await expect(page).toHaveURL(/\/admin\/content\/taxonomy$/)
  await expect(page.getByTestId('admin-taxonomy')).toBeVisible()

  // 工具栏去冗余核验：不存在右上角数量胶囊和手动刷新按钮
  await expect(page.locator('.admin-list-toolbar__count')).toHaveCount(0)
  await expect(page.locator('.admin-list-toolbar__refresh')).toHaveCount(0)
  await expect(page.getByTestId('admin-taxonomy-term-row-101')).toContainText('同人动画')
  await page.screenshot({ path: info.outputPath('01-taxonomy-tree.png'), animations: 'disabled', scale: 'css' })

  // 打开作品分类新增弹窗，展开可视化图标选择器
  await page.getByTestId('admin-taxonomy-add-under-partition-VIDEO').click()
  const taxonomyDialog = page.getByTestId('admin-taxonomy-term-dialog')
  await expect(taxonomyDialog).toBeVisible()
  await taxonomyDialog.getByTestId('admin-taxonomy-term-icon-trigger').click()
  await expect(taxonomyDialog.getByTestId('admin-taxonomy-term-icon-panel')).toBeVisible()
  await page.screenshot({ path: info.outputPath('02-taxonomy-icon-picker.png'), animations: 'disabled', scale: 'css' })
  await taxonomyDialog.getByTestId('admin-taxonomy-term-icon-option-i-lucide-clapperboard').click()
  await expect(taxonomyDialog.getByTestId('admin-taxonomy-term-icon-label')).toContainText('场记板')
  await page.keyboard.press('Escape')
  await expect(taxonomyDialog).toBeHidden()

  // 通过客户端导航进入「论坛版块」（验证版块分类独立菜单已移除、一体式树表正常渲染）
  const adminShell = page.locator('[data-testid="app-shell"][data-layout-scope="admin"]')
  if (mobile) {
    await adminShell.getByTestId('topbar-mobile-menu').click()
    const drawer = adminShell.getByTestId('mobile-sidebar-drawer')
    await expect(drawer.locator('[data-nav-key="admin-forum-board-categories"]')).toHaveCount(0)
    await drawer.locator('[data-nav-toggle="admin-forum"]').click()
    await drawer.locator('[data-nav-key="admin-forum-boards"]').click()
  } else {
    const sidebar = adminShell.getByTestId('desktop-sidebar-region')
    await expect(sidebar.locator('[data-nav-key="admin-forum-board-categories"]')).toHaveCount(0)
    await sidebar.locator('[data-nav-toggle="admin-forum"]').click()
    await sidebar.locator('[data-nav-key="admin-forum-boards"]').click()
  }
  await expect(page).toHaveURL(/\/admin\/forum\/boards$/)
  await expect(page.getByTestId('admin-forum-boards-page')).toBeVisible()
  await expect(page.getByTestId('admin-forum-category-row-10')).toContainText('社区广场')
  await expect(page.getByTestId('admin-forum-board-row-201')).toContainText('小马茶话会')
  await expect(page.locator('.admin-list-toolbar__count')).toHaveCount(0)
  await expect(page.locator('.admin-list-toolbar__refresh')).toHaveCount(0)
  expect(
    await page.getByTestId('admin-forum-boards-table').evaluate(el => el.scrollWidth <= el.clientWidth + 1)
  ).toBe(true)
  await page.screenshot({ path: info.outputPath('03-forum-boards-tree.png'), animations: 'disabled', scale: 'css' })

  // 打开新建版块弹窗，点击 MD3 <md-outlined-select>「发帖权限」下拉菜单核验深色模式浮层样式
  await page.getByTestId('admin-forum-board-create').click()
  const boardDialog = page.getByTestId('admin-forum-board-dialog')
  await expect(boardDialog).toBeVisible()
  const postAccessSelect = boardDialog.getByTestId('admin-forum-board-post-access')
  await postAccessSelect.scrollIntoViewIfNeeded()
  await postAccessSelect.click()
  const moderatorOption = postAccessSelect.locator('md-select-option').filter({ hasText: '仅版主发帖' })
  await expect(moderatorOption).toBeVisible()
  await page.screenshot({ path: info.outputPath('04-forum-board-md3-select.png'), animations: 'disabled', scale: 'css' })
  await moderatorOption.click()
  await boardDialog.getByRole('button', { name: '取消' }).click()
  await expect(boardDialog).toBeHidden()

  // 进入「成长体系」核验新等级阶梯图标与无冗余工具栏
  if (mobile) {
    await adminShell.getByTestId('topbar-mobile-menu').click()
    const drawer = adminShell.getByTestId('mobile-sidebar-drawer')
    await drawer.locator('[data-nav-toggle="admin-platform-incentives"]').click()
    await drawer.locator('[data-nav-key="admin-growth"]').click()
  } else {
    const sidebar = adminShell.getByTestId('desktop-sidebar-region')
    await sidebar.locator('[data-nav-toggle="admin-platform-incentives"]').click()
    await sidebar.locator('[data-nav-key="admin-growth"]').click()
  }
  await expect(page).toHaveURL(/\/admin\/operations\/growth$/)
  await expect(page.getByTestId('admin-growth-page')).toBeVisible()
  await expect(page.locator('.admin-list-toolbar__count')).toHaveCount(0)
  await expect(page.locator('.admin-list-toolbar__refresh')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
  await page.screenshot({ path: info.outputPath('05-growth-levels.png'), animations: 'disabled', scale: 'css' })

  expect(consoleIssues).toEqual([])
})
