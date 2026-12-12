/**
 * CSS cubic-bezier() 同款的缓动函数：给 x（时间进度 0~1）求 y（动画进度）。
 * 用在要在 JS 里逐帧推进、又想和 Material 动效曲线一致的地方（CSS 动画够用时直接用 CSS）。
 */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): (x: number) => number {
  const ax = 3 * x1 - 3 * x2 + 1
  const bx = 3 * x2 - 6 * x1
  const cx = 3 * x1
  const ay = 3 * y1 - 3 * y2 + 1
  const by = 3 * y2 - 6 * y1
  const cy = 3 * y1
  const curveX = (t: number) => ((ax * t + bx) * t + cx) * t
  const slopeX = (t: number) => (3 * ax * t + 2 * bx) * t + cx
  const curveY = (t: number) => ((ay * t + by) * t + cy) * t

  return (x) => {
    if (x <= 0) return 0
    if (x >= 1) return 1
    // 先用牛顿法，斜率太平就退到二分
    let t = x
    for (let step = 0; step < 8; step++) {
      const error = curveX(t) - x
      if (Math.abs(error) < 1e-6) return curveY(t)
      const slope = slopeX(t)
      if (Math.abs(slope) < 1e-6) break
      t -= error / slope
    }
    let low = 0
    let high = 1
    t = x
    while (high - low > 1e-6) {
      if (curveX(t) < x) low = t
      else high = t
      t = (low + high) / 2
    }
    return curveY(t)
  }
}

/** Material 3 的两条减速曲线（与 main.css 里 --md-motion-* 同值） */
export const emphasizedDecelerate = cubicBezier(0.05, 0.7, 0.1, 1)
export const standardDecelerate = cubicBezier(0, 0, 0, 1)
