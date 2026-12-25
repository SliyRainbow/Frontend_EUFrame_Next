/**
 * 纯前端高分屏（3x Retina）邮票风分享海报 Canvas 渲染引擎。
 *
 * 设计要点：
 * 1. 邮票齿孔异形裁切与满幅封面：采用数学对称的四周半圆邮票齿孔闭合路径与透明背景投影，
 *    顶部留出紧凑邮票白边后将封面铺满画幅，不叠加遮挡封面的类型角标。
 * 2. 严格复用站内受控媒体读取契约（`resolveMediaReadRequest` + `readBoundedResponse`）：
 *    - 站内媒体资产经后端控制面 `POST /api/v1/media/{id}/grants`（`PREVIEW` 许可）完成分级鉴权与预览限流；
 *    - 严格按后端签发的 `credentials`（同域网关 `include` / 开放或外部链接 `omit`）及 `headers` 请求数据面，绝不盲目跨域透传 Cookie；
 *    - 使用 `cache: 'no-store'` 隔离普通 `<img>` 缓存且不在模块级持久缓存已解码图像，确保每次生成实时重验权限、不跨会话残留受限素材。
 * 3. 跟随当前站点主题色阶与高识别率二维码：二维码区始终保持纯白静区垫片，保证微信、QQ 秒级识别。
 */
import { encode } from 'uqr'
import type { SharePosterKind, SharePosterPayload, SharePosterTheme } from '../composables/ui/useSharePoster'
import { resolveMediaReadRequest } from '../features/media/api/read'
import { readBoundedResponse } from './responseBody'
import { safeImageUrl } from './safeUrl'

export interface SharePosterSiteBrand {
  siteName: string
  slogan?: string
  logoUrl?: string
}

export interface SharePosterLabels {
  scanHint: string
  anonymousAuthor: string
  emptyExcerpt: string
}

export interface RenderSharePosterOptions {
  payload: SharePosterPayload
  site: SharePosterSiteBrand
  labels: SharePosterLabels
  theme: SharePosterTheme
  /** 邮票主体宽度（默认 384px = 24 × 16px 齿距，乘以 scale=3 输出高清图） */
  width?: number
  scale?: number
  apiBase?: string
  signal?: AbortSignal
}

export interface RenderedSharePoster {
  blob: Blob
  dataUrl: string
  width: number
  height: number
}

interface PosterPalette {
  paperBg: string
  paperStroke: string
  stageBgTop: string
  stageBgBottom: string
  innerFrame: string
  quoteBg: string
  quoteMark: string
  primary: string
  primaryContainer: string
  onPrimaryContainer: string
  priceText: string
  textMain: string
  textMuted: string
  textSubtle: string
  divider: string
}

const LIGHT_PALETTE: PosterPalette = {
  paperBg: '#FFFBFF',
  paperStroke: 'rgba(101, 85, 143, 0.16)',
  stageBgTop: '#EDE6FA',
  stageBgBottom: '#DCD0F4',
  innerFrame: 'rgba(29, 25, 43, 0.08)',
  quoteBg: '#F6F1FA',
  quoteMark: 'rgba(101, 85, 143, 0.18)',
  primary: '#65558F',
  primaryContainer: '#EADDFF',
  onPrimaryContainer: '#21005D',
  priceText: '#B3261E',
  textMain: '#1D1B20',
  textMuted: '#49454F',
  textSubtle: '#79747E',
  divider: 'rgba(121, 116, 126, 0.28)'
}

const DARK_PALETTE: PosterPalette = {
  paperBg: '#1F1B28',
  paperStroke: 'rgba(208, 188, 255, 0.2)',
  stageBgTop: '#332B42',
  stageBgBottom: '#241E30',
  innerFrame: 'rgba(255, 255, 255, 0.1)',
  quoteBg: '#292334',
  quoteMark: 'rgba(208, 188, 255, 0.22)',
  primary: '#D0BCFF',
  primaryContainer: '#4F378B',
  onPrimaryContainer: '#EADDFF',
  priceText: '#FFB4AB',
  textMain: '#F3EDF7',
  textMuted: '#CAC4D0',
  textSubtle: '#938F99',
  divider: 'rgba(147, 143, 153, 0.3)'
}

