import { MediaUploadProgress } from '../../app/features/content/model/media-upload-progress'

function clock(times: number[]) {
  let index = 0
  return () => times[Math.min(index++, times.length - 1)]!
}

describe('MediaUploadProgress', () => {
  it('把已完成字节与在途字节合并成进度', () => {
    const progress = new MediaUploadProgress(1000, () => 0)
    progress.setCompletedBytes(400)
    progress.setPartLoaded(2, 100)
    progress.recalculate(false)

    expect(progress.progress).toBeCloseTo(0.5)
  })

  it('进度不会因为在途字节超过总量而越界', () => {
    const progress = new MediaUploadProgress(100, () => 0)
    progress.setCompletedBytes(100)
    progress.setPartLoaded(1, 100)
    progress.recalculate(false)

    expect(progress.progress).toBe(1)
  })

  it('分片失败清掉在途量后进度回退，不会虚高', () => {
    const progress = new MediaUploadProgress(1000, () => 0)
    progress.setCompletedBytes(200)
    progress.setPartLoaded(2, 300)
    progress.recalculate(false)
    expect(progress.progress).toBeCloseTo(0.5)

    progress.clearPart(2)
    progress.recalculate(false)
    expect(progress.progress).toBeCloseTo(0.2)
  })

  it('速度按窗口内首尾采样计算', () => {
    const progress = new MediaUploadProgress(10_000, clock([0, 1000]))
    progress.setPartLoaded(1, 1000)
    progress.recalculate(true)
    progress.setPartLoaded(1, 3000)
    progress.recalculate(true)

    // 1 秒内从 1000 涨到 3000 字节
    expect(progress.speed).toBeCloseTo(2000)
  })

  it('窗口内只有一个采样时不报速度', () => {
    const progress = new MediaUploadProgress(10_000, () => 0)
    progress.setPartLoaded(1, 1000)
    progress.recalculate(true)

    expect(progress.speed).toBe(0)
  })

  it('超出 3 秒窗口的采样被丢弃，速度只反映最近区间', () => {
    const progress = new MediaUploadProgress(100_000, clock([0, 10_000, 11_000]))
    progress.setPartLoaded(1, 0)
    progress.recalculate(true)
    progress.setPartLoaded(1, 50_000)
    progress.recalculate(true)
    progress.setPartLoaded(1, 51_000)
    progress.recalculate(true)

    // 第一条采样已超窗被剔除，剩下 10s→11s 的 1000 字节
    expect(progress.speed).toBeCloseTo(1000)
  })

  it('reset 清空在途量与速度，重传不沿用上一轮采样', () => {
    const progress = new MediaUploadProgress(1000, clock([0, 1000]))
    progress.setPartLoaded(1, 500)
    progress.recalculate(true)

    progress.reset()
    progress.recalculate(false)

    expect(progress.progress).toBe(0)
    expect(progress.speed).toBe(0)
  })

  it('空文件只有显式完成才算 100%', () => {
    const progress = new MediaUploadProgress(0, () => 0)
    progress.recalculate(false)
    expect(progress.progress).toBe(0)

    progress.complete()
    expect(progress.progress).toBe(1)
    expect(progress.speed).toBe(0)
  })
})
