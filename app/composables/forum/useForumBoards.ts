/**
 * 版块目录：全局只拉一次（useState 跨组件共享、随 SSR payload 下发），版块变动频率极低。
 * 关注操作就地更新共享状态，版块卡/发帖表单都能即时反映。
 *
 * immediate: true（论坛页面用）时：
 *   - SSR 期间 onServerPrefetch 预取，版块卡随首帧直出，不再客户端迟到插入；
 *   - 客户端路由跳转由 onMounted 兜底加载，loaded 标志保证水合后与重复调用幂等。
 * 默认 false，交互场景（发帖表单）按需自行调 load。
 * 服务端请求经 useRequestFetch 转发登录 cookie，保证 followed 关注状态正确。
 */
import { computed, onMounted, onServerPrefetch } from 'vue'
import { useRequestFetch, useRuntimeConfig, useState } from '#imports'
import { fetchForumBoards, setForumBoardFollowing, type ForumBoard } from '../../services/forum/forum'
import type { Fetcher } from '../../services/http'

export function useForumBoards(options: { immediate?: boolean } = {}) {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined
  const requestFetch = import.meta.server ? useRequestFetch() as Fetcher : undefined

  const boards = useState<ForumBoard[]>('forum-boards', () => [])
  const loaded = useState<boolean>('forum-boards-loaded', () => false)
  const pending = useState<boolean>('forum-boards-pending', () => false)
  const following = useState<boolean>('forum-boards-following', () => false)
  /** 存 i18n key 而不是文案：共享状态会随 SSR payload 下发，本地化交给消费方。 */
  const errorKey = useState<string | null>('forum-boards-error-key', () => null)

  async function load(force = false) {
    if (pending.value || (loaded.value && !force)) return
    pending.value = true
    errorKey.value = null
    try {
      boards.value = await fetchForumBoards({ apiBase, fetcher: requestFetch })
      loaded.value = true
    } catch (err) {
      // loaded 保持 false：SSR 失败时客户端 onMounted 会自动重试
      errorKey.value = (err as { messageKey?: string } | null)?.messageKey ?? 'api.forum.fetchForumBoards'
    } finally {
      pending.value = false
    }
  }

  if (options.immediate) {
    onServerPrefetch(() => load())
    onMounted(() => { void load() })
  }

  /** 关注或取消关注一个版块：调用方按版块卡上显示的状态说要哪一种（见 setForumBoardFollowing） */
  async function setFollowing(slug: string, follow: boolean) {
    if (following.value) return
    following.value = true
    try {
      const status = await setForumBoardFollowing(slug, follow, { apiBase })
      boards.value = boards.value.map(board => board.slug === slug
        ? { ...board, followed: status.followed, followCount: status.count }
        : board)
      return status
    } finally {
      following.value = false
    }
  }

  function findBySlug(slug: string | null | undefined): ForumBoard | undefined {
    if (!slug) return undefined
    return boards.value.find(board => board.slug === slug)
  }

  return {
    boards: computed(() => boards.value),
    loaded: computed(() => loaded.value),
    pending: computed(() => pending.value),
    following: computed(() => following.value),
    errorKey: computed(() => errorKey.value),
    load,
    setFollowing,
    findBySlug
  }
}