const FONT_SANS = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, -apple-system, sans-serif'
const STAMP_PITCH = 16
const STAMP_TOOTH_RADIUS = 4.2
const IMAGE_LOAD_TIMEOUT_MS = 2500
const MAX_POSTER_IMAGE_BYTES = 25 * 1024 * 1024

/** 清理正文摘录中的多余空白、表情短码并截断至合理长度。 */
export function normalizePosterExcerpt(raw: string | null | undefined, maxChars = 140): string {
  if (!raw) return ''
  const cleaned = raw
    .replace(/\[[^\][\r\n]{1,24}:[^\][\r\n]{1,32}\]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (cleaned.length <= maxChars) return cleaned
  return `${cleaned.slice(0, maxChars).trimEnd()}…`
}

/** 按像素宽度对中英文混排文本执行折行，遵循中文避头点规则并在超出最大行数时追加省略号。 */
export function wrapCanvasLines(
  ctx: Pick<CanvasRenderingContext2D, 'measureText'>,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const normalized = text.replace(/\r\n/g, '\n').trim()
  if (!normalized || maxLines <= 0 || maxWidth <= 0) return []

  const paragraphs = normalized.split('\n').map(line => line.trim()).filter(Boolean)
  const lines: string[] = []

  const tokenize = (segment: string): string[] =>
    segment.match(/[A-Za-z0-9._~:/?#[\]@!$&'()*+,;=%-]+[，。、；：！？,.!?;:）》」』】]*|\s+|.[，。、；：！？,.!?;:）》」』】]*/gu) ?? []

  for (let pIndex = 0; pIndex < paragraphs.length; pIndex++) {
    const tokens = tokenize(paragraphs[pIndex]!)
    let current = ''

    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i]!
      if (!current && /^\s+$/.test(token)) continue
      const candidate = current + token
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate
        continue
      }

      if (current) {
        lines.push(current.trimEnd())
        if (lines.length >= maxLines) {
          return ellipsizeLastLine(ctx, lines, maxWidth)
        }
        current = token.trimStart()
      } else {
        current = token
      }

      while (current && ctx.measureText(current).width > maxWidth) {
        let sliceLen = current.length - 1
        while (sliceLen > 1 && ctx.measureText(current.slice(0, sliceLen)).width > maxWidth) {
          sliceLen--
        }
        lines.push(current.slice(0, sliceLen))
        current = current.slice(sliceLen)
        if (lines.length >= maxLines) {
          if (current) return ellipsizeLastLine(ctx, lines, maxWidth, true)
          return lines
        }
      }
    }

    if (current.trim()) {
      lines.push(current.trimEnd())
      if (lines.length >= maxLines) {
        const hasRemainingParagraphs = pIndex < paragraphs.length - 1
        return hasRemainingParagraphs ? ellipsizeLastLine(ctx, lines, maxWidth, true) : lines
      }
    }
  }

  return lines
}

function ellipsizeLastLine(
  ctx: Pick<CanvasRenderingContext2D, 'measureText'>,
  lines: string[],
  maxWidth: number,
  forceEllipsis = true
): string[] {
  if (!lines.length || !forceEllipsis) return lines
  const lastIndex = lines.length - 1
  let last = lines[lastIndex]!.replace(/[，。、；：,.!?;:\s]+$/u, '')
  while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) {
    last = last.slice(0, -1)
  }
  lines[lastIndex] = `${last}…`
  return lines
}

function fastForwardAnimatedSvg(svgText: string): string {
  const overrideStyle = '<style>*,*::before,*::after{animation-delay:-9999s!important;animation-duration:0.001s!important;transition:none!important}</style>'
  const closeIdx = svgText.lastIndexOf('</svg>')
  if (closeIdx === -1) return svgText
  return `${svgText.slice(0, closeIdx)}${overrideStyle}</svg>`
}

function decodeImageElement(
  url: string,
  crossOrigin: 'anonymous' | null,
  signal: AbortSignal
): Promise<HTMLImageElement> {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Aborted', 'AbortError'))
      return
    }
    const element = new Image()
    const cleanup = () => {
      signal.removeEventListener('abort', onAbort)
    }
    const onAbort = () => {
      element.src = ''
      cleanup()
      reject(new DOMException('Aborted', 'AbortError'))
    }
    signal.addEventListener('abort', onAbort, { once: true })
    if (crossOrigin) element.crossOrigin = crossOrigin
    element.decoding = 'async'
    element.onload = () => {
      cleanup()
      resolve(element)
    }
    element.onerror = () => {
      cleanup()
      reject(new Error('Image decode failed'))
    }
    element.src = url
  })
}

