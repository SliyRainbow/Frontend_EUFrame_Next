/**
 * 批量上传的并发名额。
 *
 * 服务端限制每人同时 3 个上传会话（app.content.media-upload.max-active-sessions-per-user），
 * 超出的会话直接被拒。批量入口（图集选图、正文插图）共用这里的 2 个名额排队，
 * 留 1 个给单文件字段（分集视频、封面…），批量上传不会把它们挤掉。
 *
 * 名额计数是本标签页的浏览器资源：上传只在客户端发生，服务端渲染永远不会占用或释放名额。
 */
export interface UploadSlots {
  run: <T>(task: () => Promise<T>) => Promise<T>
}

export function createUploadSlots(limit: number): UploadSlots {
  if (!Number.isInteger(limit) || limit < 1) throw new Error('upload slot limit must be a positive integer')
  let running = 0
  const waiting: Array<() => void> = []

  async function run<T>(task: () => Promise<T>): Promise<T> {
    // 名额满了就排队；轮到时名额由上一个任务直接交接过来，计数不回落，中途插队的新任务抢不到
    if (running >= limit) await new Promise<void>(resolve => waiting.push(resolve))
    else running += 1
    try {
      return await task()
    } finally {
      const next = waiting.shift()
      if (next) next()
      else running -= 1
    }
  }

  return { run }
}

export const batchUploadSlots = createUploadSlots(2)
