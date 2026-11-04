/**
 * JS 版 cubic-bezier：端点固定，(0,0,1,1) 是直线，常见曲线的取值与 CSS 一致，Material 的减速曲线单调不越界。
 */
import { cubicBezier, emphasizedDecelerate, standardDecelerate } from '../../app/utils/cubic-bezier'

describe('cubicBezier', () => {
  it('pins both ends and clamps outside [0, 1]', () => {
    const ease = cubicBezier(0.25, 0.1, 0.25, 1)
    expect(ease(0)).toBe(0)
    expect(ease(1)).toBe(1)
    expect(ease(-0.5)).toBe(0)
    expect(ease(1.5)).toBe(1)
  })

  it('is the identity for the linear curve', () => {
    const linear = cubicBezier(0, 0, 1, 1)
    for (const x of [0.1, 0.33, 0.5, 0.9]) expect(linear(x)).toBeCloseTo(x, 5)
  })

  it('matches the values browsers compute for CSS ease', () => {
    // CSS ease = cubic-bezier(0.25, 0.1, 0.25, 1)：x = 0.5 时约 0.8024
    expect(cubicBezier(0.25, 0.1, 0.25, 1)(0.5)).toBeCloseTo(0.8024, 3)
  })

  it('gives Material decelerate curves that only go up and stay within range', () => {
    for (const curve of [emphasizedDecelerate, standardDecelerate]) {
      let previous = 0
      for (let step = 1; step <= 100; step++) {
        const value = curve(step / 100)
        expect(value).toBeGreaterThanOrEqual(previous - 1e-9)
        expect(value).toBeLessThanOrEqual(1 + 1e-9)
        previous = value
      }
    }
    // 减速曲线前段走得快：时间过去两成，进度已过半
    expect(emphasizedDecelerate(0.2)).toBeGreaterThan(0.5)
    expect(standardDecelerate(0.2)).toBeGreaterThan(0.5)
  })
})
