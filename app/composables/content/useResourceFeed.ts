/**
 * 资源流（视频 / 图片 / 音乐 / 文学 / 游戏）公用列表 composable。
 *
 * 同时承担两个角色：
 *   1. 列表数据加载（首屏 + 分页 loadMore，光标分页）
 *   2. 跨路由的 SWR 缓存：列表页 → 详情页 → 返回时立刻看到点击前的列表，
 *      包含已经"加载更多"积累的所有页，不只是首屏第一页。
 *
 * ── 缓存架构（重点） ─────────────────────────────────────────────────
 * 模块级 reactive store 是单一真源（SOT）：
 *
 *     feedStore: Map<cacheKey, FeedSnapshot>  // items + nextCursor + hasMore
 *     loadedKeys: Set<cacheKey>               // "已经成功 settle 过一次"标志
 *
 * useAsyncData 仅作为 SSR / 同构启动器：
 *   - SSR 阶段触发首次 fetch，把结果同时写进 feedStore 和 nuxtApp.payload，
 *     payload 序列化到 HTML，客户端 hydrate 时从 payload 读回填进 store。
 *   - 客户端后续 mount 同 key 时，直接从 store 读 ref（同对象引用），
 *     useAsyncData 的 fetcher 通过 getCachedData 命中、不重跑。
 *
 * loadMore / loadInitial 直接对 feedStore 改值：
 *   - loadMore 把累积的 items 写回 store，下一次返回页面时立即拿到完整
 *     N 页列表，不会被 useAsyncData 内部的 SSR 快照覆盖。
 *   - loadInitial 是用户主动刷新（切 tab / 点 refresh）：清 store + 重拉。
 *
 * ── 设计取舍 ────────────────────────────────────────────────────────
 * 不直接给调用方暴露 useAsyncData 的 data ref——避免出现"两份真源"
 * （SSR payload 一份、loadMore 后的累积一份）互相覆盖的旧 bug。
 * useAsyncData 在这里被降格为"SSR-aware fetch 触发器"。
 *
 * 公共 API（items / pending / hasMore / loadInitial / loadMore）保持稳定。
 * 未来要换成 @tanstack/vue-query，调用方零改动，只换本文件实现底座。
 */
import { computed, reactive, ref, type Ref } from 'vue'
import { useAsyncData, useNuxtApp } from '#imports'
import { fetchResourceFeed, type CursorPageDTO, type ResourceFeedRequest, type ResourceListDTO } from '../../services/content/resource-feed'

export interface UseResourceFeedOptions extends Omit<ResourceFeedRequest, 'cursor'> {
  /**
   * SWR 缓存键。同 key 的多个调用方共享 items / nextCursor / hasMore。
   * 命名建议：`<scope>:<sort>` 或 `<scope>:<filter>`，例如 `home-feed:latest`、
   * `video-feed:latest`，避免不同场景串台。
   * 不传等于关掉 SWR，每次调用都是独立实例。
   */
  cacheKey?: string
  fetchFeed?: (params: ResourceFeedRequest) => Promise<CursorPageDTO<ResourceListDTO>>
}

interface FeedSnapshot {
  items: ResourceListDTO[]
  nextCursor: string | null
  hasMore: boolean
}

const EMPTY_SNAPSHOT: FeedSnapshot = { items: [], nextCursor: null, hasMore: true }

/**
 * 模块级共享 store。同一进程内（SSR 单次请求 / 客户端整个会话）按 key 单例。
 * reactive 而非 ref 是因为我们需要按 key 增量改：每个 entry 是一个 reactive snapshot，
 * 顶层 Map 也得能响应 set/delete 才能让消费方的 computed 在新 key 出现时刷新。
 */
const feedStore = reactive(new Map<string, FeedSnapshot>())

/**
 * 已经成功完成首次加载的 key 集合。
 *
 * 用来区分两种"items 为空"的语义：
 *   - 首次访问 / 还在拉：loaded=false，UI 应当显骨架
 *   - 已加载完但后端返回空：loaded=true，UI 应当显空状态
 *
 * SWR 命中（getCachedData 返回非空）时直接置 loaded=true，避免返回页面时
 * 因为 useAsyncData 内部状态又翻 pending=true 导致骨架"闪一下"。
 */
const loadedKeys = reactive(new Set<string>())

function readSnapshot(key: string): FeedSnapshot {
  return feedStore.get(key) ?? EMPTY_SNAPSHOT
}

function writeSnapshot(key: string, next: FeedSnapshot) {
  feedStore.set(key, next)
}

