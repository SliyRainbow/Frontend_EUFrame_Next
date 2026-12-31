import { apiProblem } from '../fixtures/api-problem'
import { expect, test, type Locator, type Route } from '@playwright/test'

test.use({ locale: 'zh-CN' })

const avatar = '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><rect width="48" height="48" fill="#766293"/><circle cx="24" cy="20" r="13" fill="#ebd7ae"/></svg>'
const owner = { id: '42', nickname: '用户列表展示', avatar: null, bio: '主页用户', level: 4 }
const people = Array.from({ length: 21 }, (_, index) => ({
  id: String(43 + index),
  nickname: index === 0 ? '名字很长的用户LongNicknameWithoutWordBreaks' : `用户 ${index + 1}`,
  avatar: index === 0 ? '/user-card-avatar.svg' : index === 2 ? '/user-card-broken.png' : null,
  bio: index === 0 ? '这是一段较长的用户简介，搜索、关注和粉丝列表应使用同一套字号与两行省略样式。' : '',
  level: index % 6 + 1
}))
const fulfill = (route: Route, data: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify({ data }) })
const result = (users: typeof people, page = 1) => ({ content: users.slice((page - 1) * 20, page * 20),
  number: page - 1, size: 20, totalElements: users.length, totalPages: Math.ceil(users.length / 20), first: page === 1, last: page * 20 >= users.length })

async function appearance(card: Locator) {
  return card.evaluate((element) => {
    const css = getComputedStyle(element)
    const avatar = element.querySelector('[data-testid="user-card-avatar"]')!
    const name = element.querySelector('[data-testid="user-card-nickname"]')!
    const bio = element.querySelector('[data-testid="user-card-bio"]')!
    const nameCss = getComputedStyle(name)
    const bioCss = getComputedStyle(bio)
    return { background: css.backgroundColor, color: css.color, padding: css.padding, gap: css.gap,
      radius: css.borderRadius, border: css.border, avatarSize: avatar.getBoundingClientRect().width,
      nameSize: nameCss.fontSize, nameWeight: nameCss.fontWeight, bioSize: bioCss.fontSize, bioColor: bioCss.color }
  })
}

for (const viewport of [{ name: 'narrow', desktop: 1024, mobile: 320 }, { name: 'wide', desktop: 1440, mobile: 412 }]) {
  for (const theme of ['light', 'dark'] as const) {
    test(`user cards share styling, fallbacks, navigation and pagination (${viewport.name}, ${theme})`, async ({ page }, info) => {
      const width = info.project.name.includes('mobile') ? viewport.mobile : viewport.desktop
      await page.setViewportSize({ width, height: 1000 })
      await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: theme })
      const errors: string[] = []
      page.on('pageerror', error => errors.push(error.message))
      await page.route('**/api/v1/me/profile', route => route.fulfill({ status: 401, contentType: 'application/problem+json', json: apiProblem(401, 'api.authentication_required') }))
      await page.route('**/api/v1/system/settings', route => fulfill(route, {}))
      await page.route('**/api/v1/content/taxonomy**', route => fulfill(route, { terms: [] }))
      await page.route('**/user-card-avatar.svg', route => route.fulfill({ contentType: 'image/svg+xml', body: avatar }))
      await page.route('**/user-card-broken.png', route => route.fulfill({ status: 404 }))
      await page.route('**/api/v1/search/result?**', route => fulfill(route, result([owner, ...people.slice(0, 3)])))
      await page.route(/\/api\/v1\/users\/(42|43)$/, (route) => {
        const person = route.request().url().endsWith('/42') ? owner : people[0]!
        return fulfill(route, { ...person, role: 'USER', followingCount: 9, followerCount: 21, followingListVisible: true, followerListVisible: true, standing: 'ACTIVE' })
      })
      await page.route('**/api/v1/content/authors/*/articles?**', route => fulfill(route, result([])))
      let release = () => {}
      let holdFollowing = false
      await page.route('**/api/v1/users/42/following?**', async (route) => {
        if (holdFollowing) await new Promise<void>((resolve) => { release = resolve })
        await fulfill(route, result(people.slice(0, 9)))
      })
      await page.route('**/api/v1/users/42/followers?**', route => fulfill(route, result(people, Number(new URL(route.request().url()).searchParams.get('page')))))
      await page.goto('/search?q=users&tab=user', { waitUntil: 'domcontentloaded' })
      const searchCard = page.getByTestId('user-card').filter({ has: page.getByTestId('user-card-nickname').filter({ hasText: people[0]!.nickname }) })
      await expect(searchCard).toBeVisible()
      const expectedAppearance = await appearance(searchCard)
      await searchCard.screenshot({ path: info.outputPath(`search-${width}-${theme}.png`), scale: 'css' })
      await page.getByTestId('user-card').filter({ hasText: owner.nickname }).click()
      await expect(page.getByTestId('user-home-tab-following')).toContainText('9')
      await expect(page.getByTestId('user-home-tab-followers')).toContainText('21')
      holdFollowing = true
      await page.getByTestId('user-home-tab-following').click()
      await expect(page.getByTestId('user-card-skeleton')).toHaveCount(6)
      holdFollowing = false
      release()
      const users = page.getByTestId('user-home-people')
      await expect(users.getByTestId('user-card')).toHaveCount(9)
      await expect(page.getByTestId('user-card-skeleton')).toHaveCount(0)
      for (const tab of ['following', 'followers']) {
        if (tab === 'followers') await page.getByTestId('user-home-tab-followers').click()
        await expect(users.getByTestId('user-card')).toHaveCount(tab === 'following' ? 9 : 20)
        const first = users.getByTestId('user-card').first()
        await expect(first.getByTestId('user-card-level')).toHaveText('Lv.1')
        await expect(users.getByTestId('user-card').nth(1).getByTestId('user-card-avatar-fallback')).toBeVisible()
        await expect(users.getByTestId('user-card').nth(1).getByTestId('user-card-bio')).not.toBeEmpty()
        await expect(users.getByTestId('user-card').nth(2).getByTestId('user-card-avatar-fallback')).toBeVisible()
        expect(await appearance(first)).toEqual(expectedAppearance)
        for (const card of await users.getByTestId('user-card').all()) {
          expect(await card.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
        }
        expect(await users.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true)
        await first.screenshot({ path: info.outputPath(`${tab}-${width}-${theme}.png`), scale: 'css' })
      }
      await page.getByTestId('user-home-load-more').click()
      await expect(users.getByTestId('user-card')).toHaveCount(21)
      await expect(page.getByTestId('user-home-load-more')).toHaveCount(0)
      const first = users.getByTestId('user-card').first()
      await first.focus()
      await first.press('Enter')
      await expect(page).toHaveURL(url => url.pathname === '/user/43')
      expect(errors).toEqual([])
    })
  }
}
