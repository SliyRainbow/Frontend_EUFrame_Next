import { computed, getCurrentScope, isRef, onScopeDispose, ref, watch, type Ref } from 'vue'
import { ApiError } from '../../services/http'

/**
 * 请求迟迟不返回时抛出，让详情页从骨架屏切到错误态而不是无限转圈。
 * 带 messageKey 是为了让页面/toast 侧的 resolveErrorMessage 能翻成用户文案，
 * 而不是把这里的英文技术描述显示出去。
 */
export class ContentDetailTimeoutError extends Error {
  readonly messageKey = 'detailError.timeout'
  constructor() {
    super('content detail request timed out')
    this.name = 'ContentDetailTimeoutError'
  }
}

/** 详情与延迟分区的默认超时。 */
export const CONTENT_DETAIL_TIMEOUT_MS = 15_000

function withTimeout<R>(promise: Promise<R>, ms: number): Promise<R> {
  if (!ms || ms <= 0) return promise
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new ContentDetailTimeoutError()), ms)
  })
  // 这对 handler 挂在原 promise 上（不在返回的链上）身兼两职：
  //   1. 谁先到都清掉计时器，否则挂起的 timer 会让进程/测试迟迟不退出；
  //   2. 超时胜出后原请求仍在跑，它若随后 reject 就没人接——这里吞掉，
  //      避免 unhandled rejection。
  // 不用 .finally() 串在返回链上，是为了少两个微任务跳数：调用方的时序不因
  // 加了超时而改变。
  const clear = () => { if (timer) clearTimeout(timer) }
  promise.then(clear, clear)
  return Promise.race([promise, timeout])
}

/**
 * 详情的延迟加载分区（评论、推荐等首屏之后再取的数据）。
 * apply 用方法签名声明是为了让各域以具体分区类型实现时保持可赋值（方法双变）。
 */
export interface ContentDetailDeferredSection<T, S, O extends object> {
  fetcher(id: string, options?: O): Promise<S>
  apply(detail: T, section: S): T
}

export interface UseContentDetailOptions<T, O extends object> {
  fetcher: (id: string, options?: O) => Promise<T>
  createEmpty: (id: string) => T
  requestOptions?: O
  initialDetail?: T | Ref<T | null | undefined>
  autoLoadOnIdChange?: boolean
  /** A new account/session must immediately discard the previous viewer's unlocked HTML. */
  viewerKey?: Ref<string>
  /** 基础详情落地前的映射（例如清空延迟分区，防止上一篇的分区数据拼回新详情）。 */
  mapLoadedDetail?: (loaded: T) => T
  /** 同一作品的基础详情更新时保留独立区块，切换作品或会话时不使用。 */
  mergeBase?: (next: T, current: T) => T
  /** 延迟加载分区注册表；loadDeferred 并行拉取，各自维护独立 pending 与 deferredErrors。 */
  deferredSections?: Record<string, ContentDetailDeferredSection<T, unknown, O>>
  /** 单次请求的超时上限，0 或负数表示不限时。缺省 CONTENT_DETAIL_TIMEOUT_MS。 */
  timeoutMs?: number
}

/**
 * 五类作品详情页共用的加载骨架：代次防竞态、同 id 请求去重、SSR 注入详情同步、
 * id 变化重置。类型特有展示与延迟分区由各域 composable 以参数注入（F1）。
 */
