/**
 * UV 重心坐标绑定、凸包计算与手持木牌（`ArtMeshObjects`）动态贴图绘制器。
 */
import type {
  CubismDrawableMesh,
  MascotBoundsFit,
  MascotQuadBounds,
  MascotSignSurfaceSpec,
  MascotSignValue
} from './types'

export interface BarycentricUVAnchor {
  ids: [number, number, number]
  weights: [number, number, number]
}

export function bindMeshUV(mesh: CubismDrawableMesh, uv: [number, number]): BarycentricUVAnchor {
  for (let index = 0; index < mesh.indices.length; index += 3) {
    const i0 = mesh.indices[index]!
    const i1 = mesh.indices[index + 1]!
    const i2 = mesh.indices[index + 2]!
    const ax = mesh.uvs[i0 * 2]!, ay = mesh.uvs[i0 * 2 + 1]!
    const bx = mesh.uvs[i1 * 2]!, by = mesh.uvs[i1 * 2 + 1]!
    const cx = mesh.uvs[i2 * 2]!, cy = mesh.uvs[i2 * 2 + 1]!
    const denominator = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if (Math.abs(denominator) < 1e-12) continue
    const w0 = ((by - cy) * (uv[0] - cx) + (cx - bx) * (uv[1] - cy)) / denominator
    const w1 = ((cy - ay) * (uv[0] - cx) + (ax - cx) * (uv[1] - cy)) / denominator
    const w2 = 1 - w0 - w1
    if (Math.min(w0, w1, w2) >= -1e-6) {
      return { ids: [i0, i1, i2], weights: [w0, w1, w2] }
    }
  }
  throw new Error('Interactive sign UV anchor lies outside target ArtMesh')
}

function sampleAnchoredPoint(points: Float32Array, anchor: BarycentricUVAnchor): [number, number] {
  const [i0, i1, i2] = anchor.ids
  const [w0, w1, w2] = anchor.weights
  return [
    points[i0 * 2]! * w0 + points[i1 * 2]! * w1 + points[i2 * 2]! * w2,
    points[i0 * 2 + 1]! * w0 + points[i1 * 2 + 1]! * w1 + points[i2 * 2 + 1]! * w2
  ]
}

/**
 * 修正侧栏伴随模式的紧凑相机视口边界：顶部与左侧留足动态余量，右侧与底部贴合实际网格包络且不裁切木牌底边与帽带。
 */
export function resolveTightMascotBounds(bounds: [number, number, number, number]): [number, number, number, number] {
  const [left, top, right, bottom] = bounds
  const spanX = right - left
  const spanY = bottom - top
  return [
    left - spanX * 0.02,
    top - spanY * 0.025,
    right - spanX * 0.01,
    bottom - spanY * 0.008
  ]
}

/**
 * 根据舞台布局模式解析相机视口边界。
 *
 * `full` 模式完整覆盖 SG1 在最大转头/歪头与呼吸姿态下的全部动态顶点包络，确保四周零裁切。
 */
export function resolveMascotCameraBounds(
  bounds: [number, number, number, number],
  fit: MascotBoundsFit = 'tight'
): [number, number, number, number] {
  if (fit === 'tight') return resolveTightMascotBounds(bounds)
  const [left, top, right, bottom] = bounds
  const spanX = right - left
  const spanY = bottom - top
  return [
    left - spanX * 0.11,
    top - spanY * 0.04,
    right + spanX * 0.09,
    bottom + spanY * 0.03
  ]
}

export function projectModelPoint(
  point: [number, number],
  bounds: [number, number, number, number],
  width: number,
  height: number,
  fit: MascotBoundsFit = 'tight'
): [number, number] {
  const [left, top, right, bottom] = resolveMascotCameraBounds(bounds, fit)
  const scale = Math.min(width / (right - left), height / (bottom - top))
  return [
    (point[0] - (left + right) / 2) * scale + width / 2,
    height / 2 - (point[1] + (top + bottom) / 2) * scale
  ]
}

export function projectSurfaceQuad(
  points: Float32Array,
  anchors: BarycentricUVAnchor[],
  bounds: [number, number, number, number],
  width: number,
  height: number,
  fit: MascotBoundsFit = 'tight'
): MascotQuadBounds {
  const quad = anchors.map(anchor => projectModelPoint(sampleAnchoredPoint(points, anchor), bounds, width, height, fit))
  const xs = quad.map(pt => pt[0])
  const ys = quad.map(pt => pt[1])
  const minX = Math.min(...xs)
  const minY = Math.min(...ys)
  return {
    quad,
    x: minX,
    y: minY,
    width: Math.max(...xs) - minX,
    height: Math.max(...ys) - minY
  }
}