export function useResourceFeed(options: UseResourceFeedOptions) {
  const request = options.fetchFeed ?? fetchResourceFeed

  function buildParams(cursor?: string): ResourceFeedRequest {
    const params: ResourceFeedRequest = {
      type: options.type,
      sort: options.sort ?? 'latest',
      size: options.size,
      apiBase: options.apiBase
    }
    if (cursor) params.cursor = cursor
    return params
  }

  // --- 无 cacheKey：保留旧的命令式实现，与重写前同构。
  if (!options.cacheKey) {
    return createImperativeFeed(request, buildParams)
  }

  // --- 有 cacheKey：走 store + useAsyncData 的 SWR 路径。
  return createCachedFeed(options.cacheKey, request, buildParams)
}

/**
 * 命令式版本：items 是局部 ref，每个调用方各持一份。
 * 给不需要跨路由共享的场景兜底（也是单元测试里 fetchFeed 路径的覆盖对象）。
 */
function createImperativeFeed(
  request: (params: ResourceFeedRequest) => Promise<CursorPageDTO<ResourceListDTO>>,
  buildParams: (cursor?: string) => ResourceFeedRequest
) {
  const items = ref<ResourceListDTO[]>([])
  const pending = ref(false)
  const error = ref<unknown>(null)
  const nextCursor = ref<string | null>(null)
  const hasMore = ref(true)
  const loaded = ref(false)
  const loadingMore = ref(false)
  const refreshing = ref(false)

  async function loadPage(cursor?: string) {
    if (pending.value) return
    pending.value = true
    error.value = null
    try {
      const page = await request(buildParams(cursor))
      items.value = cursor ? [...items.value, ...page.items] : page.items
      nextCursor.value = page.nextCursor
      hasMore.value = page.hasMore
      loaded.value = true
    } catch (err) {
      error.value = err
    } finally {
      pending.value = false
    }
  }

  return {
    items,
    pending,
    error,
    nextCursor,
    hasMore: computed(() => hasMore.value),
    loaded: computed(() => loaded.value),
    loadingMore: computed(() => loadingMore.value),
    refreshing: computed(() => refreshing.value),
    loadInitial: () => {
      nextCursor.value = null
      hasMore.value = true
      loaded.value = false
      return loadPage(undefined)
    },
    softRefresh: async () => {
      if (refreshing.value) return
      refreshing.value = true
      try {
        const page = await request(buildParams(undefined))
        items.value = page.items
        nextCursor.value = page.nextCursor
        hasMore.value = page.hasMore
        loaded.value = true
      } catch {
        // 静默：旧 items 保留
      } finally {
        refreshing.value = false
      }
    },
    loadMore: async () => {
      if (!hasMore.value || !nextCursor.value || loadingMore.value) return
      loadingMore.value = true
      try {
        await loadPage(nextCursor.value)
      } finally {
        loadingMore.value = false
      }
    }
  } as ResourceFeedHandle
}

export interface ResourceFeedHandle {
  items: Ref<ResourceListDTO[]> | ReturnType<typeof computed<ResourceListDTO[]>>
  pending: Ref<boolean>
  error: Ref<unknown>
  nextCursor: Ref<string | null> | ReturnType<typeof computed<string | null>>
  hasMore: ReturnType<typeof computed<boolean>>
  loaded: ReturnType<typeof computed<boolean>>
  loadingMore: ReturnType<typeof computed<boolean>>
  /** softRefresh 期间为 true。给"刷新按钮 spinner"用，不影响列表渲染。 */
  refreshing: ReturnType<typeof computed<boolean>>
  loadInitial: () => Promise<void>
  softRefresh: () => Promise<void>
  loadMore: () => Promise<void>
}

/**
 * SWR 版本：snapshot 由模块级 feedStore 持有，跨路由 / 跨组件共享同一份引用。
 *
 * 同 key 第二次 mount（用户从详情页返回列表）时：
 *   - feedStore 里已经有完整累积列表（含 loadMore 加载的多页）
 *   - useAsyncData 的 getCachedData 命中后直接 settle、不发请求
 *   - loaded=true → 列表页骨架不会再闪
 *   - 配合 router 的 popstate 滚动还原，DOM 恰好回到点击之前的位置
 */
