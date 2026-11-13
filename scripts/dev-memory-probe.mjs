/**
 * 开发进程内的堆内存观测工具，由 EUFRAME_DEV_MEMLOG 启用。
 *
 * 定期记录 V8 内存指标，计时器使用 unref，避免阻止进程退出。
 */
const intervalMs = Math.max(10_000, Number(process.env.EUFRAME_DEV_MEMLOG_INTERVAL_MS) || 60_000)
const startedAt = Date.now()
let peakHeapMb = 0

function mb(bytes) {
  return Math.round(bytes / 1024 / 1024)
}

function report() {
  const { heapUsed, heapTotal, rss, external, arrayBuffers } = process.memoryUsage()
  const heapUsedMb = mb(heapUsed)
  peakHeapMb = Math.max(peakHeapMb, heapUsedMb)
  const minutes = ((Date.now() - startedAt) / 60_000).toFixed(1)
  // NODE_OPTIONS 会被 nuxt dev fork 出的子进程继承，所以会有多个进程同时打点——
  // 带上 pid 才能看出到底是哪一个在涨（真正吃内存的是跑 Vite/Nitro 的那个子进程，
  // 不是 npm script 的父进程）。
  // 单行输出，方便直接复制，或 grep '[mem]' 出来画曲线。
  // 这里刻意用 console.log 而非 warn/error：它是正常的观测输出，走 stderr 会被
  // 终端和 CI 当成故障信号。
  // eslint-disable-next-line no-console
  console.log(
    `[mem pid=${process.pid}] +${minutes}min  heapUsed=${heapUsedMb}MB (peak ${peakHeapMb}MB)  `
    + `heapTotal=${mb(heapTotal)}MB  rss=${mb(rss)}MB  `
    + `external=${mb(external)}MB  arrayBuffers=${mb(arrayBuffers)}MB`
  )
}

const timer = setInterval(report, intervalMs)
timer.unref()
report()
