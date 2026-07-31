import { computed, onMounted, ref, watch, type ComputedRef } from 'vue'

export interface MusicPalette {
  bgStart: string
  bgMiddle: string
  bgEnd: string
  accent: string
  accentSoft: string
  foreground: '#ffffff'
  muted: string
  focusRing: string
  trackMuted: string
}

export interface MusicPaletteOptions {
  seed: () => string
  coverUrl: () => string
  dominantColor?: () => string | null | undefined
}

interface Rgb { r: number; g: number; b: number }
interface ColorBucket { red: number; green: number; blue: number; weight: number }
interface ExtractDependencies {
  createImage?: () => HTMLImageElement
  createCanvas?: () => HTMLCanvasElement
  locationHref?: string
}

const CACHE_LIMIT = 48
const paletteCache = new Map<string, MusicPalette>()
const inflight = new Map<string, Promise<MusicPalette | null>>()

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

export function hashMusicSeed(seed: string): number {
  let hash = 2166136261
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

function rgbToHsl({ r, g, b }: Rgb) {
  const red = r / 255, green = g / 255, blue = b / 255
  const max = Math.max(red, green, blue), min = Math.min(red, green, blue)
  let hue = 0
  const lightness = (max + min) / 2
  const delta = max - min
  const saturation = delta === 0 ? 0 : delta / (1 - Math.abs(2 * lightness - 1))
  if (delta) {
    if (max === red) hue = 60 * (((green - blue) / delta) % 6)
    else if (max === green) hue = 60 * ((blue - red) / delta + 2)
    else hue = 60 * ((red - green) / delta + 4)
  }
  return { h: (hue + 360) % 360, s: saturation * 100, l: lightness * 100 }
}

function hslToRgb(h: number, s: number, l: number): Rgb {
  const saturation = s / 100, lightness = l / 100
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation
  const part = ((h % 360) + 360) % 360 / 60
  const x = chroma * (1 - Math.abs(part % 2 - 1))
  let red = 0, green = 0, blue = 0
  if (part < 1) [red, green] = [chroma, x]
  else if (part < 2) [red, green] = [x, chroma]
  else if (part < 3) [green, blue] = [chroma, x]
  else if (part < 4) [green, blue] = [x, chroma]
  else if (part < 5) [red, blue] = [x, chroma]
  else [red, blue] = [chroma, x]
  const match = lightness - chroma / 2
  return { r: (red + match) * 255, g: (green + match) * 255, b: (blue + match) * 255 }
}

function hueDistance(first: number, second: number) {
  const distance = Math.abs(first - second) % 360
  return Math.min(distance, 360 - distance)
}

function paletteFromColors(primaryRgb: Rgb, secondaryRgb?: Rgb): MusicPalette {
  const primary = rgbToHsl(primaryRgb)
  const secondary = secondaryRgb ? rgbToHsl(secondaryRgb) : null
  const neutral = primary.s < 8
  const hue = Math.round(neutral ? 222 : primary.h)
  const secondaryHue = secondary && secondary.s >= 8 && hueDistance(hue, secondary.h) <= 72
    ? Math.round(secondary.h)
    : (hue + (primary.l > 50 ? 14 : 20)) % 360
  const backgroundSaturation = neutral ? 7 : Math.round(clamp(primary.s * 0.34, 14, 30))
  const secondarySaturation = neutral ? 8 : Math.round(clamp((secondary?.s ?? primary.s) * 0.32, 14, 30))
  const accentSaturation = neutral ? 24 : Math.round(clamp(primary.s * 0.62, 32, 50))
  const sourceLightness = clamp(primary.l, 12, 82)
  const startLightness = Math.round(clamp(30 + sourceLightness * 0.09, 31, 37))
  const middleLightness = Math.round(clamp(startLightness - 7, 23, 30))
  const endLightness = Math.round(clamp(middleLightness - 8, 15, 22))
  const accentLightness = Math.round(clamp(58 + (sourceLightness - 50) * 0.08, 54, 63))
  return {
    bgStart: `hsl(${hue} ${backgroundSaturation}% ${startLightness}%)`,
    bgMiddle: `hsl(${secondaryHue} ${secondarySaturation}% ${middleLightness}%)`,
    bgEnd: `hsl(${(secondaryHue + 8) % 360} ${Math.max(10, secondarySaturation - 4)}% ${endLightness}%)`,
    accent: `hsl(${hue} ${accentSaturation}% ${accentLightness}%)`,
    accentSoft: `hsl(${secondaryHue} ${Math.max(12, secondarySaturation)}% ${Math.min(50, startLightness + 10)}% / 0.34)`,
    foreground: '#ffffff',
    muted: 'rgb(255 255 255 / 0.8)',
    focusRing: 'rgb(255 255 255 / 0.9)',
    trackMuted: 'rgb(255 255 255 / 0.2)'
  }
}

export function paletteFromRgb(rgb: Rgb): MusicPalette {
  return paletteFromColors(rgb)
}

export function fallbackMusicPalette(seed: string): MusicPalette {
  const hash = hashMusicSeed(seed || 'music')
  const hue = hash % 360
  const saturation = 36 + ((hash >>> 9) % 18)
  const lightness = 32 + ((hash >>> 17) % 12)
  return paletteFromColors(hslToRgb(hue, saturation, lightness), hslToRgb((hue + 22) % 360, saturation * 0.8, lightness - 4))
}

function parseColor(value?: string | null): Rgb | null {
  const match = value?.trim().match(/^#([\da-f]{3}|[\da-f]{6})$/i)
  if (!match) return null
  const raw = match[1]!
  const hex = raw.length === 3 ? raw.split('').map(char => char + char).join('') : raw
  return { r: Number.parseInt(hex.slice(0, 2), 16), g: Number.parseInt(hex.slice(2, 4), 16), b: Number.parseInt(hex.slice(4, 6), 16) }
}

function cacheSet(key: string, value: MusicPalette) {
  paletteCache.delete(key)
  paletteCache.set(key, value)
  while (paletteCache.size > CACHE_LIMIT) paletteCache.delete(paletteCache.keys().next().value as string)
}

function canExtract(url: string, locationHref: string) {
  try {
    const parsed = new URL(url, locationHref)
    const location = new URL(locationHref)
    return parsed.origin === location.origin || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

function extractRepresentativeColors(pixels: Uint8ClampedArray): Rgb[] {
  const buckets = new Map<number, ColorBucket>()
  for (let index = 0; index < pixels.length; index += 4) {
    const alpha = pixels[index + 3] ?? 0
    if (alpha < 32) continue
    const red = pixels[index] ?? 0, green = pixels[index + 1] ?? 0, blue = pixels[index + 2] ?? 0
    const hsl = rgbToHsl({ r: red, g: green, b: blue })
    const extremeWeight = hsl.l < 5 || hsl.l > 96 ? 0.12 : hsl.l < 11 || hsl.l > 91 ? 0.42 : 1
    const chromaWeight = hsl.s < 4 ? 0.35 : hsl.s < 10 ? 0.65 : 1
    const weight = alpha / 255 * extremeWeight * chromaWeight
    const key = (red >> 3) << 10 | (green >> 3) << 5 | (blue >> 3)
    const bucket = buckets.get(key) ?? { red: 0, green: 0, blue: 0, weight: 0 }
    bucket.red += red * weight; bucket.green += green * weight; bucket.blue += blue * weight; bucket.weight += weight
    buckets.set(key, bucket)
  }
  const colors = [...buckets.values()]
    .filter(bucket => bucket.weight > 0)
    .sort((first, second) => second.weight - first.weight)
    .map(bucket => ({ r: bucket.red / bucket.weight, g: bucket.green / bucket.weight, b: bucket.blue / bucket.weight }))
  if (!colors.length) return []
  const primary = colors[0]!
  const primaryHsl = rgbToHsl(primary)
  const secondary = colors.slice(1, 12).find(color => {
    const candidate = rgbToHsl(color)
    return hueDistance(primaryHsl.h, candidate.h) <= 72 && (hueDistance(primaryHsl.h, candidate.h) >= 8 || Math.abs(primaryHsl.l - candidate.l) >= 9)
  })
  return secondary ? [primary, secondary] : [primary]
}

export async function extractMusicPalette(url: string, dependencies: ExtractDependencies = {}): Promise<MusicPalette | null> {
  if (!url || typeof document === 'undefined' || typeof Image === 'undefined') return null
  const cached = paletteCache.get(url)
  if (cached) return cached
  const pending = inflight.get(url)
  if (pending) return pending
  const locationHref = dependencies.locationHref ?? (typeof location !== 'undefined' ? location.href : 'https://localhost/')
  if (!canExtract(url, locationHref)) return null

  const promise = new Promise<MusicPalette | null>((resolve) => {
    const image = dependencies.createImage?.() ?? new Image()
    const canvas = dependencies.createCanvas?.() ?? document.createElement('canvas')
    canvas.width = 24
    canvas.height = 24
    image.onload = () => {
      try {
        const context = canvas.getContext('2d', { willReadFrequently: true })
        if (!context) return resolve(null)
        context.drawImage(image, 0, 0, 24, 24)
        const colors = extractRepresentativeColors(context.getImageData(0, 0, 24, 24).data)
        if (!colors.length) return resolve(null)
        const palette = paletteFromColors(colors[0]!, colors[1])
        cacheSet(url, palette)
        resolve(palette)
      } catch {
        resolve(null)
      }
    }
    image.onerror = () => resolve(null)
    try {
      const parsed = new URL(url, locationHref)
      if (parsed.origin !== new URL(locationHref).origin) image.crossOrigin = 'anonymous'
      image.src = url
    } catch {
      resolve(null)
    }
  }).finally(() => inflight.delete(url))
  inflight.set(url, promise)
  return promise
}

export function shouldApplyMusicPalette(request: number, requestedUrl: string, currentRequest: number, currentUrl: string) {
  return request === currentRequest && requestedUrl === currentUrl
}

export function musicPaletteStyle(palette: MusicPalette): Record<string, string> {
  return {
    '--music-bg-start': palette.bgStart,
    '--music-bg-middle': palette.bgMiddle,
    '--music-bg-end': palette.bgEnd,
    '--music-accent': palette.accent,
    '--music-accent-soft': palette.accentSoft,
    '--music-foreground': palette.foreground,
    '--music-muted': palette.muted,
    '--music-focus-ring': palette.focusRing,
    '--music-track-muted': palette.trackMuted
  }
}

export function useMusicPalette(options: MusicPaletteOptions): { palette: ComputedRef<MusicPalette>; style: ComputedRef<Record<string, string>> } {
  const extracted = ref<MusicPalette | null>(null)
  let request = 0
  const metadataPalette = computed(() => {
    const rgb = parseColor(options.dominantColor?.())
    return rgb ? paletteFromRgb(rgb) : null
  })
  const fallback = computed(() => fallbackMusicPalette(options.seed()))
  const palette = computed(() => metadataPalette.value ?? extracted.value ?? fallback.value)
  const style = computed(() => musicPaletteStyle(palette.value))

  async function refresh(url: string) {
    const currentRequest = ++request
    extracted.value = null
    if (!url || metadataPalette.value) return
    const result = await extractMusicPalette(url)
    if (shouldApplyMusicPalette(currentRequest, url, request, options.coverUrl()) && result) extracted.value = result
  }

  onMounted(() => void refresh(options.coverUrl()))
  watch(() => [options.coverUrl(), options.seed(), options.dominantColor?.()], ([url]) => void refresh(url ?? ''))
  return { palette, style }
}

export function resetMusicPaletteCache() {
  paletteCache.clear()
  inflight.clear()
}
