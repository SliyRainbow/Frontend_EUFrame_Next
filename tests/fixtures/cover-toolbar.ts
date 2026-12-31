import { expect, type Locator } from '@playwright/test'

export async function expectCoverToolbarLayout(tags: Locator) {
  await expect.poll(() => tags.evaluate((element) => {
    const toolbar = element.closest('.content-cover-toolbar')!
    const action = toolbar.querySelector<HTMLElement>('.ui-carousel-action')!
    const first = element.querySelector<HTMLElement>('a')!
    const bounds = toolbar.getBoundingClientRect()
    const button = action.getBoundingClientRect()
    const tagBounds = element.getBoundingClientRect()
    const fullWidth = Math.abs(tagBounds.left - bounds.left) <= 1 && Math.abs(tagBounds.right - bounds.right) <= 1
    if (!button.width || !button.height) return fullWidth && Math.abs(tagBounds.top - bounds.top) <= 1
    if (element.getAttribute('data-expanded') === 'true') {
      return fullWidth && Math.abs(button.right - bounds.right) <= 1 && button.bottom <= tagBounds.top
        && [...element.querySelectorAll('a, button')].every((tag) => {
          const rect = tag.getBoundingClientRect()
          return rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1 && rect.top >= button.bottom
        })
    }
    const firstTag = first.getBoundingClientRect()
    const style = getComputedStyle(first)
    const firstLineCenter = firstTag.top + Number.parseFloat(style.paddingTop) + Number.parseFloat(style.lineHeight) / 2
    return button.width > 0 && Math.abs(button.right - bounds.right) <= 1
      && Math.abs(firstLineCenter - button.top - button.height / 2) <= 1
      && tagBounds.right <= button.left + 1
      && [...element.querySelectorAll('a, button')].every((tag) => {
        const rect = tag.getBoundingClientRect()
        return rect.left >= bounds.left - 1 && rect.right <= button.left + 1
      })
  })).toBe(true)
}
