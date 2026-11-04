/**
 * 分片上传的进度与速度计算。
 *
 * 从 UploadTask 里分出来的原因：这是一段纯粹的数值聚合（已完成字节 + 在途字节 →
 * 百分比，滑动窗口采样 → 速度），与传输、重试、状态机没有耦合。独立出来后可以
 * 直接对边界情况写用例（空文件、分片重传回退、窗口内只有一个采样）。
 */

/** 速度取最近 3 秒的采样，短于此窗口的抖动不放大显示。 */
const SPEED_WINDOW_MS = 3_000

interface SpeedSample {
  time: number
  bytes: number
}

export class MediaUploadProgress {
  /** 0–1；总大小为 0 时只有显式 complete() 才算 1。 */
  progress = 0
  /** 字节/秒；暂停或完成后归零。 */
  speed = 0

  private completedBytes = 0
  private readonly inFlight = new Map<number, number>()
  private samples: SpeedSample[] = []

  constructor(
    private readonly totalBytes: number,
    private readonly now: () => number
  ) {}

  /** 已确认落盘的字节数（来自服务端已登记的分片）。 */
  setCompletedBytes(bytes: number): void {
    this.completedBytes = Math.min(Math.max(0, bytes), this.totalBytes)
  }

  /** 某个分片的实时上传字节数。 */
  setPartLoaded(partNumber: number, loaded: number): void {
    this.inFlight.set(partNumber, Math.max(0, loaded))
  }

  /** 分片结束（成功并计入 completedBytes，或失败需要重传）后清掉它的在途量。 */
  clearPart(partNumber: number): void {
    this.inFlight.delete(partNumber)
  }

  /** 重新开始一轮传输：在途量和速度采样都不能跨轮沿用。 */
  reset(): void {
    this.inFlight.clear()
    this.samples = []
    this.speed = 0
  }

  /**
   * 重算进度。
   * @param trackSpeed 只有真实收到字节时才记速度采样；状态变更引起的重算不应拉低速度。
   */
  recalculate(trackSpeed: boolean): void {
    let pending = 0
    for (const loaded of this.inFlight.values()) pending += loaded
    const transferred = Math.min(this.totalBytes, this.completedBytes + pending)
    this.progress = this.totalBytes === 0 ? 0 : transferred / this.totalBytes
    if (trackSpeed) this.recordSample(transferred)
  }

  /** 上传完成：进度置满、速度归零。 */
  complete(): void {
    this.completedBytes = this.totalBytes
    this.inFlight.clear()
    this.progress = 1
    this.speed = 0
  }

  private recordSample(bytes: number): void {
    const time = this.now()
    this.samples.push({ time, bytes })
    this.samples = this.samples.filter(sample => time - sample.time <= SPEED_WINDOW_MS)
    const first = this.samples[0]
    const last = this.samples.at(-1)
    if (!first || !last || last.time <= first.time) return
    this.speed = Math.max(0, (last.bytes - first.bytes) / ((last.time - first.time) / 1_000))
  }
}
