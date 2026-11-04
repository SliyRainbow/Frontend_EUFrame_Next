/**
 * 安卓媒体控件那条波浪进度线（AOSP SystemUI 的 SquigglyProgress）的路径。
 *
 * 画法照 AOSP：每半个波长一段三次贝塞尔，两个控制点都在这一段中点的 x 上，分别取起点和终点的高度，
 * 连起来是一条平滑的正弦样曲线；网格从 x = −phase − 波长/2 开始，phase 增大整条波就往左移（与 AOSP 相同）。
 *
 * 和 AOSP 不同的是两端不靠裁切：首尾两段按 x 精确截到 from / to，路径本身就从 from 开始、在 to 结束，
 * 圆头描边（stroke-linecap: round）自然落在两端，不用再补圆点。
 */

export interface WaveShape {
  /** 中线的 y（px） */
  centerY: number
  /** 波长（px） */
  waveLength: number
  /** 波峰离中线的距离（px）；0 时画成直线 */
  amplitude: number
  /** 相位（px），一般在 [0, 波长) 里循环 */
  phase: number
}

type Point = readonly [number, number]
type Cubic = readonly [Point, Point, Point, Point]

/** 从 from 画到 to 的波浪线（SVG path 的 d）；to 不大于 from 时为空串 */
export function wavePath(from: number, to: number, shape: WaveShape): string {
  if (!(to > from) || !(shape.waveLength > 0)) return ''
  const half = shape.waveLength / 2
  const gridStart = -shape.phase - half
  const commands: string[] = []
  for (let k = Math.floor((from - gridStart) / half); gridStart + k * half < to; k++) {
    const start = gridStart + k * half
    const up = ((k % 2) + 2) % 2 === 1
    const startY = shape.centerY + (up ? -shape.amplitude : shape.amplitude)
    const endY = shape.centerY + (up ? shape.amplitude : -shape.amplitude)
    const middle = start + half / 2
    const segment: Cubic = [[start, startY], [middle, startY], [middle, endY], [start + half, endY]]
    const piece = slice(segment, start < from ? timeAt(segment, from) : 0, start + half > to ? timeAt(segment, to) : 1)
    if (!commands.length) commands.push(`M${number(piece[0][0])} ${number(piece[0][1])}`)
    commands.push(`C${piece.slice(1).map(([x, y]) => `${number(x)} ${number(y)}`).join(' ')}`)
  }
  return commands.join('')
}

/** 这一段曲线上 x 坐标等于 x 的参数 t（x 随 t 单调递增，牛顿法几步就收敛） */
function timeAt([p0, p1, p2, p3]: Cubic, x: number): number {
  let t = Math.min(1, Math.max(0, (x - p0[0]) / (p3[0] - p0[0])))
  for (let step = 0; step < 8; step++) {
    const u = 1 - t
    const value = u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0]
    const slope = 3 * u * u * (p1[0] - p0[0]) + 6 * u * t * (p2[0] - p1[0]) + 3 * t * t * (p3[0] - p2[0])
    if (!(slope > 0)) break
    t = Math.min(1, Math.max(0, t - (value - x) / slope))
  }
  return t
}

/** 取一段曲线在 [from, to] 参数区间里的那一截（de Casteljau 细分） */
function slice(segment: Cubic, from: number, to: number): Cubic {
  const head = to >= 1 ? segment : split(segment, to)[0]
  return from <= 0 ? head : split(head, from / to)[1]
}

function split([p0, p1, p2, p3]: Cubic, t: number): [Cubic, Cubic] {
  const a = mix(p0, p1, t)
  const b = mix(p1, p2, t)
  const c = mix(p2, p3, t)
  const ab = mix(a, b, t)
  const bc = mix(b, c, t)
  const point = mix(ab, bc, t)
  return [[p0, a, ab, point], [point, bc, c, p3]]
}

function mix(a: Point, b: Point, t: number): Point {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
}

/** 保留两位小数，路径短一些；不写出 -0 */
function number(value: number): string {
  const rounded = Math.round(value * 100) / 100
  return String(rounded === 0 ? 0 : rounded)
}