/**
 * 按与字幕/歌词读取器（`features/media/api/files.ts`）一致的受控流程加载海报图片：
 * - 站内媒体资产先经 `resolveMediaReadRequest` 换取实时鉴权许可（受分级权限与预览限流保护）；
 * - 严格按许可指定的 `credentials`、`headers` 与 `cache: 'no-store'` 读取字节流并校验体积上限；
 * - 外部非存储白名单图片（如历史 QQ 头像）回退至 `<img>` 匿名 CORS 通道读取。
 */
async function loadAuthorizedImage(
  rawUrl: string | null | undefined,
  apiBase?: string,
  callerSignal?: AbortSignal
): Promise<HTMLImageElement | null> {
  const safe = safeImageUrl(rawUrl)
  if (!safe || typeof window === 'undefined' || callerSignal?.aborted) return null

  const controller = new AbortController()
  const forwardAbort = () => controller.abort(callerSignal?.reason)
  callerSignal?.addEventListener('abort', forwardAbort, { once: true })
  const timer = setTimeout(
    () => controller.abort(new DOMException('Timeout', 'AbortError')),
    IMAGE_LOAD_TIMEOUT_MS
  )

  let objectUrl: string | null = null
  try {
    const absoluteUrl = safe.startsWith('/') ? new URL(safe, window.location.origin).href : safe
    const sameOrigin = absoluteUrl.startsWith(`${window.location.origin}/`)
    const isSvg = safe.toLowerCase().endsWith('.svg')

    const access = await resolveMediaReadRequest(safe, {
      apiBase,
      signal: controller.signal,
      silent: true
    })
    if (controller.signal.aborted) return null

    // 站内静态资源或已换取网关许可的站内媒体，均位于 CSP connect-src 允许范围内，按受控字节读取
    if (sameOrigin || access.url !== safe) {
      const targetUrl = access.url.startsWith('/')
        ? new URL(access.url, window.location.origin).href
        : access.url
      const response = await fetch(targetUrl, {
        method: access.method,
        headers: access.headers,
        credentials: sameOrigin && access.url === safe ? 'same-origin' : access.credentials,
        cache: 'no-store',
        signal: controller.signal
      })
      if (!response.ok) {
        await response.body?.cancel().catch(() => undefined)
        return null
      }
      const contentType = (response.headers.get('content-type') || '').split(';')[0]?.trim().toLowerCase() || ''
      const bytes = await readBoundedResponse(response, MAX_POSTER_IMAGE_BYTES, controller.signal)
      let blob: Blob
      if (contentType === 'image/svg+xml' || isSvg) {
        const svgText = new TextDecoder('utf-8').decode(bytes)
        blob = new Blob([fastForwardAnimatedSvg(svgText)], { type: 'image/svg+xml;charset=utf-8' })
      } else {
        blob = new Blob([bytes.buffer as ArrayBuffer], { type: contentType || 'image/png' })
      }
      objectUrl = URL.createObjectURL(blob)
      return await decodeImageElement(objectUrl, null, controller.signal)
    }

    // 外部第三方 HTTPS 图片（不在 connect-src 内）通过 img-src 匿名 CORS 解码，不附带任何站点凭据
    return await decodeImageElement(absoluteUrl, 'anonymous', controller.signal)
  } catch {
    return null
  } finally {
    clearTimeout(timer)
    callerSignal?.removeEventListener('abort', forwardAbort)
    if (objectUrl) URL.revokeObjectURL(objectUrl)
  }
}

function drawRoundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2))
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

/**
 * 构建四周带均匀半圆内凹齿孔的邮票闭合路径（宽高对齐 STAMP_PITCH 的整数倍）。
 */
