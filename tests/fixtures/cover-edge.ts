import type { Locator, Page } from '@playwright/test'

/** With a white cover and dark caption, edge pixels must blend into the page
 *  background without becoming brighter than either neighbouring surface. */
export async function coverEdgeBrightnessExcess(page: Page, frame: Locator, path: string, polarity: 'bright' | 'dark' = 'bright'): Promise<number> {
  const screenshot = await frame.screenshot({ path, animations: 'disabled' })
  return page.evaluate(async ({ bytes, polarity }) => {
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }))
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
    const context = canvas.getContext('2d')!
    context.drawImage(bitmap, 0, 0)
    const { width, height } = canvas
    const pixels = context.getImageData(0, 0, width, height).data
    const strip = Math.floor(12 * devicePixelRatio)
    let maximum = 0
    for (let y = height - strip; y < height - 1; y++) {
      const reference = (y * width + Math.floor(width / 2)) * 4
      const outside = (y * width + width - 1) * 4
      for (let x = 0; x < width; x++) {
        const pixel = (y * width + x) * 4
        for (let channel = 0; channel < 3; channel++) {
          const excess = polarity === 'bright'
            ? pixels[pixel + channel]! - Math.max(pixels[reference + channel]!, pixels[outside + channel]!)
            : Math.min(pixels[reference + channel]!, pixels[outside + channel]!) - pixels[pixel + channel]!
          maximum = Math.max(maximum, excess)
        }
      }
    }
    bitmap.close()
    return maximum
  }, { bytes: [...screenshot], polarity })
}
