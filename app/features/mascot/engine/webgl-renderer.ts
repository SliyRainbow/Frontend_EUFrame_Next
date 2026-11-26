/**
 * 轻量级原生 WebGL 三角网格渲染器（支持 Stencil 蒙版裁剪、木牌局部贴图热更新与点击凸包投影）。
 */
import type { CubismCoreModel } from './cubism-core'
import {
  bindMeshUV,
  computeConvexHull,
  MascotSignPainter,
  projectModelPoint,
  projectSurfaceQuad,
  resolveMascotCameraBounds,
  type BarycentricUVAnchor
} from './surface'
import type {
  CubismEvaluatedDrawable,
  CubismRig,
  MascotBoundsFit,
  MascotHullBounds,
  MascotManifest,
  MascotQuadBounds,
  MascotRendererOptions,
  MascotSignSurfaceSpec,
  MascotSignValue
} from './types'

interface MeshGpuBuffers {
  positions: WebGLBuffer
  uvs: WebGLBuffer
  indices: WebGLBuffer
}

const CHARACTER_HIT_MESH_IDS = new Set([
  'ArtMeshFace',
  'ArtMeshHeadwear2',
  'ArtMeshEarsL',
  'ArtMeshEarsR',
  'ArtMeshTopwear'
])

/** 扒边探头态下双爪由「捧木牌」平滑插值至「上下并排贴紧左侧栏边沿」的局部骨骼目标位姿 */
const PEEK_PAW_TARGETS: Record<string, { targetX: number; targetY: number; angleRad: number; scale: number }> = {
  ArtMeshHandwearR: { targetX: 4240, targetY: -4635, angleRad: -1.34, scale: 0.8 },
  ArtMeshHandwearL: { targetX: 4450, targetY: -5035, angleRad: -1.08, scale: 0.8 }
}

/** 扒边态隐去的胸前木牌、上衣及项链图层，杜绝任何角度露出无手臂连接的空白胸口 */
const PEEK_CONCEALED_MESH_IDS = new Set([
  'ArtMeshObjects',
  'ArtMeshTopwear',
  'ArtMeshNeckwearL',
  'ArtMeshNeckwearR'
])

const TORSO_PERIMETER_COUNT = 11
const TORSO_FAN_INDICES = new Uint16Array(
  Array.from({ length: TORSO_PERIMETER_COUNT * 3 }, (_, idx) => {
    const tri = Math.floor(idx / 3)
    const vert = idx % 3
    if (vert === 0) return 0
    if (vert === 1) return tri + 1
    return ((tri + 1) % TORSO_PERIMETER_COUNT) + 1
  })
)
const NEUTRAL_MULTIPLY = new Float32Array([1, 1, 1])
const NEUTRAL_SCREEN = new Float32Array([0, 0, 0])

export class MascotWebGLRenderer {
  private readonly canvas: HTMLCanvasElement
  private readonly gl: WebGLRenderingContext
  private readonly rig: CubismRig
  private readonly coreModel: CubismCoreModel
  private readonly boundsFit: MascotBoundsFit
  private readonly program: WebGLProgram
  private readonly uniforms: Record<'camera' | 'atlas' | 'opacity' | 'multiply' | 'screen' | 'maskPass', WebGLUniformLocation | null>
  private readonly posAttr: number
  private readonly uvAttr: number
  private readonly buffers = new Map<string, MeshGpuBuffers>()
  private readonly textures: WebGLTexture[] = []
  private readonly textureMipmapped: boolean[] = []
  private readonly torsoTexture: WebGLTexture
  private readonly torsoBuffers: MeshGpuBuffers
  private readonly torsoScratch = new Float32Array((TORSO_PERIMETER_COUNT + 1) * 2)
  private readonly characterParts: { id: string; indices: number[] }[]
  private readonly signBinding: {
    surface: MascotSignSurfaceSpec
    anchors: BarycentricUVAnchor[]
    painter: MascotSignPainter
    value: MascotSignValue | null
    focused: boolean
  } | null = null

  private cssWidth = 1
  private cssHeight = 1
  private width = 1
  private height = 1
  private signAlpha = 1
  private peekHover = 0
  private disposed = false
  private lastGeometry: CubismEvaluatedDrawable[] | null = null