export function useContentDetail<T, O extends object = Record<string, unknown>>(id: string | Ref<string>, options: UseContentDetailOptions<T, O>) {
  const currentId = computed(() => typeof id === 'string' ? id : id.value)
  const initialDetail = computed(() => isRef(options.initialDetail) ? options.initialDetail.value : options.initialDetail)
  const detail = ref<T>(initialDetail.value ?? options.createEmpty(currentId.value)) as Ref<T>
  const pending = ref(false)
  const error = ref<unknown>(null)
  const loaded = ref(Boolean(initialDetail.value))
  const deferredPending: Record<string, Ref<boolean>> = {}
  const deferredErrors: Record<string, Ref<unknown>> = {}
  const completedSections = new Set<string>()
  const sectionRequests = new Map<string, Promise<void>>()
  for (const key of Object.keys(options.deferredSections ?? {})) {
    deferredPending[key] = ref(false)
    deferredErrors[key] = ref(null)
  }
  const timeoutMs = options.timeoutMs ?? CONTENT_DETAIL_TIMEOUT_MS
  let requestGeneration = 0
  let disposed = false
  let activeRequest: Promise<void> | null = null
  let activeRequestId: string | null = null

  function resetDeferred() {
    completedSections.clear()
    sectionRequests.clear()
    for (const key of Object.keys(deferredPending)) {
      deferredPending[key]!.value = false
      deferredErrors[key]!.value = null
    }
  }

  function load() {
    const requestedId = currentId.value
    if (activeRequest && activeRequestId === requestedId) return activeRequest

    const generation = ++requestGeneration
    resetDeferred()
    pending.value = true
    error.value = null
    activeRequestId = requestedId
    let request!: Promise<void>
    // eslint-disable-next-line prefer-const -- the promise compares itself in finally
    request = (async () => {
      try {
        const result = await withTimeout(options.fetcher(requestedId, options.requestOptions), timeoutMs)
        if (generation !== requestGeneration || requestedId !== currentId.value) return
        detail.value = options.mapLoadedDetail ? options.mapLoadedDetail(result) : result
        loaded.value = true
      } catch (err) {
        if (generation !== requestGeneration || requestedId !== currentId.value) return
        error.value = err
      } finally {
        if (generation === requestGeneration) pending.value = false
        if (activeRequest === request) {
          activeRequest = null
          activeRequestId = null
        }
      }
    })()
    activeRequest = request
    return request
  }

  function loadSection(key: string): Promise<void> {
    const section = options.deferredSections?.[key]
    const requestedId = currentId.value
    const generation = requestGeneration
    if (disposed || !section || !loaded.value || !requestedId || completedSections.has(key)) return Promise.resolve()
    const existing = sectionRequests.get(key)
    if (existing) return existing
    const current = () => !disposed && generation === requestGeneration && requestedId === currentId.value
    deferredPending[key]!.value = true
    deferredErrors[key]!.value = null
    const request = withTimeout(Promise.resolve().then(() => section.fetcher(requestedId, options.requestOptions)), timeoutMs)
      .then((result) => {
        if (!current()) return
        detail.value = section.apply(detail.value, result)
        completedSections.add(key)
      })
      .catch((failure) => {
        if (failure instanceof ApiError) failure.silent = true
        if (current()) deferredErrors[key]!.value = failure
      })
      .finally(() => {
        if (sectionRequests.get(key) === request) {
          sectionRequests.delete(key)
          deferredPending[key]!.value = false
        }
      })
    sectionRequests.set(key, request)
    return request
  }

  function loadDeferred() {
    return Promise.all(Object.keys(options.deferredSections ?? {}).map(loadSection)).then(() => undefined)
  }

  function retrySection(key: string) {
    completedSections.delete(key)
    return loadSection(key)
  }

  watch(initialDetail, (next) => {
    if (!next || String((next as { id?: unknown }).id ?? '') !== currentId.value) return
    const sameArticle = loaded.value && String((detail.value as { id?: unknown }).id ?? '') === currentId.value
    if (!sameArticle) {
      requestGeneration++
      resetDeferred()
    }
    detail.value = sameArticle && options.mergeBase ? options.mergeBase(next, detail.value) : next
    error.value = null
    loaded.value = true
    pending.value = false
  }, { immediate: true, flush: 'sync' })

  if (options.viewerKey) {
    watch(options.viewerKey, () => {
      requestGeneration++
      resetDeferred()
      activeRequest = null
      activeRequestId = null
      detail.value = options.createEmpty(currentId.value)
      loaded.value = false
      pending.value = false
      error.value = null
    }, { flush: 'sync' })
  }

  watch(currentId, (next, previous) => {
    if (next === previous) return
    requestGeneration++
    resetDeferred()
    const injected = initialDetail.value
    const matches = Boolean(injected) && String((injected as { id?: unknown }).id ?? '') === next
    detail.value = matches ? injected as T : options.createEmpty(next)
    error.value = null
    loaded.value = matches
    pending.value = false
    if (!matches && options.autoLoadOnIdChange !== false) void load()
  })

  if (getCurrentScope()) onScopeDispose(() => { disposed = true; requestGeneration++; resetDeferred() })
  return { detail, pending, error, loaded, load, loadDeferred, deferredPending, deferredErrors, retrySection }
}

/** 作品基础响应不包含评论与推荐，刷新正文时保留当前已加载的区块。 */
export function mergeArticleDetailBase<T extends { comments: unknown, recommendations: unknown }>(next: T, current: T): T {
  return { ...next, comments: current.comments, recommendations: current.recommendations }
}