function traceStampCardPath(
  ctx: CanvasRenderingContext2D,
  left: number,
  top: number,
  width: number,
  height: number,
  pitch = STAMP_PITCH,
  toothRadius = STAMP_TOOTH_RADIUS,
  cornerRadius = 6
) {
  const right = left + width
  const bottom = top + height

  ctx.beginPath()
  ctx.moveTo(left + cornerRadius, top)

  for (let cx = left + pitch; cx <= right - pitch; cx += pitch) {
    ctx.lineTo(cx - toothRadius, top)
    ctx.arc(cx, top, toothRadius, Math.PI, 0, true)
  }
  ctx.lineTo(right - cornerRadius, top)
  ctx.arcTo(right, top, right, top + cornerRadius, cornerRadius)

  for (let cy = top + pitch; cy <= bottom - pitch; cy += pitch) {
    ctx.lineTo(right, cy - toothRadius)
    ctx.arc(right, cy, toothRadius, -Math.PI / 2, Math.PI / 2, true)
  }
  ctx.lineTo(right, bottom - cornerRadius)
  ctx.arcTo(right, bottom, right - cornerRadius, bottom, cornerRadius)

  for (let cx = right - pitch; cx >= left + pitch; cx -= pitch) {
    ctx.lineTo(cx + toothRadius, bottom)
    ctx.arc(cx, bottom, toothRadius, 0, Math.PI, true)
  }
  ctx.lineTo(left + cornerRadius, bottom)
  ctx.arcTo(left, bottom, left, bottom - cornerRadius, cornerRadius)

  for (let cy = bottom - pitch; cy >= top + pitch; cy -= pitch) {
    ctx.lineTo(left, cy + toothRadius)
    ctx.arc(left, cy, toothRadius, Math.PI / 2, -Math.PI / 2, true)
  }
  ctx.lineTo(left, top + cornerRadius)
  ctx.arcTo(left, top, left + cornerRadius, top, cornerRadius)
  ctx.closePath()
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const iw = img.naturalWidth || img.width || 1
  const ih = img.naturalHeight || img.height || 1
  const scale = Math.max(w / iw, h / ih)
  const sw = w / scale
  const sh = h / scale
  const sx = (iw - sw) / 2
  const sy = (ih - sh) / 2
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h)
}

function drawQrCode(
  ctx: CanvasRenderingContext2D,
  url: string,
  boxX: number,
  boxY: number,
  boxSize: number
) {
  ctx.save()
  drawRoundedRect(ctx, boxX, boxY, boxSize, boxSize, 10)
  ctx.fillStyle = '#FFFFFF'
  ctx.fill()
  ctx.strokeStyle = 'rgba(29, 25, 43, 0.08)'
  ctx.lineWidth = 1
  ctx.stroke()

  const qr = encode(url || 'https://eqmemory.cn', { ecc: 'M', border: 0 })
  const count = Math.max(1, qr.size)
  const pad = 6
  const inner = boxSize - pad * 2
  const cell = inner / count
  const originX = boxX + pad
  const originY = boxY + pad

  ctx.fillStyle = '#1D192B'
  for (let r = 0; r < count; r++) {
    const row = qr.data[r]
    if (!row) continue
    for (let c = 0; c < count; c++) {
      if (!row[c]) continue
      const mx = originX + c * cell
      const my = originY + r * cell
      ctx.fillRect(mx - 0.15, my - 0.15, cell + 0.3, cell + 0.3)
    }
  }
  ctx.restore()
}

