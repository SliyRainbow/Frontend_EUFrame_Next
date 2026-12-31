import { expect, type Locator, type Page } from '@playwright/test'

export async function tapVisiblePreview(preview: Locator, viewport: Locator) {
  await viewport.scrollIntoViewIfNeeded()
  const card = (await preview.boundingBox())!
  const bounds = (await viewport.boundingBox())!
  const left = Math.max(card.x, bounds.x)
  const right = Math.min(card.x + card.width, bounds.x + bounds.width)
  const top = Math.max(card.y, bounds.y)
  const bottom = Math.min(card.y + card.height, bounds.y + bounds.height)
  expect(right - left).toBeGreaterThan(4)
  await preview.tap({ position: { x: (left + right) / 2 - card.x, y: (top + bottom) / 2 - card.y } })
}

export async function expectCarouselControls(root: Locator) {
  const controls = root.locator('.ui-carousel-pagination')
  if ((await root.boundingBox())!.width < 640 && !await controls.evaluate(element => element.parentElement!.matches(':focus-within'))) {
    const wrapper = controls.locator('..')
    await expect(wrapper).toHaveCSS('clip-path', 'inset(50%)')
    expect((await wrapper.boundingBox())!.height).toBe(1)
    return
  }
  await expect(controls).toBeVisible()
  expect(await controls.evaluate((element) => {
    const buttons = [...element.querySelectorAll<HTMLButtonElement>(':scope > button')]
    const items = element.querySelector<HTMLElement>('.ui-carousel-pagination__items')
    const dots = [...(items?.querySelectorAll<HTMLButtonElement>('button') ?? [])]
    if (buttons.length !== 2 || (items && dots.length < 2)) return false
    const previous = buttons[0]!.getBoundingClientRect()
    const next = buttons[1]!.getBoundingClientRect()
    const bounds = element.getBoundingClientRect()
    const indicators = items?.getBoundingClientRect()
    return (indicators ? previous.right <= indicators.left && next.left >= indicators.right : previous.right <= next.left)
      && Math.abs(previous.top + previous.height / 2 - next.top - next.height / 2) <= 1
      && (!items || items.scrollWidth <= items.clientWidth + 1)
      && [...buttons, ...dots].every((button) => {
        const rect = button.getBoundingClientRect()
        return rect.width >= 24 && rect.height >= 40 && rect.left >= bounds.left && rect.right <= bounds.right + 1
      })
  })).toBe(true)
}

export async function swipeCarousel(page: Page, root: Locator, direction: -1 | 1, surface = root.locator('.ui-carousel-swipe'), maximumDistance = 100, verticalShare = 0.5) {
  await surface.scrollIntoViewIfNeeded()
  const bounds = (await surface.boundingBox())!
  const x = bounds.x + bounds.width / 2
  const y = bounds.y + bounds.height * verticalShare
  const travel = Math.min(maximumDistance, bounds.width * 0.6)
  const client = await page.context().newCDPSession(page)
  const emulateTouch = await page.evaluate(() => navigator.maxTouchPoints === 0)
  const url = page.url()
  try {
    if (emulateTouch) await client.send('Emulation.setTouchEmulationEnabled', { enabled: true })
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x + direction * travel / 2, y }] })
    for (const share of [0.25, 0.5, 0.75, 1]) {
      await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + direction * travel * (0.5 - share), y }] })
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect(page).toHaveURL(url)
  } finally {
    if (emulateTouch) await client.send('Emulation.setTouchEmulationEnabled', { enabled: false })
    await client.detach()
  }
}

export async function selectCarouselItem(page: Page, root: Locator, index: number) {
  const selectors = root.locator('.ui-carousel-pagination__button, [data-game-choice], .video-feature-carousel__thumbnail[aria-pressed], [data-testid="literature-carousel-choice"]')
  const desktop = (await root.boundingBox())!.width >= 640
  if (desktop && await selectors.nth(index).isVisible()) { await selectors.nth(index).click(); return }
  const count = await selectors.count()
  const active = await selectors.evaluateAll(buttons => buttons.findIndex(button => button.getAttribute('aria-pressed') === 'true'))
  const distance = (index - active + count) % count
  const direction = distance <= count / 2 ? 1 : -1
  for (let step = 0; step < Math.min(distance, count - distance); step++) {
    if (desktop) await root.locator('.ui-carousel-pagination > button').nth(direction === 1 ? 1 : 0).click()
    else await swipeCarousel(page, root, direction)
  }
  await expect(selectors.nth(index)).toHaveAttribute('aria-pressed', 'true')
}
