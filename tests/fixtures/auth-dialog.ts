import { expect, type Page } from '@playwright/test'

/** 当前视口下的侧栏或移动端抽屉；两个入口都承载账号菜单。 */
async function navigationRegion(page: Page) {
  const desktop = page.getByTestId('desktop-sidebar-region')
  if (await desktop.isVisible()) return desktop
  const drawer = page.getByTestId('mobile-sidebar-drawer')
  if (await drawer.getAttribute('data-open') !== 'true') await page.getByTestId('topbar-mobile-menu').click()
  return drawer
}

/** 登录与注册一律通过全站唯一的认证弹窗完成，不再存在独立认证页面。 */
export async function openLoginDialog(page: Page): Promise<void> {
  const dialog = page.getByTestId('auth-dialog')
  if (await dialog.isVisible().catch(() => false)) return

  // 受保护路由会自动弹出登录弹窗；公开页面从账号菜单进入。
  await (await navigationRegion(page)).getByTestId('user-menu-trigger').click()
  await page.getByTestId('user-menu-login').click()
  await expect(dialog).toBeVisible()
}

export async function gotoWithLoginDialog(page: Page, target = '/'): Promise<void> {
  await page.goto(target)
  await expect(page.locator('html')).toHaveAttribute('data-euframe-hydrated', 'true')
  await openLoginDialog(page)
}
