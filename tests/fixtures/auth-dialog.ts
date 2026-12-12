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

/** 访问目标路由并在水合完成后确保登录弹窗处于打开状态。 */
export async function gotoWithLoginDialog(page: Page, target = '/'): Promise<void> {
  await page.goto(target)
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await openLoginDialog(page)
}
