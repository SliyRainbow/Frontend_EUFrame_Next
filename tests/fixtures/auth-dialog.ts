import { expect, type Page } from '@playwright/test'

/** 解析当前视口下的桌面侧栏或移动端抽屉容器，用于点击全局用户菜单。 */
async function navigationRegion(page: Page) {
  const desktop = page.getByTestId('desktop-sidebar-region')
  if (await desktop.isVisible()) return desktop
  const drawer = page.getByTestId('mobile-sidebar-drawer')
  if (await drawer.getAttribute('data-open') !== 'true') {
    await page.getByTestId('topbar-mobile-menu').click()
  }
  return drawer
}

/** 通过全站统一认证弹窗进入登录态表单；若受保护路由已自动唤起弹窗则直接复用。 */
export async function openLoginDialog(page: Page): Promise<void> {
  const dialog = page.getByTestId('auth-dialog')
  if (await dialog.isVisible().catch(() => false)) return

  await (await navigationRegion(page)).getByTestId('user-menu-trigger').click()
  await page.getByTestId('user-menu-login').click()
  await expect(dialog).toBeVisible()
}

/** 通过统一认证弹窗查询参数进入登录态表单，避免在认证完成前提前以游客态请求目标路由。 */
export async function gotoWithLoginDialog(page: Page, target = '/'): Promise<void> {
  const entry = target === '/' ? '/?auth=login' : `/?auth=login&redirect=${encodeURIComponent(target)}`
  await page.goto(entry)
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  const dialog = page.getByTestId('auth-dialog')
  const openedByQuery = await dialog.waitFor({ state: 'visible', timeout: 3000 }).then(() => true).catch(() => false)
  if (!openedByQuery) {
    await openLoginDialog(page)
  }
}
