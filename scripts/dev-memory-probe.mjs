/**
 * 开发服务器堆内存探针。
 *
 * 用途：`nuxt dev` 跑久了会撞上 Node 默认 ~4GB 上限而 OOM。源码侧已排查过没有
 * 应用层泄漏（见 docs 与提交记录），剩下的问题只能靠观测曲线来区分两种情况：
 *   - heapUsed 涨到某个水位后横盘  → Vite 模块图 + HMR 历史的正常累积，重启即可
 *   - heapUsed 持续单调上升不收敛  → 真·无界泄漏，值得继续挖
 *
 * 通过 `--import` 注入到 dev 进程内部（父进程读不到子进程的 V8 堆数据），
 * 由 scripts/run-nuxt-task.mjs 在 EUFRAME_DEV_MEMLOG=1 时挂载。
 *
 * 只读不写：除了定时打印，不碰任何运行时状态。unref 掉计时器，不阻止进程退出。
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