export function computeConvexHull<T extends [number, number] | [number, number, number]>(points: T[]): T[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  if (sorted.length <= 2) return sorted
  const cross = (o: T, a: T, b: T) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const lower: T[] = []
  for (const pt of sorted) {
    while (lower.length > 1 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, pt) <= 0) {
      lower.pop()
    }
    lower.push(pt)
  }
  const upper: T[] = []
  for (let idx = sorted.length - 1; idx >= 0; idx--) {
    const pt = sorted[idx]!
    while (upper.length > 1 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, pt) <= 0) {
      upper.pop()
    }
    upper.push(pt)
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)]
}

/**
 * 将木牌进度值量化到固定百分比步进（默认 1%），避免滚动过程中因微小浮点差异重复触发画布重绘与 WebGL Mipmap 重建。
 */
export function quantizeMascotSignProgress(progress: number | null, stepPercent = 1): number | null {
  if (progress === null || !Number.isFinite(progress)) return null
  const clamped = Math.max(0, Math.min(1, progress))
  const step = Math.max(1, stepPercent)
  const percent = Math.round((clamped * 100) / step) * step
  return Math.min(100, Math.max(0, percent)) / 100
}

/**
 * 仅在木牌文案、量化进度或焦点状态变化时重绘木牌局部贴图块，供 WebGL `texSubImage2D` 增量上传。
 */
export class MascotSignPainter {
  readonly x: number
  readonly y: number
  private readonly image: ImageBitmap | HTMLImageElement
  private readonly surface: MascotSignSurfaceSpec
  private readonly canvas: HTMLCanvasElement
  private readonly context: CanvasRenderingContext2D
  private lastCacheKey = ''

  constructor(image: ImageBitmap | HTMLImageElement, surface: MascotSignSurfaceSpec) {
    this.image = image
    this.surface = surface
    this.canvas = document.createElement('canvas')
    const [rx, ry, rw, rh] = surface.region
    this.x = Math.round(rx * image.width)
    this.y = Math.round(ry * image.height)
    this.canvas.width = Math.ceil(rw * image.width)
    this.canvas.height = Math.ceil(rh * image.height)
    const ctx = this.canvas.getContext('2d')
    if (!ctx) throw new Error('2D context unavailable for mascot sign painter')
    this.context = ctx
  }

  paint(value: MascotSignValue, focused = false): HTMLCanvasElement | null {
    const quantizedProgress = quantizeMascotSignProgress(value.progress)
    const key = JSON.stringify([value.title, value.subtitle, quantizedProgress, focused])
    if (this.lastCacheKey === key) return null
    this.lastCacheKey = key

    const ctx = this.context
    const texW = this.image.width
    const texH = this.image.height
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
    ctx.drawImage(
      this.image,
      this.x,
      this.y,
      this.canvas.width,
      this.canvas.height,
      0,
      0,
      this.canvas.width,
      this.canvas.height
    )
    ctx.save()
    ctx.translate(this.surface.center[0] * texW - this.x, this.surface.center[1] * texH - this.y)
    ctx.rotate(this.surface.angle)
    const fontFamily = 'system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'

    const titleY = quantizedProgress !== null ? -texH * 0.026 : -texH * 0.02
    const subY = quantizedProgress !== null ? texH * 0.028 : texH * 0.036

    ctx.font = `700 ${Math.round(texW * 0.074)}px ${fontFamily}`
    ctx.strokeStyle = 'rgba(255, 249, 240, 0.82)'
    ctx.lineWidth = Math.max(2, texW * 0.0055)
    ctx.strokeText(value.title.slice(0, 10), 0, titleY, texW * 0.39)
    ctx.fillStyle = '#342244'
    ctx.fillText(value.title.slice(0, 10), 0, titleY, texW * 0.39)

    ctx.font = `600 ${Math.round(texW * 0.051)}px ${fontFamily}`
    ctx.lineWidth = Math.max(1.5, texW * 0.004)
    ctx.strokeText(value.subtitle.slice(0, 16), 0, subY, texW * 0.4)
    ctx.fillStyle = '#4a365d'
    ctx.fillText(value.subtitle.slice(0, 16), 0, subY, texW * 0.4)

    if (quantizedProgress !== null) {
      const span = texW * 0.31
      const barY = texH * 0.072
      ctx.lineCap = 'round'
      ctx.lineWidth = texH * 0.011
      ctx.strokeStyle = '#d3c0ae'
      ctx.beginPath()
      ctx.moveTo(-span / 2, barY)
      ctx.lineTo(span / 2, barY)
      ctx.stroke()
      if (quantizedProgress > 0) {
        ctx.strokeStyle = '#6c48b3'
        ctx.beginPath()
        ctx.moveTo(-span / 2, barY)
        ctx.lineTo(-span / 2 + span * quantizedProgress, barY)
        ctx.stroke()
      }
    }
    if (focused) {
      ctx.strokeStyle = '#6c48b3'
      ctx.lineWidth = texW * 0.0045
      ctx.strokeRect(-texW * 0.195, -texH * 0.062, texW * 0.39, texH * 0.145)
    }
    ctx.restore()
    return this.canvas
  }
}
