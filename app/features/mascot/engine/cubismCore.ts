/**
 * Live2D Cubism Core 5 运行时加载器与 MOC3 骨骼网格求值模型。
 *
 * 动态注入脚本时继承当前文档的 CSP nonce，确保在 `strict-dynamic` + `wasm-unsafe-eval` 策略下合规运行。
 */
import type {
  CubismEvaluatedDrawable,
  CubismParameterDefinition,
  CubismPlaybackInstance,
  CubismRig
} from './types'

interface RawCubismParameters {
  count: number
  ids: string[]
  values: Float32Array
  minimumValues: Float32Array
  maximumValues: Float32Array
  defaultValues: Float32Array
}

interface RawCubismDrawables {
  ids: string[]
  textureIndices: Int32Array
  indices: Uint16Array[]
  vertexUvs: Float32Array[]
  vertexPositions: Float32Array[]
  masks: Int32Array[]
  constantFlags: Uint8Array
  opacities: Float32Array
  renderOrders: Int32Array
  multiplyColors: Float32Array
  screenColors: Float32Array
  resetDynamicFlags(): void
}

interface RawCubismModel {
  parameters: RawCubismParameters
  drawables: RawCubismDrawables
  canvasinfo: {
    PixelsPerUnit: number
    CanvasOriginX: number
    CanvasOriginY: number
  }
  update(): void
  release(): void
}

interface RawCubismMoc {
  _release(): void
}

export interface Live2DCubismCoreGlobal {
  Version: { csmGetVersion(): number }
  Moc: {
    prototype: { hasMocConsistency(bytes: ArrayBuffer): number }
    fromArrayBuffer(bytes: ArrayBuffer): RawCubismMoc | null
  }
  Model: {
    fromMoc(moc: RawCubismMoc): RawCubismModel | null
  }
}

export type CubismPlaybackConstructor = new (options: {
  parameters: CubismParameterDefinition[]
  motion: Record<string, unknown>
  physics: Record<string, unknown>
}) => CubismPlaybackInstance

declare global {
  interface Window {
    Live2DCubismCore?: Live2DCubismCoreGlobal
  }
}

let coreLoadPromise: Promise<Live2DCubismCoreGlobal> | null = null
let playbackLoadPromise: Promise<CubismPlaybackConstructor> | null = null

function resolvePageNonce(): string {
  if (typeof document === 'undefined') return ''
  const scriptWithNonce = document.querySelector<HTMLScriptElement>('script[nonce]')
  return scriptWithNonce?.nonce || ''
}

export function loadCubismCore(vendorBaseUrl = '/mascot/vendor/'): Promise<Live2DCubismCoreGlobal> {
  if (coreLoadPromise) return coreLoadPromise
  coreLoadPromise = (async () => {
    if (!window.Live2DCubismCore) {
      await new Promise<void>((resolve, reject) => {
        const script = document.createElement('script')
        const base = new URL(vendorBaseUrl, window.location.origin)
        script.src = new URL('live2dcubismcore.min.js', base).href
        script.async = true
        const nonce = resolvePageNonce()
        if (nonce) script.nonce = nonce
        const timer = setTimeout(() => {
          script.remove()
          reject(new Error('Cubism Core load timed out'))
        }, 15_000)
        script.onload = () => {
          clearTimeout(timer)
          resolve()
        }
        script.onerror = () => {
          clearTimeout(timer)
          script.remove()
          reject(new Error('Cubism Core script load failed'))
        }
        document.head.append(script)
      })
    }

    const core = window.Live2DCubismCore
    if (!core) throw new Error('Cubism Core global missing')
    for (let attempt = 0; attempt < 200; attempt++) {
      try {
        if (core.Version.csmGetVersion()) return core
      } catch {
        // Wasm 异步实例化完成前继续短暂轮询
      }
      await new Promise(resolve => setTimeout(resolve, 10))
    }
    throw new Error('Cubism Core WebAssembly initialization timed out')
  })().catch((error) => {
    coreLoadPromise = null
    throw error
  })
  return coreLoadPromise
}

