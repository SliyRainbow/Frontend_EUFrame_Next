/**
 * Live2D 看板娘（SG1「溯光」）底层渲染、物理与表面投影引擎类型契约。
 */

export type MascotGesture = 'nod' | 'shake' | 'greet'
export type MascotQuality = 'low' | 'high'
export type MascotPhase = 'idle' | 'loading' | 'ready' | 'fallback' | 'destroyed'
/** 相机视口裁切策略：`tight` 用于侧栏伴随紧凑贴边，`full` 用于独立舞台完整包络展示。 */
export type MascotBoundsFit = 'tight' | 'full'

export interface MascotRendererOptions {
  boundsFit?: MascotBoundsFit
}

export interface MascotAssetEntry {
  path: string
  bytes: number
  sha256: string
}

export interface MascotSignSurfaceSpec {
  drawable: string
  texture: number
  region: [number, number, number, number]
  center: [number, number]
  angle: number
  hitUV: [number, number][]
}

export interface MascotManifest {
  schema: number
  id: string
  version: string
  runtime: 'cubism-core'
  mocVersion: number
  bounds: [number, number, number, number]
  surfaces?: {
    sign?: MascotSignSurfaceSpec
  }
  files: {
    moc: MascotAssetEntry
    motion: MascotAssetEntry
    physics: MascotAssetEntry
    textures: MascotAssetEntry[]
    texturesLow: MascotAssetEntry[]
    fallback?: MascotAssetEntry
  }
}

export interface LoadedMascotAssets {
  manifest: MascotManifest
  moc: ArrayBuffer
  motion: Record<string, unknown>
  physics: Record<string, unknown>
  images: (ImageBitmap | HTMLImageElement)[]
  release(): void
}

export interface CubismParameterDefinition {
  id: string
  min: number
  max: number
  default: number
  repeat: boolean
}

export interface CubismDrawableMesh {
  id: string
  index: number
  texture: number
  indices: Uint16Array | number[]
  uvs: Float32Array
  positions: Float32Array
  masks: string[]
  invertMask: boolean
}

export interface CubismRig {
  bounds: [number, number, number, number]
  drawables: CubismDrawableMesh[]
}

export interface CubismEvaluatedDrawable {
  mesh: CubismDrawableMesh
  points: Float32Array
  multiply: Float32Array
  screen: Float32Array
  opacity: number
  order: number
}

export interface CubismPlaybackModel {
  apply(values: Record<string, number>): void
  values(): Record<string, number>
}

export interface CubismPlaybackInstance {
  model: CubismPlaybackModel
  physics?: {
    evaluate(model: CubismPlaybackModel, dt: number): void
  }
  step(input: {
    dt: number
    overrides?: Record<string, number>
    tracking?: Record<string, number>
    trackingWeight?: number
    physicsEnabled?: boolean
  }): Record<string, number>
}

export interface MascotSignValue {
  title: string
  subtitle: string
  action: string | null
  progress: number | null
}

export interface MascotQuadBounds {
  quad: [number, number][]
  x: number
  y: number
  width: number
  height: number
}

export interface MascotHullBounds {
  hull: [number, number][]
  x: number
  y: number
  width: number
  height: number
}
