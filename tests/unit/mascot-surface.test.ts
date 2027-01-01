import { afterEach, describe, expect, it, vi } from 'vitest'
import { MascotSignPainter, quantizeMascotSignProgress } from '../../app/features/mascot/engine/surface'
import type { MascotSignSurfaceSpec } from '../../app/features/mascot/engine/types'

const SIGN_SURFACE: MascotSignSurfaceSpec = {
  drawable: 'ArtMeshObjects',
  texture: 0,
  region: [0.1, 0.2, 0.4, 0.25],
  center: [0.3, 0.32],
  angle: 0,
  hitUV: [
    [0.1, 0.2],
    [0.5, 0.2],
    [0.5, 0.45],
    [0.1, 0.45]
  ]
}

function createMock2DContext() {
  return {
    clearRect: vi.fn<() => void>(),
    drawImage: vi.fn<() => void>(),
    save: vi.fn<() => void>(),
    restore: vi.fn<() => void>(),
    translate: vi.fn<() => void>(),
    rotate: vi.fn<() => void>(),
    strokeText: vi.fn<() => void>(),
    fillText: vi.fn<() => void>(),
    beginPath: vi.fn<() => void>(),
    moveTo: vi.fn<() => void>(),
    lineTo: vi.fn<() => void>(),
    stroke: vi.fn<() => void>(),
    strokeRect: vi.fn<() => void>(),
    font: '',
    textAlign: 'center',
    textBaseline: 'middle',
    lineJoin: 'round',
    lineCap: 'round',
    lineWidth: 1,
    strokeStyle: '',
    fillStyle: ''
  }
}

describe('quantizeMascotSignProgress and MascotSignPainter caching', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('quantizes finite progress values into clamped percentage buckets and normalizes null/non-finite inputs', () => {
    expect(quantizeMascotSignProgress(null)).toBeNull()
    expect(quantizeMascotSignProgress(Number.NaN)).toBeNull()
    expect(quantizeMascotSignProgress(Number.POSITIVE_INFINITY)).toBeNull()
    expect(quantizeMascotSignProgress(-0.25)).toBe(0)
    expect(quantizeMascotSignProgress(1.4)).toBe(1)
    expect(quantizeMascotSignProgress(0.501)).toBe(0.5)
    expect(quantizeMascotSignProgress(0.504)).toBe(0.5)
    expect(quantizeMascotSignProgress(0.506)).toBe(0.51)
    expect(quantizeMascotSignProgress(0.504, 2)).toBe(0.5)
    expect(quantizeMascotSignProgress(0.512, 2)).toBe(0.52)
  })

  it('skips canvas repaints when raw float progress stays in the same quantized bucket and bounds full-page repaints', () => {
    const ctx = createMock2DContext()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
    const image = { width: 1024, height: 1024 } as HTMLImageElement

    const painter = new MascotSignPainter(image, SIGN_SURFACE)

    // First paint draws the sign
    const first = painter.paint({ title: '作品导览', subtitle: '定位正文与资源', action: 'content', progress: 0.201 }, false)
    expect(first).not.toBeNull()
    expect(ctx.drawImage).toHaveBeenCalledTimes(1)

    // Sub-percent float changes quantize to the same 0.20 bucket -> cache hit (null)
    expect(painter.paint({ title: '作品导览', subtitle: '定位正文与资源', action: 'content', progress: 0.202 }, false)).toBeNull()
    expect(painter.paint({ title: '作品导览', subtitle: '定位正文与资源', action: 'content', progress: 0.204 }, false)).toBeNull()
    expect(ctx.drawImage).toHaveBeenCalledTimes(1)

    // Changing to next quantized percent repaints once
    expect(painter.paint({ title: '作品导览', subtitle: '定位正文与资源', action: 'content', progress: 0.211 }, false)).not.toBeNull()
    expect(ctx.drawImage).toHaveBeenCalledTimes(2)

    // Changing focus state repaints once
    expect(painter.paint({ title: '作品导览', subtitle: '定位正文与资源', action: 'content', progress: 0.212 }, true)).not.toBeNull()
    expect(ctx.drawImage).toHaveBeenCalledTimes(3)
    expect(ctx.strokeRect).toHaveBeenCalledTimes(1)

    // Scrolling a full page across 1000 raw float positions triggers bounded quantized repaints (<= 101)
    const fullPagePainter = new MascotSignPainter(image, SIGN_SURFACE)
    let repaints = 0
    for (let step = 0; step <= 1000; step += 1) {
      const progress = step / 1000
      if (fullPagePainter.paint({ title: '作品导览', subtitle: '定位正文与资源', action: 'content', progress }, false)) {
        repaints += 1
      }
    }
    expect(repaints).toBe(101)
  })
})