  constructor(
    canvas: HTMLCanvasElement,
    coreModel: CubismCoreModel,
    images: (ImageBitmap | HTMLImageElement)[],
    surfaces?: MascotManifest['surfaces'],
    options?: MascotRendererOptions
  ) {
    this.canvas = canvas
    this.coreModel = coreModel
    this.rig = coreModel.rig
    this.boundsFit = options?.boundsFit ?? 'tight'

    const gl = canvas.getContext('webgl', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: true,
      stencil: true,
      preserveDrawingBuffer: false
    })
    if (!gl) throw new Error('WebGL context unavailable')
    this.gl = gl

    try {
      const compileShader = (type: number, source: string): WebGLShader => {
        const shader = gl.createShader(type)
        if (!shader) throw new Error('Unable to allocate WebGL shader')
        gl.shaderSource(shader, source)
        gl.compileShader(shader)
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
          const log = gl.getShaderInfoLog(shader) || 'Shader compile error'
          gl.deleteShader(shader)
          throw new Error(log)
        }
        return shader
      }

      const vertexShader = compileShader(
        gl.VERTEX_SHADER,
        'attribute vec2 position;attribute vec2 uv;uniform vec4 camera;varying vec2 tex;void main(){tex=uv;gl_Position=vec4((position-camera.xy)*camera.zw,0.,1.);}'
      )
      const fragmentShader = compileShader(
        gl.FRAGMENT_SHADER,
        'precision mediump float;varying vec2 tex;uniform sampler2D atlas;uniform float opacity;uniform vec3 multiply;uniform vec3 screen;uniform bool maskPass;void main(){vec4 c=texture2D(atlas,tex);if(maskPass && c.a<.02)discard;vec3 rgb=c.rgb*multiply;rgb=rgb+screen-rgb*screen;float a=c.a*opacity;gl_FragColor=vec4(rgb*a,a);}'
      )
      const program = gl.createProgram()
      if (!program) throw new Error('Unable to create WebGL program')
      this.program = program
      gl.attachShader(program, vertexShader)
      gl.attachShader(program, fragmentShader)
      gl.linkProgram(program)
      gl.deleteShader(vertexShader)
      gl.deleteShader(fragmentShader)
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(program) || 'Program link error')
      }
      gl.useProgram(program)

      this.uniforms = {
        camera: gl.getUniformLocation(program, 'camera'),
        atlas: gl.getUniformLocation(program, 'atlas'),
        opacity: gl.getUniformLocation(program, 'opacity'),
        multiply: gl.getUniformLocation(program, 'multiply'),
        screen: gl.getUniformLocation(program, 'screen'),
        maskPass: gl.getUniformLocation(program, 'maskPass')
      }
      this.posAttr = gl.getAttribLocation(program, 'position')
      this.uvAttr = gl.getAttribLocation(program, 'uv')

      const isPowerOfTwo = (n: number) => n > 0 && (n & (n - 1)) === 0
      for (const image of images) {
        const texture = gl.createTexture()
        if (!texture) throw new Error('Unable to allocate WebGL texture')
        const canMipmap = isPowerOfTwo(image.width) && isPowerOfTwo(image.height)
        this.textures.push(texture)
        this.textureMipmapped.push(canMipmap)
        gl.bindTexture(gl.TEXTURE_2D, texture)
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
        if (canMipmap) {
          gl.generateMipmap(gl.TEXTURE_2D)
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
        } else {
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
        }
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      }

      const allocateBuffer = (target: number, data: BufferSource, usage: number): WebGLBuffer => {
        const buffer = gl.createBuffer()
        if (!buffer) throw new Error('Unable to allocate WebGL buffer')
        gl.bindBuffer(target, buffer)
        gl.bufferData(target, data, usage)
        return buffer
      }

      for (const mesh of this.rig.drawables) {
        this.buffers.set(mesh.id, {
          positions: allocateBuffer(gl.ARRAY_BUFFER, new Float32Array(mesh.positions), gl.DYNAMIC_DRAW),
          uvs: allocateBuffer(gl.ARRAY_BUFFER, new Float32Array(mesh.uvs), gl.STATIC_DRAW),
          indices: allocateBuffer(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(mesh.indices), gl.STATIC_DRAW)
        })
      }

      const torsoTex = gl.createTexture()
      if (!torsoTex) throw new Error('Unable to allocate torso fill texture')
      this.torsoTexture = torsoTex
      gl.bindTexture(gl.TEXTURE_2D, torsoTex)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([246, 243, 250, 255]))
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)

      this.torsoBuffers = {
        positions: allocateBuffer(gl.ARRAY_BUFFER, this.torsoScratch, gl.DYNAMIC_DRAW),
        uvs: allocateBuffer(gl.ARRAY_BUFFER, new Float32Array((TORSO_PERIMETER_COUNT + 1) * 2).fill(0.5), gl.STATIC_DRAW),
        indices: allocateBuffer(gl.ELEMENT_ARRAY_BUFFER, TORSO_FAN_INDICES, gl.STATIC_DRAW)
      }

      this.characterParts = this.rig.drawables
        .filter(mesh => CHARACTER_HIT_MESH_IDS.has(mesh.id))
        .map(mesh => ({
          id: mesh.id,
          indices: computeConvexHull(
            Array.from({ length: mesh.positions.length / 2 }, (_, idx) => [
              mesh.positions[idx * 2]!,
              mesh.positions[idx * 2 + 1]!,
              idx
            ] as [number, number, number])
          ).map(pt => pt[2])
        }))

      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.disable(gl.DEPTH_TEST)
      gl.disable(gl.CULL_FACE)

      if (surfaces?.sign) {
        const signSurface = surfaces.sign
        const signMesh = this.rig.drawables.find(mesh => mesh.id === signSurface.drawable)
        const baseImage = images[signSurface.texture]
        if (signMesh && baseImage && signMesh.texture === signSurface.texture) {
          this.signBinding = {
            surface: signSurface,
            anchors: signSurface.hitUV.map(uv => bindMeshUV(signMesh, uv)),
            painter: new MascotSignPainter(baseImage, signSurface),
            value: null,
            focused: false
          }
        }
      }
    } catch (error) {
      this.dispose(false)
      throw error
    }
  }

  resize(cssWidth: number, cssHeight: number, pixelRatio = 1.5): void {
    this.cssWidth = Math.max(1, cssWidth)
    this.cssHeight = Math.max(1, cssHeight)
    this.width = Math.max(1, Math.round(this.cssWidth * pixelRatio))
    this.height = Math.max(1, Math.round(this.cssHeight * pixelRatio))
  }

  setSign(value: MascotSignValue | null, focused = false): void {
    if (!this.signBinding) return
    this.signBinding.value = value
    this.signBinding.focused = focused
  }

  setSignAlpha(alpha: number): void {
    this.signAlpha = Math.max(0, Math.min(1, alpha))
  }

  setPeekHover(amount: number): void {
    this.peekHover = Math.max(0, Math.min(1, amount))
  }

  signBounds(): MascotQuadBounds | null {
    if (!this.signBinding || !this.lastGeometry) return null
    const target = this.lastGeometry.find(item => item.mesh.id === this.signBinding!.surface.drawable)
    if (!target || target.opacity < 0.5) return null
    const projected = projectSurfaceQuad(
      target.points,
      this.signBinding.anchors,
      this.rig.bounds,
      this.width,
      this.height,
      this.boundsFit
    )
    const sx = this.cssWidth / this.width
    const sy = this.cssHeight / this.height
    return {
      quad: projected.quad.map(([x, y]) => [x * sx, y * sy]),
      x: projected.x * sx,
      y: projected.y * sy,
      width: projected.width * sx,
      height: projected.height * sy
    }
  }

  characterBounds(): MascotHullBounds | null {
    if (!this.lastGeometry) return null
    const points: [number, number][] = []
    const sx = this.cssWidth / this.width
    const sy = this.cssHeight / this.height
    for (const part of this.characterParts) {
      const target = this.lastGeometry.find(item => item.mesh.id === part.id)
      if (!target) continue
      const opacity = PEEK_CONCEALED_MESH_IDS.has(part.id) ? target.opacity * this.signAlpha : target.opacity
      if (opacity < 0.5) continue
      for (const vertexIdx of part.indices) {
        const projected = projectModelPoint(
          [target.points[vertexIdx * 2]!, target.points[vertexIdx * 2 + 1]!],
          this.rig.bounds,
          this.width,
          this.height,
          this.boundsFit
        )
        points.push([projected[0] * sx, projected[1] * sy])
      }
    }
    const hull = computeConvexHull(points)
    if (hull.length < 3) return null
    const xs = hull.map(pt => pt[0])
    const ys = hull.map(pt => pt[1])
    const minX = Math.min(...xs)
    const minY = Math.min(...ys)
    return {
      hull,
      x: minX,
      y: minY,
      width: Math.max(...xs) - minX,
      height: Math.max(...ys) - minY
    }
  }

  render(parameterValues: Record<string, number>): void {
    if (this.disposed || this.gl.isContextLost()) return
    const gl = this.gl
    if (this.canvas.width !== this.width || this.canvas.height !== this.height) {
      this.canvas.width = this.width
      this.canvas.height = this.height
    }
    gl.viewport(0, 0, this.width, this.height)
    gl.clearColor(0, 0, 0, 0)
    gl.stencilMask(255)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.STENCIL_BUFFER_BIT)
    gl.useProgram(this.program)
    gl.activeTexture(gl.TEXTURE0)
    gl.uniform1i(this.uniforms.atlas, 0)

    if (this.signBinding?.value) {
      const patch = this.signBinding.painter.paint(this.signBinding.value, this.signBinding.focused)
      const texIndex = this.signBinding.surface.texture
      const targetTexture = this.textures[texIndex]
      if (patch && targetTexture) {
        gl.bindTexture(gl.TEXTURE_2D, targetTexture)
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0)
        gl.texSubImage2D(
          gl.TEXTURE_2D,
          0,
          this.signBinding.painter.x,
          this.signBinding.painter.y,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          patch
        )
        if (this.textureMipmapped[texIndex]) {
          gl.generateMipmap(gl.TEXTURE_2D)
        }
      }
    }

    const [left, top, right, bottom] = resolveMascotCameraBounds(this.rig.bounds, this.boundsFit)
    const scale = Math.min(this.width / (right - left), this.height / (bottom - top))
    gl.uniform4f(
      this.uniforms.camera,
      (left + right) / 2,
      -(top + bottom) / 2,
      (2 * scale) / this.width,
      (2 * scale) / this.height
    )

    const evaluated = this.coreModel.evaluate(parameterValues)
    const peekGrip = 1 - this.signAlpha
    if (peekGrip > 0.001) {
      for (const item of evaluated) {
        const pawSpec = PEEK_PAW_TARGETS[item.mesh.id]
        if (!pawSpec) continue
        const pts = item.points
        let minX = Infinity
        let maxX = -Infinity
        let minY = Infinity
        let maxY = -Infinity
        for (let idx = 0; idx < pts.length; idx += 2) {
          const px = pts[idx]!
          const py = pts[idx + 1]!
          if (px < minX) minX = px
          if (px > maxX) maxX = px
          if (py < minY) minY = py
          if (py > maxY) maxY = py
        }
        const cx = (minX + maxX) * 0.5
        const cy = (minY + maxY) * 0.5
        const isUpperPaw = item.mesh.id === 'ArtMeshHandwearR'
        const theta = (pawSpec.angleRad - (isUpperPaw ? 0.05 : 0.02) * this.peekHover) * peekGrip
        const cosT = Math.cos(theta)
        const sinT = Math.sin(theta)
        const sc = 1 + (pawSpec.scale - 1) * peekGrip
        const hoverMicroLiftY = (isUpperPaw ? 36 : 18) * this.peekHover
        const tx = cx + (pawSpec.targetX - cx) * peekGrip
        const ty = cy + (pawSpec.targetY + hoverMicroLiftY - cy) * peekGrip
        for (let idx = 0; idx < pts.length; idx += 2) {
          const dx = (pts[idx]! - cx) * sc
          const dy = (pts[idx + 1]! - cy) * sc
          pts[idx] = tx + dx * cosT - dy * sinT
          pts[idx + 1] = ty + dx * sinT + dy * cosT
        }
      }
    }

    const ordered = peekGrip > 0.15
      ? [
          ...evaluated.filter(item => !(item.mesh.id in PEEK_PAW_TARGETS)),
          ...evaluated.filter(item => item.mesh.id in PEEK_PAW_TARGETS)
        ]
      : evaluated
    const byId = new Map(evaluated.map(item => [item.mesh.id, item]))
    this.lastGeometry = evaluated

    for (const item of evaluated) {
      const gpu = this.buffers.get(item.mesh.id)
      if (!gpu) continue
      gl.bindBuffer(gl.ARRAY_BUFFER, gpu.positions)
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, item.points)
    }

    const drawMesh = (item: CubismEvaluatedDrawable, opacityOverride?: number) => {
      const gpu = this.buffers.get(item.mesh.id)
      const texture = this.textures[item.mesh.texture]
      if (!gpu || !texture) return
      gl.bindBuffer(gl.ARRAY_BUFFER, gpu.positions)
      gl.enableVertexAttribArray(this.posAttr)
      gl.vertexAttribPointer(this.posAttr, 2, gl.FLOAT, false, 0, 0)
      gl.bindBuffer(gl.ARRAY_BUFFER, gpu.uvs)
      gl.enableVertexAttribArray(this.uvAttr)
      gl.vertexAttribPointer(this.uvAttr, 2, gl.FLOAT, false, 0, 0)
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gpu.indices)
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.uniform1f(this.uniforms.opacity, Math.max(0, Math.min(1, opacityOverride ?? item.opacity)))
      gl.uniform3fv(this.uniforms.multiply, item.multiply)
      gl.uniform3fv(this.uniforms.screen, item.screen)
      gl.drawElements(gl.TRIANGLES, item.mesh.indices.length, gl.UNSIGNED_SHORT, 0)
    }

    if (this.signAlpha > 0.001) {
      this.drawTorsoFill(byId)
    }

    for (const item of ordered) {
      const isConcealedInPeek = (this.signBinding && item.mesh.id === this.signBinding.surface.drawable) || PEEK_CONCEALED_MESH_IDS.has(item.mesh.id)
      const effectiveOpacity = isConcealedInPeek
        ? item.opacity * this.signAlpha
        : item.opacity
      if (effectiveOpacity <= 0.001) continue
      gl.uniform1i(this.uniforms.maskPass, 0)
      if (item.mesh.masks.length > 0) {
        gl.uniform1i(this.uniforms.maskPass, 1)
        gl.enable(gl.STENCIL_TEST)
        gl.stencilMask(255)
        gl.clear(gl.STENCIL_BUFFER_BIT)
        gl.colorMask(false, false, false, false)
        gl.stencilFunc(gl.ALWAYS, 1, 255)
        gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE)
        for (const maskId of item.mesh.masks) {
          const maskDrawable = byId.get(maskId)
          if (maskDrawable) drawMesh(maskDrawable)
        }
        gl.uniform1i(this.uniforms.maskPass, 0)
        gl.colorMask(true, true, true, true)
        gl.stencilMask(0)
        gl.stencilFunc(item.mesh.invertMask ? gl.NOTEQUAL : gl.EQUAL, 1, 255)
        gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP)
      } else {
        gl.disable(gl.STENCIL_TEST)
      }
      drawMesh(item, effectiveOpacity)
    }
    gl.disable(gl.STENCIL_TEST)
    gl.stencilMask(255)
  }

  /**
   * 补齐 SG1 原始白底导出时省略的一字肩白色上衣网格（位于 `order: 0` 木牌、双爪、锁骨与金色沙漏后方），
   * 顶点直接锚定当帧骨骼求值后的锁骨、双爪与木牌坐标，在浅色与深色模式下均保持完整身体剪影。
   */
  private drawTorsoFill(byId: Map<string, CubismEvaluatedDrawable>): void {
    const topwear = byId.get('ArtMeshTopwear')
    const sign = byId.get('ArtMeshObjects')
    const pawR = byId.get('ArtMeshHandwearR')
    const pawL = byId.get('ArtMeshHandwearL')
    if (!topwear || !sign || !pawR || !pawL || topwear.opacity <= 0.01) return

    let twLeftX = Infinity
    let twLeftY = 0
    let twRightX = -Infinity
    let twRightY = 0
    let twMinY = Infinity
    let twMaxY = -Infinity
    for (let idx = 0; idx < topwear.points.length; idx += 2) {
      const px = topwear.points[idx]!
      const py = topwear.points[idx + 1]!
      if (px < twLeftX) {
        twLeftX = px
        twLeftY = py
      }
      if (px > twRightX) {
        twRightX = px
        twRightY = py
      }
      if (py < twMinY) twMinY = py
      if (py > twMaxY) twMaxY = py
    }

    const measureBounds = (pts: Float32Array): [number, number, number, number] => {
      let minX = Infinity
      let maxX = -Infinity
      let minY = Infinity
      let maxY = -Infinity
      for (let idx = 0; idx < pts.length; idx += 2) {
        const px = pts[idx]!
        const py = pts[idx + 1]!
        if (px < minX) minX = px
        if (px > maxX) maxX = px
        if (py < minY) minY = py
        if (py > maxY) maxY = py
      }
      return [minX, maxX, minY, maxY]
    }

    const [obMinX, obMaxX, obMinY, obMaxY] = measureBounds(sign.points)
    const [prMinX, prMaxX, prMinY, prMaxY] = measureBounds(pawR.points)
    const [plMinX, plMaxX, plMinY, plMaxY] = measureBounds(pawL.points)

    const twSpanX = twRightX - twLeftX
    const twSpanY = twMaxY - twMinY
    const obSpanX = obMaxX - obMinX
    const obSpanY = obMaxY - obMinY
    const prSpanX = prMaxX - prMinX
    const prSpanY = prMaxY - prMinY
    const plSpanX = plMaxX - plMinX
    const plSpanY = plMaxY - plMinY

    const pawLeftInnerX = prMinX + prSpanX * 0.68
    const pawRightCenterX = plMinX + plSpanX * 0.48
    const out = this.torsoScratch
    const setPoint = (slot: number, x: number, y: number) => {
      out[slot * 2] = x
      out[slot * 2 + 1] = y
    }

    setPoint(1, twLeftX + twSpanX * 0.22, twMinY + twSpanY * 0.36)
    setPoint(2, twRightX - twSpanX * 0.18, twMinY + twSpanY * 0.4)
    setPoint(3, twRightX + 10, twRightY - 2)
    setPoint(4, twRightX + (pawRightCenterX - twRightX) * 0.78, twRightY + (plMaxY - twRightY) * 0.88)
    setPoint(5, plMinX + plSpanX * 0.46, plMaxY - plSpanY * 0.3)
    setPoint(6, obMinX + obSpanX * 0.78, obMaxY - obSpanY * 0.32)
    setPoint(7, obMinX + obSpanX * 0.5, obMaxY - obSpanY * 0.38)
    setPoint(8, obMinX + obSpanX * 0.22, obMaxY - obSpanY * 0.36)
    setPoint(9, pawLeftInnerX, prMaxY - prSpanY * 0.24)
    setPoint(10, twLeftX + (pawLeftInnerX - twLeftX) * 0.6, twLeftY + (prMaxY - twLeftY) * 0.56)
    setPoint(11, twLeftX - 6, twLeftY + 2)

    let sumX = 0
    let sumY = 0
    for (let slot = 1; slot <= TORSO_PERIMETER_COUNT; slot++) {
      sumX += out[slot * 2]!
      sumY += out[slot * 2 + 1]!
    }
    setPoint(0, sumX / TORSO_PERIMETER_COUNT, sumY / TORSO_PERIMETER_COUNT)

    const gl = this.gl
    gl.disable(gl.STENCIL_TEST)
    gl.uniform1i(this.uniforms.maskPass, 0)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.torsoBuffers.positions)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, out)
    gl.enableVertexAttribArray(this.posAttr)
    gl.vertexAttribPointer(this.posAttr, 2, gl.FLOAT, false, 0, 0)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.torsoBuffers.uvs)
    gl.enableVertexAttribArray(this.uvAttr)
    gl.vertexAttribPointer(this.uvAttr, 2, gl.FLOAT, false, 0, 0)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.torsoBuffers.indices)
    gl.bindTexture(gl.TEXTURE_2D, this.torsoTexture)
    gl.uniform1f(this.uniforms.opacity, Math.max(0, Math.min(1, topwear.opacity * this.signAlpha)))
    gl.uniform3fv(this.uniforms.multiply, NEUTRAL_MULTIPLY)
    gl.uniform3fv(this.uniforms.screen, NEUTRAL_SCREEN)
    gl.drawElements(gl.TRIANGLES, TORSO_FAN_INDICES.length, gl.UNSIGNED_SHORT, 0)
  }

  dispose(loseContext = true): void {
    if (this.disposed) return
    this.disposed = true
    const gl = this.gl
    for (const gpu of this.buffers.values()) {
      gl.deleteBuffer(gpu.positions)
      gl.deleteBuffer(gpu.uvs)
      gl.deleteBuffer(gpu.indices)
    }
    if (this.torsoBuffers) {
      gl.deleteBuffer(this.torsoBuffers.positions)
      gl.deleteBuffer(this.torsoBuffers.uvs)
      gl.deleteBuffer(this.torsoBuffers.indices)
    }
    if (this.torsoTexture) gl.deleteTexture(this.torsoTexture)
    for (const texture of this.textures) gl.deleteTexture(texture)
    if (this.program) gl.deleteProgram(this.program)
    this.buffers.clear()
    this.textures.length = 0
    if (loseContext) gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
