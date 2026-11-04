/**
 * 波浪进度线的路径：两端正好落在给定的 x 上（圆头描边才对得上滑块和起点），振幅为 0 时是直线，
 * 起伏不超过振幅，相位走满一个波长与没走一样，相位增大整条波往左移（与 AOSP 相同）。
 */
import { wavePath } from '../../app/utils/wave-path'

const SHAPE = { centerY: 20, waveLength: 40, amplitude: 3, phase: 0 }

/** 路径里出现的所有坐标点 [x, y] */
function points(d: string): Array<[number, number]> {
  const numbers = d.match(/-?\d+(?:\.\d+)?/g)!.map(Number)
  const result: Array<[number, number]> = []
  for (let i = 0; i < numbers.length; i += 2) result.push([numbers[i]!, numbers[i + 1]!])
  return result
}

/** 只取每段曲线的端点（M 的起点与每个 C 的最后一个点），控制点不算 */
function endpoints(d: string): Array<[number, number]> {
  const all = points(d)
  return [all[0]!, ...all.slice(1).filter((_, index) => index % 3 === 2)]
}

describe('wavePath', () => {
  it('draws nothing when there is no length to draw', () => {
    expect(wavePath(10, 10, SHAPE)).toBe('')
    expect(wavePath(12, 10, SHAPE)).toBe('')
    expect(wavePath(0, 10, { ...SHAPE, waveLength: 0 })).toBe('')
  })

  it('starts and ends exactly at the requested x, so the round caps sit at the start and under the handle', () => {
    for (const [from, to] of [[0, 137], [3, 13], [0, 400.5], [25, 26]] as const) {
      const ends = endpoints(wavePath(from, to, { ...SHAPE, phase: 7 }))
      expect(ends[0]![0]).toBeCloseTo(from, 1)
      expect(ends.at(-1)![0]).toBeCloseTo(to, 1)
      // 端点一路向右，不回头
      expect(ends.every(([x], index) => index === 0 || x > ends[index - 1]![0])).toBe(true)
    }
  })

  it('is a straight line on the centre when flattened', () => {
    const d = wavePath(0, 300, { ...SHAPE, amplitude: 0 })
    expect(points(d).every(([, y]) => y === 20)).toBe(true)
  })

  it('peaks at the amplitude and never beyond it', () => {
    const d = wavePath(0, 400, SHAPE)
    const ys = points(d).map(([, y]) => y)
    expect(Math.min(...ys)).toBeCloseTo(17, 5)
    expect(Math.max(...ys)).toBeCloseTo(23, 5)
    // 每半个波长一段：400px 里是 20 段左右
    expect(d.match(/C/g)!.length).toBeGreaterThanOrEqual(20)
  })

  it('repeats every wavelength of phase, and moves left as the phase grows', () => {
    expect(wavePath(0, 240, { ...SHAPE, phase: 40 })).toBe(wavePath(0, 240, SHAPE))
    // 波峰（y 最小处）在 x = 波长 的整数倍；相位加 10，波峰左移 10px
    const crestAt = (phase: number) => endpoints(wavePath(0, 240, { ...SHAPE, phase }))
      .filter(([x, y]) => y === 17 && x > 50 && x < 120)
      .map(([x]) => x)
    expect(crestAt(0)).toEqual([80])
    expect(crestAt(10)).toEqual([70, 110])
  })
})