function drawKindPlaceholderPattern(
  ctx: CanvasRenderingContext2D,
  kind: SharePosterKind,
  x: number,
  y: number,
  w: number,
  h: number,
  palette: PosterPalette
) {
  const grad = ctx.createLinearGradient(x, y, x + w, y + h)
  grad.addColorStop(0, palette.stageBgTop)
  grad.addColorStop(1, palette.stageBgBottom)
  ctx.fillStyle = grad
  ctx.fillRect(x, y, w, h)

  ctx.save()
  ctx.globalAlpha = 0.3
  ctx.fillStyle = palette.primaryContainer
  ctx.beginPath()
  ctx.arc(x + w * 0.8, y + h * 0.25, Math.min(w, h) * 0.36, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()

  const symbolMap: Record<SharePosterKind, string> = {
    VIDEO: '▶',
    MUSIC: '♫',
    GALLERY: '❖',
    LITERATURE: '§',
    GAME: '✦',
    FORUM: '#',
    PRODUCT: '◈'
  }
  ctx.save()
  ctx.fillStyle = palette.primary
  ctx.globalAlpha = 0.42
  ctx.font = `700 42px ${FONT_SANS}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(symbolMap[kind], x + w / 2, y + h / 2)
  ctx.restore()
}

function readCssToken(style: CSSStyleDeclaration | null, name: string, fallback: string): string {
  const value = style?.getPropertyValue(name)?.trim()
  return value || fallback
}

/**
 * 跟随当前站点主题色与浅/深色模式动态解析邮票配色令牌（支持用户自定义主题色）。
 */
function resolveThemePalette(theme: SharePosterTheme): PosterPalette {
  const base = theme === 'dark' ? DARK_PALETTE : LIGHT_PALETTE
  if (typeof document === 'undefined' || typeof getComputedStyle !== 'function') return base
  const style = getComputedStyle(document.documentElement)
  const primary = readCssToken(style, '--md-sys-color-primary', base.primary)
  const primaryContainer = readCssToken(style, '--md-sys-color-primary-container', base.primaryContainer)
  const onPrimaryContainer = readCssToken(style, '--md-sys-color-on-primary-container', base.onPrimaryContainer)
  const paperBg = readCssToken(
    style,
    theme === 'dark' ? '--md-sys-color-surface-container' : '--md-sys-color-surface-container-lowest',
    base.paperBg
  )
  const stageBgTop = readCssToken(style, '--md-sys-color-surface-container-high', base.stageBgTop)
  const stageBgBottom = readCssToken(style, '--md-sys-color-surface-container-highest', base.stageBgBottom)
  const quoteBg = readCssToken(style, '--md-sys-color-surface-container-low', base.quoteBg)
  const textMain = readCssToken(style, '--md-sys-color-on-surface', base.textMain)
  const textMuted = readCssToken(style, '--md-sys-color-on-surface-variant', base.textMuted)
  const outlineVariant = readCssToken(style, '--md-sys-color-outline-variant', '')

  return {
    ...base,
    paperBg,
    paperStroke: outlineVariant || base.paperStroke,
    stageBgTop,
    stageBgBottom,
    quoteBg,
    primary,
    primaryContainer,
    onPrimaryContainer,
    textMain,
    textMuted
  }
}

export async function renderSharePoster(options: RenderSharePosterOptions): Promise<RenderedSharePoster> {
  const {
    payload,
    site,
    labels,
    theme,
    width = 384,
    scale = 3,
    apiBase,
    signal
  } = options
  const palette = resolveThemePalette(theme)

  const [coverImg, avatarImg, logoImg] = await Promise.all([
    loadAuthorizedImage(payload.coverUrl, apiBase, signal),
    loadAuthorizedImage(payload.authorAvatarUrl, apiBase, signal),
    loadAuthorizedImage(site.logoUrl, apiBase, signal)
  ])

  const stampWidth = Math.round(width / STAMP_PITCH) * STAMP_PITCH
  const shadowBleed = 20
  const stampRim = 12
  const bodyPadX = 20
  const stageWidth = stampWidth - stampRim * 2
  const textWidth = stampWidth - bodyPadX * 2

  const measureCanvas = document.createElement('canvas')
  const mctx = measureCanvas.getContext('2d')
  if (!mctx) throw new Error('Canvas 2D context is unavailable')

  const excerptText = normalizePosterExcerpt(payload.summary, 110)
  const useEditorialQuoteStage = !coverImg && (payload.kind === 'LITERATURE' || payload.kind === 'FORUM')

  // 1. 计算满幅邮票画芯高度与正文动态高度
  let stageHeight: number
  let quoteLines: string[] = []
  const quoteLineHeight = 23
  if (useEditorialQuoteStage) {
    mctx.font = `400 14px ${FONT_SANS}`
    quoteLines = wrapCanvasLines(mctx, excerptText || labels.emptyExcerpt, stageWidth - 36, 5)
    stageHeight = 46 + Math.max(2, quoteLines.length) * quoteLineHeight + 22
  } else if (payload.kind === 'MUSIC' || payload.kind === 'PRODUCT') {
    stageHeight = Math.round(stageWidth * 0.88)
  } else {
    stageHeight = Math.round((stageWidth * 10) / 16)
  }

  mctx.font = `700 19px ${FONT_SANS}`
  const titleLines = wrapCanvasLines(mctx, payload.title || site.siteName, textWidth, 2)
  const titleLineHeight = 27
  const titleBlockHeight = Math.max(1, titleLines.length) * titleLineHeight

  let bodyExcerptLines: string[] = []
  const bodyExcerptLineHeight = 20
  if (!useEditorialQuoteStage && excerptText) {
    mctx.font = `400 12.5px ${FONT_SANS}`
    bodyExcerptLines = wrapCanvasLines(mctx, excerptText, textWidth, 2)
  }

  const priceLabel = payload.kind === 'PRODUCT' ? (payload.priceLabel?.trim() || '') : ''
  const priceRowHeight = priceLabel ? 28 : 0
  const bodyExcerptHeight = bodyExcerptLines.length ? 8 + bodyExcerptLines.length * bodyExcerptLineHeight : 0
  const authorRowHeight = 32
  const footerHeight = 88

  const rawStampHeight = stampRim
    + stageHeight
    + 16
    + priceRowHeight
    + titleBlockHeight
    + bodyExcerptHeight
    + 14
    + authorRowHeight
    + 14
    + footerHeight
    + 14

  const stampHeight = Math.ceil(rawStampHeight / STAMP_PITCH) * STAMP_PITCH
  const canvasLogicalWidth = stampWidth + shadowBleed * 2
  const canvasLogicalHeight = stampHeight + shadowBleed * 2

  const canvas = document.createElement('canvas')
  canvas.width = Math.round(canvasLogicalWidth * scale)
  canvas.height = Math.round(canvasLogicalHeight * scale)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D context is unavailable')
  ctx.scale(scale, scale)

  const cardLeft = shadowBleed
  const cardTop = shadowBleed

  // 2. 绘制透明底上的异形邮票纸张与立体纸张投影
  ctx.save()
  ctx.shadowColor = theme === 'dark' ? 'rgba(0, 0, 0, 0.62)' : 'rgba(24, 18, 44, 0.22)'
  ctx.shadowBlur = 22
  ctx.shadowOffsetY = 7
  traceStampCardPath(ctx, cardLeft, cardTop, stampWidth, stampHeight)
  ctx.fillStyle = palette.paperBg
  ctx.fill()
  ctx.restore()

  ctx.save()
  traceStampCardPath(ctx, cardLeft, cardTop, stampWidth, stampHeight)
  ctx.strokeStyle = palette.paperStroke
  ctx.lineWidth = 1.2
  ctx.stroke()
  ctx.restore()

  // 3. 顶部纯净满幅邮票画芯区（不叠加类型角标，完整保留封面视觉）
  const stageX = cardLeft + stampRim
  const stageY = cardTop + stampRim

  if (useEditorialQuoteStage) {
    drawRoundedRect(ctx, stageX, stageY, stageWidth, stageHeight, 6)
    ctx.fillStyle = palette.quoteBg
    ctx.fill()
    ctx.strokeStyle = palette.innerFrame
    ctx.lineWidth = 1
    ctx.stroke()

    ctx.fillStyle = palette.quoteMark
    ctx.font = `700 50px Georgia, serif`
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.fillText('“', stageX + 14, stageY + 6)

    ctx.fillStyle = palette.textMuted
    ctx.font = `400 14px ${FONT_SANS}`
    quoteLines.forEach((line, index) => {
      ctx.fillText(line, stageX + 18, stageY + 42 + index * quoteLineHeight)
    })
  } else {
    ctx.save()
    drawRoundedRect(ctx, stageX, stageY, stageWidth, stageHeight, 6)
    ctx.clip()
    if (coverImg) {
      drawImageCover(ctx, coverImg, stageX, stageY, stageWidth, stageHeight)
    } else {
      drawKindPlaceholderPattern(ctx, payload.kind, stageX, stageY, stageWidth, stageHeight, palette)
    }
    ctx.restore()

    ctx.save()
    drawRoundedRect(ctx, stageX, stageY, stageWidth, stageHeight, 6)
    ctx.strokeStyle = palette.innerFrame
    ctx.lineWidth = 1
    ctx.stroke()
    ctx.restore()
  }

  let cursorY = stageY + stageHeight + 16
  const textX = cardLeft + bodyPadX

  // 4. 商品价格（仅商品展示）
  if (priceLabel) {
    ctx.fillStyle = palette.priceText
    ctx.font = `700 20px ${FONT_SANS}`
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.fillText(priceLabel, textX, cursorY)
    cursorY += priceRowHeight
  }

  // 5. 标题与精简两行简介
  ctx.fillStyle = palette.textMain
  ctx.font = `700 19px ${FONT_SANS}`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, textX, cursorY + idx * titleLineHeight)
  })
  cursorY += titleBlockHeight

  if (bodyExcerptLines.length) {
    cursorY += 8
    ctx.fillStyle = palette.textMuted
    ctx.font = `400 12.5px ${FONT_SANS}`
    bodyExcerptLines.forEach((line, idx) => {
      ctx.fillText(line, textX, cursorY + idx * bodyExcerptLineHeight)
    })
    cursorY += bodyExcerptLines.length * bodyExcerptLineHeight
  }

  cursorY += 14

  // 6. 单行轻量作者署名与日期
  const avatarSize = 24
  const avatarCenterY = cursorY + authorRowHeight / 2
  const avatarY = avatarCenterY - avatarSize / 2
  const authorLabel = payload.authorName?.trim() || labels.anonymousAuthor

  ctx.save()
  ctx.beginPath()
  ctx.arc(textX + avatarSize / 2, avatarCenterY, avatarSize / 2, 0, Math.PI * 2)
  ctx.clip()
  if (avatarImg) {
    drawImageCover(ctx, avatarImg, textX, avatarY, avatarSize, avatarSize)
  } else {
    ctx.fillStyle = palette.primaryContainer
    ctx.fillRect(textX, avatarY, avatarSize, avatarSize)
    ctx.fillStyle = palette.onPrimaryContainer
    ctx.font = `700 11.5px ${FONT_SANS}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(authorLabel.slice(0, 1).toUpperCase(), textX + avatarSize / 2, avatarCenterY + 0.5)
  }
  ctx.restore()

  const dateText = payload.publishedAt?.trim() || ''
  ctx.font = `400 11.5px ${FONT_SANS}`
  const dateWidth = dateText ? ctx.measureText(dateText).width + 10 : 0
  if (dateText) {
    ctx.fillStyle = palette.textSubtle
    ctx.textAlign = 'right'
    ctx.textBaseline = 'middle'
    ctx.fillText(dateText, textX + textWidth, avatarCenterY)
  }

  ctx.fillStyle = palette.textMain
  ctx.font = `600 13px ${FONT_SANS}`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  const maxAuthorW = Math.max(80, textWidth - avatarSize - 8 - dateWidth)
  const [authorLine] = wrapCanvasLines(ctx, authorLabel, maxAuthorW, 1)
  ctx.fillText(authorLine || authorLabel, textX + avatarSize + 8, avatarCenterY)

  // 7. 底部副券齿线与品牌扫码区
  const footerDividerY = cardTop + stampHeight - footerHeight - 14
  ctx.save()
  ctx.strokeStyle = palette.divider
  ctx.lineWidth = 1
  ctx.setLineDash([4, 4])
  ctx.beginPath()
  ctx.moveTo(stageX + 4, footerDividerY)
  ctx.lineTo(stageX + stageWidth - 4, footerDividerY)
  ctx.stroke()
  ctx.restore()

  const qrSize = 74
  const qrX = textX + textWidth - qrSize
  const qrY = footerDividerY + Math.round((footerHeight + 14 - qrSize) / 2)
  drawQrCode(ctx, payload.url || '', qrX, qrY, qrSize)

  const brandMaxW = textWidth - qrSize - 16
  let brandY = qrY + 10

  if (logoImg) {
    const lw = logoImg.naturalWidth || logoImg.width || 120
    const lh = logoImg.naturalHeight || logoImg.height || 36
    const targetH = 28
    const targetW = Math.min(brandMaxW, (lw / lh) * targetH)
    const adjustedH = (lh / lw) * targetW
    ctx.drawImage(logoImg, textX, brandY, targetW, adjustedH)
    brandY += adjustedH + 10
  } else {
    ctx.fillStyle = palette.textMain
    ctx.font = `700 16px ${FONT_SANS}`
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    const [brandLine] = wrapCanvasLines(ctx, site.siteName || 'EUFrame', brandMaxW, 1)
    ctx.fillText(brandLine || 'EUFrame', textX, brandY)
    brandY += 24
  }

  ctx.fillStyle = palette.textSubtle
  ctx.font = `400 11px ${FONT_SANS}`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  const [hintLine] = wrapCanvasLines(ctx, labels.scanHint, brandMaxW, 1)
  if (hintLine) {
    ctx.fillText(hintLine, textX, brandY)
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((output) => {
      if (output) resolve(output)
      else reject(new Error('Poster PNG export failed'))
    }, 'image/png')
  })
  const dataUrl = URL.createObjectURL(blob)

  return {
    blob,
    dataUrl,
    width: canvas.width,
    height: canvas.height
  }
}