function createCachedFeed(
  cacheKey: string,
  request: (params: ResourceFeedRequest) => Promise<CursorPageDTO<ResourceListDTO>>,
  buildParams: (cursor?: string) => ResourceFeedRequest
) {
  const nuxtApp = useNuxtApp()
  const loadingMore = ref(false)
  const refreshing = ref(false)

  // 启动时如果 store 已经有数据（SSR 同构 / 同会话内已经访问过），直接视为已加载；
  // 否则交给 useAsyncData 的 fetcher 拉首屏。
  if (!feedStore.has(cacheKey)) {
    feedStore.set(cacheKey, { ...EMPTY_SNAPSHOT })
  }

  // useAsyncData 在这里只承担两件事：
  //   1. SSR 阶段同步触发首次 fetch、把结果写进 nuxtApp.payload
  //   2. 客户端首次 hydrate 时通过 getCachedData 把 payload 数据写回 store
  // 它的内部 data ref 不再被消费方读——所有 UI 状态都从 feedStore 走。
  const { pending, error, refresh } = useAsyncData<FeedSnapshot>(
    cacheKey,
    async () => {
      const page = await request(buildParams())
      const snapshot: FeedSnapshot = {
        items: page.items,
        nextCursor: page.nextCursor,
        hasMore: page.hasMore
      }
      writeSnapshot(cacheKey, snapshot)
      loadedKeys.add(cacheKey)
      return snapshot
    },
    {
      // 命中条件优先级：本轮 store 里的累积快照 > SSR payload > static payload。
      // 命中后 loaded 直接拨为 true，避免返回时骨架闪一下。
      getCachedData: (key) => {
        const live = feedStore.get(key)
        if (live && live.items.length > 0) {
          loadedKeys.add(key)
          return live
        }
        const payload = (nuxtApp.payload.data as Record<string, FeedSnapshot | undefined>)[key]
          ?? (nuxtApp.static.data as Record<string, FeedSnapshot | undefined>)[key]
        if (payload) {
          // 把 SSR payload 物化到 store，让后续 loadMore 有东西可以累加
          writeSnapshot(key, payload)
          loadedKeys.add(key)
          return payload
        }
        return undefined
      },
      default: () => ({ ...EMPTY_SNAPSHOT })
    }
  )

  const items = computed<ResourceListDTO[]>(() => readSnapshot(cacheKey).items)
  const hasMore = computed<boolean>(() => readSnapshot(cacheKey).hasMore)
  const nextCursor = computed<string | null>(() => readSnapshot(cacheKey).nextCursor)
  const loaded = computed<boolean>(() => loadedKeys.has(cacheKey))

  return {
    items,
    pending,
    error,
    nextCursor,
    hasMore,
    loaded,
    loadingMore: computed(() => loadingMore.value),
    refreshing: computed(() => refreshing.value),
    /**
     * 强制重拉首页，覆盖当前 store——给"切 Tab"这类 dataset 真的换了的场景用。
     * 先清空 items 让骨架接管，再触发 useAsyncData.refresh()。refresh 内部会再调
     * fetcher，结果通过 writeSnapshot 重新落盘。
     */
    loadInitial: async () => {
      writeSnapshot(cacheKey, { ...EMPTY_SNAPSHOT })
      loadedKeys.delete(cacheKey)
      await refresh()
    },
    /**
     * 软刷新：dataset 没变，用户只想"看新内容"——保留旧 items 让用户在等候期间
     * 仍能浏览，fetcher settle 后用新数据整体替换。配合按钮 spinner 做"刷新中"
     * 的视觉提示，比 loadInitial 那种"先清空再骨架"的硬切对用户更友好。
     *
     * 失败时不动 store——让旧内容继续可见，由调用方决定是否报错。
     */
    softRefresh: async () => {
      if (refreshing.value) return
      refreshing.value = true
      try {
        const page = await request(buildParams())
        writeSnapshot(cacheKey, {
          items: page.items,
          nextCursor: page.nextCursor,
          hasMore: page.hasMore
        })
        loadedKeys.add(cacheKey)
      } catch {
        // 静默：旧内容不动，调用方可以从 feed.error 读错误（如有需要后续再加）
      } finally {
        refreshing.value = false
      }
    },
    /**
     * 加载下一页并追加到 store。注意：直接改 store，不走 useAsyncData.refresh，
     * 否则 refresh 会用首屏 fetcher（无 cursor）覆盖整页。
     */
    loadMore: async () => {
      if (loadingMore.value) return
      const current = readSnapshot(cacheKey)
      if (!current.hasMore || !current.nextCursor) return
      loadingMore.value = true
      try {
        const page = await request(buildParams(current.nextCursor))
        writeSnapshot(cacheKey, {
          items: [...current.items, ...page.items],
          nextCursor: page.nextCursor,
          hasMore: page.hasMore
        })
      } finally {
        loadingMore.value = false
      }
    }
  } as ResourceFeedHandle
}

/**
 * 测试 / 开发工具：清空所有缓存。生产代码请勿调用。
 * 单元测试在 beforeEach 中调用此函数确保用例隔离。
 */
export function __resetResourceFeedStore() {
  feedStore.clear()
  loadedKeys.clear()
}
