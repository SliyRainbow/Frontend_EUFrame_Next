import { describe, expect, it, vi } from 'vitest'
import { extractMusicPalette, fallbackMusicPalette, hashMusicSeed, musicPaletteStyle, paletteFromRgb, resetMusicPaletteCache, shouldApplyMusicPalette } from '../../app/composables/ui/useMusicPalette'

function extractionHarness(pixels: number[], options: { fail?: boolean } = {}) {
  let imageCount = 0
  const images: Array<Record<string, unknown>> = []
  const createImage = () => {
    imageCount += 1
    let source = ''
    const image: Record<string, unknown> = { crossOrigin: null, onload: null, onerror: null }
    Object.defineProperty(image, 'src', {
      get: () => source,
      set: (value) => {
        source = value
        queueMicrotask(() => {
          const handler = options.fail ? image.onerror : image.onload
          if (typeof handler === 'function') handler()
        })
      }
    })
    images.push(image)
    return image as unknown as HTMLImageElement
  }
  const context = { drawImage: vi.fn(), getImageData: vi.fn(() => ({ data: new Uint8ClampedArray(pixels) })) }
  const createCanvas = () => ({ width: 0, height: 0, getContext: vi.fn(() => context) }) as unknown as HTMLCanvasElement
  return { createImage, createCanvas, images, context, imageCount: () => imageCount }
}

describe('music palette', () => {
  beforeEach(() => resetMusicPaletteCache())

  it('creates deterministic SSR-safe hash fallback palettes', () => {
    expect(hashMusicSeed('track-1')).toBe(hashMusicSeed('track-1'))
    expect(fallbackMusicPalette('track-1')).toEqual(fallbackMusicPalette('track-1'))
    expect(fallbackMusicPalette('track-1')).not.toEqual(fallbackMusicPalette('track-2'))
  })

  it('creates restrained mist palettes for saturated and neutral colors', () => {
    const saturated = paletteFromRgb({ r: 255, g: 0, b: 80 })
    const neutral = paletteFromRgb({ r: 128, g: 128, b: 128 })
    const parseSaturation = (value: string) => Number(value.match(/hsl\([^ ]+ ([\d.]+)%/)?.[1] ?? 0)
    expect(parseSaturation(saturated.bgStart)).toBeLessThanOrEqual(30)
    expect(parseSaturation(saturated.bgMiddle)).toBeLessThanOrEqual(30)
    expect(parseSaturation(saturated.accent)).toBeLessThanOrEqual(50)
    expect(parseSaturation(neutral.bgStart)).toBeLessThanOrEqual(8)
    expect(neutral.bgStart).toMatch(/^hsl\(222 /)
    expect(saturated).toEqual(expect.objectContaining({ bgMiddle: expect.any(String), accentSoft: expect.any(String), focusRing: expect.any(String), trackMuted: expect.any(String) }))
    expect(musicPaletteStyle(saturated)).toEqual(expect.objectContaining({ '--music-bg-middle': saturated.bgMiddle, '--music-accent-soft': saturated.accentSoft, '--music-focus-ring': saturated.focusRing }))
  })

  it('extracts a palette from opaque pixels and sets anonymous CORS for external HTTPS', async () => {
    const harness = extractionHarness([220, 40, 80, 255, 220, 40, 80, 255])
    const palette = await extractMusicPalette('https://cdn.example/cover.jpg', { ...harness, locationHref: 'https://app.example/music/1' })
    expect(palette?.accent).toMatch(/^hsl\(/)
    expect(harness.images[0]?.crossOrigin).toBe('anonymous')
    expect(harness.context.drawImage).toHaveBeenCalled()
  })

  it('fails silently when CORS image loading fails', async () => {
    const harness = extractionHarness([], { fail: true })
    await expect(extractMusicPalette('https://cdn.example/blocked.jpg', { ...harness, locationHref: 'https://app.example/' })).resolves.toBeNull()
  })

  it('ignores transparent pixels', async () => {
    const harness = extractionHarness([255, 0, 0, 0, 0, 120, 255, 255])
    const palette = await extractMusicPalette('/cover.png', { ...harness, locationHref: 'https://app.example/' })
    expect(palette?.bgStart).toMatch(/^hsl\(21[0-5] /)
  })

  it('deduplicates inflight work and caches successful extraction', async () => {
    const harness = extractionHarness([30, 170, 90, 255])
    const dependencies = { ...harness, locationHref: 'https://app.example/' }
    const [first, second] = await Promise.all([
      extractMusicPalette('/cached.jpg', dependencies),
      extractMusicPalette('/cached.jpg', dependencies)
    ])
    const third = await extractMusicPalette('/cached.jpg', dependencies)
    expect(first).toEqual(second)
    expect(third).toEqual(first)
    expect(harness.imageCount()).toBe(1)
  })

  it('rejects stale extraction results after the cover URL changes', () => {
    expect(shouldApplyMusicPalette(1, '/old.jpg', 2, '/new.jpg')).toBe(false)
    expect(shouldApplyMusicPalette(2, '/new.jpg', 2, '/new.jpg')).toBe(true)
  })

  it('does not attempt extraction for insecure cross-origin URLs', async () => {
    const harness = extractionHarness([30, 170, 90, 255])
    await expect(extractMusicPalette('http://cdn.example/cover.jpg', { ...harness, locationHref: 'https://app.example/' })).resolves.toBeNull()
    expect(harness.imageCount()).toBe(0)
  })
})
