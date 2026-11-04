/**
 * 颜色换算：sRGB ↔ CIELAB（LCh），按明暗（色调，即 L*）取色，算 WCAG 对比度。
 * 主题配色（features/theme）与头衔徽章（features/decoration）共用。
 *
 * <p>对比度只取决于两色的亮度，而 L* 只由亮度决定——所以按固定色调取出来的两种颜色，
 * 不论色相、彩度是什么，对比度都是定的。主题配色正是靠这一点保证字永远看得清。</p>
 */

const HEX_COLOR = /^#[0-9a-f]{6}$/i

export interface Lch {
  /** 明度（色调），0–100 */
  l: number
  /** 彩度 */
  c: number
  /** 色相，度 */
  h: number
}

/** 是不是 #rrggbb（大小写都认）。 */
export function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && HEX_COLOR.test(value)
}

/** #rrggbb → LCh；不是 #rrggbb 时为 null。 */
export function hexToLch(hex: string): Lch | null {
  const rgb = hexToRgb(hex)
  if (!rgb) return null
  const [r, g, b] = rgb.map(toLinear) as [number, number, number]
  const x = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / WHITE.x
  const y = (0.2126729 * r + 0.7151522 * g + 0.072175 * b) / WHITE.y
  const z = (0.0193339 * r + 0.119192 * g + 0.9503041 * b) / WHITE.z
  const f = (t: number) => (t > EPSILON ? Math.cbrt(t) : (KAPPA * t + 16) / 116)
  const fx = f(x)
  const fy = f(y)
  const fz = f(z)
  const a = 500 * (fx - fy)
  const bb = 200 * (fy - fz)
  return { l: 116 * fy - 16, c: Math.hypot(a, bb), h: (Math.atan2(bb, a) * 180) / Math.PI }
}

/**
 * 给定色调、彩度、色相，取 sRGB 里能显示的最鲜艳的颜色：超出色域时在同一色调上降彩度（二分）。
 * 彩度为 0 时任何色调都是一个灰，一定显示得出来，所以总有解。
 */
export function colorAt(tone: number, chroma: number, hue: number): string {
  const radians = (hue * Math.PI) / 180
  const attempt = (c: number) => labToRgb(tone, c * Math.cos(radians), c * Math.sin(radians))
  const full = attempt(chroma)
  if (full) return rgbToHex(full)
  let low = 0
  let high = chroma
  for (let i = 0; i < 18; i++) {
    const middle = (low + high) / 2
    if (attempt(middle)) low = middle
    else high = middle
  }
  return rgbToHex(attempt(low) ?? attempt(0)!)
}

/**
 * 种子色在某个色调上的颜色：色相随种子，彩度不超过上限。
 * 头衔徽章按它取看得清的前景与底色（浅色模式深字浅底，深色模式反过来）。
 */
export function toneOf(seed: string, tone: number, chromaCap = 52): string | null {
  const source = hexToLch(seed)
  if (!source) return null
  return colorAt(tone, Math.min(source.c, chromaCap), source.h)
}

/** WCAG 对比度（1–21）。 */
export function contrastRatio(foreground: string, background: string): number {
  const a = relativeLuminance(foreground)
  const b = relativeLuminance(background)
  if (a === null || b === null) return 1
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

// ---- sRGB ↔ 线性 RGB ↔ XYZ（D65）↔ CIELAB

const WHITE = { x: 0.95047, y: 1, z: 1.08883 }
const EPSILON = 216 / 24389
const KAPPA = 24389 / 27

function hexToRgb(hex: string): [number, number, number] | null {
  const value = hex.trim()
  if (!HEX_COLOR.test(value)) return null
  const packed = Number.parseInt(value.slice(1), 16)
  return [(packed >> 16) & 0xff, (packed >> 8) & 0xff, packed & 0xff]
}

function rgbToHex(rgb: readonly [number, number, number]): string {
  return `#${rgb.map(channel => Math.round(channel).toString(16).padStart(2, '0')).join('')}`
}

function toLinear(channel: number): number {
  const c = channel / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

function fromLinear(value: number): number {
  const c = value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055
  return c * 255
}

/** CIELAB → sRGB（0–255）；超出 sRGB 时为 null。 */
function labToRgb(l: number, a: number, b: number): [number, number, number] | null {
  const fy = (l + 16) / 116
  const fx = fy + a / 500
  const fz = fy - b / 200
  const inverse = (t: number) => (t ** 3 > EPSILON ? t ** 3 : (116 * t - 16) / KAPPA)
  const x = inverse(fx) * WHITE.x
  const y = (l > KAPPA * EPSILON ? fy ** 3 : l / KAPPA) * WHITE.y
  const z = inverse(fz) * WHITE.z
  const linear = [
    3.2404542 * x - 1.5371385 * y - 0.4985314 * z,
    -0.969266 * x + 1.8760108 * y + 0.041556 * z,
    0.0556434 * x - 0.2040259 * y + 1.0572252 * z
  ]
  const tolerance = 1e-4
  if (linear.some(value => value < -tolerance || value > 1 + tolerance)) return null
  return linear.map(value => fromLinear(Math.min(1, Math.max(0, value)))) as [number, number, number]
}

function relativeLuminance(hex: string): number | null {
  const rgb = hexToRgb(hex)
  if (!rgb) return null
  const [r, g, b] = rgb.map(toLinear) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
