/**
 * 背景图案：几种画好的小图块，平铺成整站背景，颜色取自配色（浅色、深色各用各的主色）。
 *
 * <p>图块是这里写死的 SVG，只有颜色由参数决定，且只认 #rrggbb；整段经 encodeURIComponent 编进 data: 地址，
 * 拼进样式里不会带出引号或括号。</p>
 */
import { isHexColor } from '../../../utils/color'
import type { BackgroundPattern } from './theme-settings'

interface Tile {
  width: number
  height: number
  /** 描边还是填充 */
  paint: 'stroke' | 'fill'
  shapes: string
}

const TILES: Record<BackgroundPattern, Tile> = {
  DOTS: { width: 20, height: 20, paint: 'fill', shapes: '<circle cx="10" cy="10" r="1.8"/>' },
  GRID: { width: 24, height: 24, paint: 'stroke', shapes: '<path d="M24 0H0v24" stroke-width="1"/>' },
  DIAGONAL: { width: 16, height: 16, paint: 'stroke', shapes: '<path d="M-4 4l8-8M0 16 16 0M12 20l8-8" stroke-width="1.5"/>' },
  WAVES: { width: 40, height: 16, paint: 'stroke', shapes: '<path d="M0 8q10-8 20 0t20 0" stroke-width="1.5"/>' },
  HEXAGONS: { width: 32, height: 28, paint: 'stroke', shapes: '<path d="M24 14l-4 6.9h-8L8 14l4-6.9h8z" stroke-width="1.2"/>' },
  STARS: {
    width: 40,
    height: 40,
    paint: 'fill',
    shapes: `<path d="${star(10, 10, 3.2)}"/><path d="${star(29, 28, 5)}"/>`
  },
  HEARTS: {
    width: 36,
    height: 36,
    paint: 'fill',
    shapes: '<path d="M18 25c-6-4.4-8-7.6-8-10.2a4 4 0 0 1 8-1.3 4 4 0 0 1 8 1.3c0 2.6-2 5.8-8 10.2z"/>'
  },
  CLOUDS: {
    width: 64,
    height: 40,
    paint: 'fill',
    shapes: '<circle cx="22" cy="22" r="7"/><circle cx="31" cy="18" r="9"/><circle cx="41" cy="23" r="6"/><rect x="22" y="22" width="19" height="7"/>'
  }
}

/** 图块颜色的不透明度：浅色底上淡一些，深色底上稍浓一点才看得见。 */
const OPACITY = { light: 0.14, dark: 0.2 } as const

/**
 * 图案的 CSS 背景图层（url + 平铺尺寸）；颜色不合法时为空串。
 * @param mode 用哪一档不透明度
 */
export function patternLayer(pattern: BackgroundPattern, color: string, mode: 'light' | 'dark'): string {
  if (!isHexColor(color)) return ''
  const tile = TILES[pattern]
  const paint = tile.paint === 'fill' ? `fill="${color}"` : `fill="none" stroke="${color}"`
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${tile.width}" height="${tile.height}">`
    + `<g opacity="${OPACITY[mode]}" ${paint}>${tile.shapes}</g></svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 0 0/${tile.width}px ${tile.height}px repeat`
}

/** 五角星的路径，圆心 (cx, cy)，外半径 r（内半径取外半径的 0.42）。 */
function star(cx: number, cy: number, r: number): string {
  const points: string[] = []
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? r : r * 0.42
    const angle = (Math.PI / 5) * i - Math.PI / 2
    points.push(`${(cx + radius * Math.cos(angle)).toFixed(2)} ${(cy + radius * Math.sin(angle)).toFixed(2)}`)
  }
  return `M${points.join('L')}z`
}