export function loadCubismPlayback(vendorBaseUrl = '/mascot/vendor/'): Promise<CubismPlaybackConstructor> {
  if (playbackLoadPromise) return playbackLoadPromise
  playbackLoadPromise = (async () => {
    const base = new URL(vendorBaseUrl, window.location.origin)
    const entryUrl = new URL('playback.js', base).href
    const mod = await import(/* @vite-ignore */ entryUrl) as { Playback: CubismPlaybackConstructor }
    return mod.Playback
  })().catch((error) => {
    playbackLoadPromise = null
    throw error
  })
  return playbackLoadPromise
}

export class CubismCoreModel {
  readonly parameters: CubismParameterDefinition[]
  readonly rig: CubismRig
  private moc: RawCubismMoc | null
  private model: RawCubismModel | null
  private readonly results: CubismEvaluatedDrawable[]

  constructor(core: Live2DCubismCoreGlobal, bytes: ArrayBuffer, bounds: [number, number, number, number]) {
    if (core.Moc.prototype.hasMocConsistency(bytes) !== 1) {
      throw new Error('MOC3 binary consistency verification failed')
    }
    const createdMoc = core.Moc.fromArrayBuffer(bytes)
    if (!createdMoc) throw new Error('Failed to instantiate Cubism MOC3')
    this.moc = createdMoc
    this.model = null

    try {
      const createdModel = core.Model.fromMoc(createdMoc)
      if (!createdModel) throw new Error('Failed to instantiate Cubism Model')
      this.model = createdModel

      const params = createdModel.parameters
      this.parameters = Array.from(params.ids, (id, index) => ({
        id,
        min: params.minimumValues[index]!,
        max: params.maximumValues[index]!,
        default: params.defaultValues[index]!,
        repeat: false
      }))

      const drawables = createdModel.drawables
      if (Array.from(drawables.constantFlags).some(flag => Boolean(flag & 3))) {
        throw new Error('Unsupported non-normal blend mode in rig')
      }

      this.rig = {
        bounds,
        drawables: Array.from(drawables.ids, (id, index) => ({
          id,
          index,
          texture: drawables.textureIndices[index]!,
          indices: drawables.indices[index]!,
          uvs: Float32Array.from(drawables.vertexUvs[index]!, (value, uvIndex) => (uvIndex % 2 ? 1 - value : value)),
          positions: new Float32Array(drawables.vertexPositions[index]!.length),
          masks: Array.from(drawables.masks[index]!, maskIdx => drawables.ids[maskIdx]!),
          invertMask: Boolean(drawables.constantFlags[index]! & 8)
        }))
      }

      this.results = this.rig.drawables.map(mesh => ({
        mesh,
        points: mesh.positions,
        multiply: new Float32Array(3),
        screen: new Float32Array(3),
        opacity: 1,
        order: 0
      }))

      this.evaluate({})
    } catch (error) {
      this.dispose()
      throw error
    }
  }

  evaluate(values: Record<string, number>): CubismEvaluatedDrawable[] {
    if (!this.model) return []
    const model = this.model
    const params = model.parameters
    for (let index = 0; index < params.count; index++) {
      const id = params.ids[index]!
      const rawValue = values[id] ?? params.defaultValues[index]!
      const clamped = Math.max(params.minimumValues[index]!, Math.min(params.maximumValues[index]!, Number.isFinite(rawValue) ? rawValue : params.defaultValues[index]!))
      params.values[index] = clamped
    }
    model.update()

    const drawables = model.drawables
    const canvasInfo = model.canvasinfo
    for (const result of this.results) {
      const meshIdx = result.mesh.index
      const vertices = drawables.vertexPositions[meshIdx]!
      for (let vertIdx = 0; vertIdx < vertices.length; vertIdx++) {
        result.points[vertIdx] = vertices[vertIdx]! * canvasInfo.PixelsPerUnit + (vertIdx % 2 ? -canvasInfo.CanvasOriginY : canvasInfo.CanvasOriginX)
      }
      result.opacity = drawables.opacities[meshIdx]!
      result.order = drawables.renderOrders[meshIdx]!
      for (let channel = 0; channel < 3; channel++) {
        result.multiply[channel] = drawables.multiplyColors[meshIdx * 4 + channel]!
        result.screen[channel] = drawables.screenColors[meshIdx * 4 + channel]!
      }
    }
    drawables.resetDynamicFlags()
    return [...this.results].sort((left, right) => left.order - right.order)
  }

  dispose(): void {
    this.model?.release()
    this.model = null
    this.moc?._release()
    this.moc = null
  }
}
