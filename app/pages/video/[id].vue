<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n, useRoute, useRouter, useRuntimeConfig } from '#imports'
import ResourceActionRail from '../../components/content/common/ResourceActionRail.vue'
import VideoPlayerPanel from '../../components/content/detail/VideoPlayerPanel.vue'
import AuthorCompactBar from '../../components/content/detail/AuthorCompactBar.vue'
import VideoEpisodeScroller from '../../components/content/detail/VideoEpisodeScroller.vue'
import AuthorProfileCard from '../../components/content/detail/AuthorProfileCard.vue'
import VideoEpisodeList from '../../components/content/detail/VideoEpisodeList.vue'
import RecommendationList from '../../components/content/detail/RecommendationList.vue'
import CommentPanel from '../../components/content/detail/CommentPanel.vue'
import LegacyRichText from '../../components/content/legacy/LegacyRichText.vue'
import { toLegacyPlainText } from '../../composables/legacy/useLegacyRichText'
import { useSeo } from '../../composables/ui/useSeo'
import { useVideoDetail } from '../../composables/content/useVideoDetail'
import { useVideoSocket } from '../../composables/content/useVideoSocket'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useAuthDialog } from '../../composables/auth/useAuthDialog'
import { useFeedback } from '../../composables/ui/useFeedback'
import { getOrCreateDeviceId } from '../../composables/auth/useDeviceId'
import { fetchVideoStats } from '../../services/content/video-detail'
import type { VideoEpisodeDTO } from '../../services/content/video-detail'
import {
  fetchCommentsPage,
  fetchVideoActionStatus,
  postVideoComment,
  toggleAuthorFollow,
  toggleCommentLike,
  toggleVideoCollect,
  toggleVideoLike,
  type VideoActionStatus
} from '../../services/content/video-interactions'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const config = useRuntimeConfig()
const resourceId = computed(() => {
  const raw = (route.params as Record<string, string | string[] | undefined>).id
  const value = Array.isArray(raw) ? raw[0] : raw
  return value && value.length > 0 ? value : ''
})

const session = useAuthSession()
const { authToken, isAuthenticated, currentUser } = session
const { openAuthDialog } = useAuthDialog()
const feedback = useFeedback()
const apiBase = computed(() => config.public.apiBase as string | undefined)
// WS 直连后端绝对地址，不走 nitro proxy（proxy 不处理 Upgrade 头）
const wsBase = computed(() => (config.public.wsBase as string | undefined) || 'http://localhost:8080')

const { detail, pending, error, loaded, load } = useVideoDetail(resourceId, {
  apiBase: apiBase.value,
  authToken: authToken.value ?? undefined
})

// 视频详情 SEO：title 用视频标题；description 用 description 字段截断到 ~155 字符；
// og:type='article' 让 Facebook/Twitter 把它当作文章而非首页；player.posterUrl 作 og:image，
// 缺省回退到全站默认图（useSeo 内部处理）。
useSeo({
  title: () => detail.value?.title || t('seo.video.index.title'),
  description: () => {
    // 老数据是脏 HTML（见 LegacyRichText 注释），SEO meta 不能带标签——先剥成纯文本再截断。
    // 投稿系统切结构化 JSON 后，这里换成 plainTextFromJson(content_json)。
    const raw = toLegacyPlainText(detail.value?.description)
    if (!raw) return t('seo.video.detail.descriptionFallback')
    return raw.length > 155 ? `${raw.slice(0, 155)}…` : raw
  },
  image: () => detail.value?.player?.posterUrl ?? null,
  ogType: 'article'
})

// 玩家组件 ref：远端弹幕通过 expose 的 injectRemoteDanmaku 注入到画面
const playerPanelRef = ref<{
  injectRemoteDanmaku?: (payload: { text: string; color?: string; mode?: 0 | 1 | 2; time?: number }) => void
  getCurrentTime?: () => number
} | null>(null)

const { watching, connect: connectSocket, disconnect: disconnectSocket, sendDanmaku } = useVideoSocket(resourceId, {
  wsBase: wsBase.value,
  authToken: authToken.value ?? undefined,
  // 稳定 deviceId 让"同一浏览器多次刷新"不被算成多人。后端拿不到 deviceId 时
  // 会用 sid 兜底——而 sid 每次重连都不一样，那才是幽灵观众的根源。
  deviceId: getOrCreateDeviceId() ?? undefined,
  // 自己发出去的弹幕也会从 /topic/video.{id} 推回来，artplayer 已在本地注入过；
  // 这里只把"别人发的"再注入一次，避免重复。识别方式：本机已发记录的指纹 + 时间窗。
  onDanmaku: (msg) => {
    if (consumeOwnDanmakuFingerprint(msg.text, msg.time)) return
    playerPanelRef.value?.injectRemoteDanmaku?.({
      text: msg.text,
      color: msg.color,
      mode: msg.mode,
      time: msg.time
    })
  }
})

// 本机已发弹幕指纹：发送时记录 text + time 戳，5 秒内被自己 echo 回来时跳过注入
const ownDanmakuFingerprints: Array<{ text: string; time: number; expireAt: number }> = []

function rememberOwnDanmaku(text: string, time: number) {
  const now = Date.now()
  for (let i = ownDanmakuFingerprints.length - 1; i >= 0; i--) {
    if (ownDanmakuFingerprints[i]!.expireAt < now) ownDanmakuFingerprints.splice(i, 1)
  }
  ownDanmakuFingerprints.push({ text, time, expireAt: now + 5000 })
}

function consumeOwnDanmakuFingerprint(text: string, time: number): boolean {
  const now = Date.now()
  for (let i = 0; i < ownDanmakuFingerprints.length; i++) {
    const fp = ownDanmakuFingerprints[i]!
    if (fp.expireAt < now) continue
    if (fp.text === text && Math.abs(fp.time - time) < 0.5) {
      ownDanmakuFingerprints.splice(i, 1)
      return true
    }
  }
  return false
}

function handleDanmakuSend(payload: { text: string; color: string; mode: 0 | 1 | 2 }) {
  const text = payload.text.trim()
  if (!text) return
  if (!isAuthenticated.value) {
    openAuthDialog('login')
    return
  }
  const time = playerPanelRef.value?.getCurrentTime?.() ?? 0
  rememberOwnDanmaku(text, time)
  try {
    // color/mode 由播放器面板的样式选择器（外部"A"按钮 popover 或全屏发射器）提供，
    // 这里直接透传给 STOMP，使其他观众看到的颜色/位置与发送者一致。
    sendDanmaku({ text, time, color: payload.color, mode: payload.mode })
  } catch (err) {
    if (typeof console !== 'undefined') {
      console.warn('[VideoDetailPage] 弹幕发送失败：', err)
    }
  }
}

/**
 * 玩家面板在游客状态下点击登录/注册链接、或在全屏发射器里尝试发送弹幕时
 * 触发；对话框模式由 mode 决定（注册 vs 登录），其余统一走 login。
 */
function handleRequestAuth(mode: 'login' | 'register') {
  openAuthDialog(mode === 'register' ? 'register' : 'login')
}

// ============== 选集切换 ==============

/**
 * 用户点击选集列表中的某一集时触发。
 * 切换 active 标记 + 更新 player.sourceUrl → 触发 VideoPlayerPanel 的 watcher 切换视频。
 */
function handleEpisodeSwitch(episode: VideoEpisodeDTO) {
  if (!episode.sourceUrl || episode.active) return
  // 翻转 active 标记
  detail.value.episodes = detail.value.episodes.map((ep) => ({
    ...ep,
    active: ep.id === episode.id
  }))
  // 更新播放器源地址 → 触发 VideoPlayerPanel 内部 watcher 切换视频
  detail.value.player = {
    ...detail.value.player,
    sourceUrl: episode.sourceUrl
  }
}

// ============== 点赞 / 收藏 / 关注 ==============
const actionStatus = ref<VideoActionStatus>({ liked: false, collected: false })
const likeBusy = ref(false)
const collectBusy = ref(false)
const followBusy = ref(false)

// 给 ResourceActionRail 用：把 liked / collected 拼成激活的 key 集合
const activeActionKeys = computed(() => {
  const keys: string[] = []
  if (actionStatus.value.liked) keys.push('like')
  if (actionStatus.value.collected) keys.push('favorite')
  return keys
})

async function refreshActionStatus() {
  if (!resourceId.value) return
  if (!authToken.value) {
    actionStatus.value = { liked: false, collected: false }
    return
  }
  try {
    actionStatus.value = await fetchVideoActionStatus(resourceId.value, {
      apiBase: apiBase.value,
      authToken: authToken.value
    })
  } catch (err) {
    if (typeof console !== 'undefined') {
      console.warn('[VideoDetailPage] 加载交互状态失败：', err)
    }
  }
}

async function handleAction(payload: { key: string }) {
  if (payload.key === 'like') return handleLikeToggle()
  if (payload.key === 'favorite') return handleCollectToggle()
  if (payload.key === 'comment') {
    const el = typeof document !== 'undefined' ? document.querySelector('[data-testid="comment-panel"]') : null
    el?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
    return
  }
  if (payload.key === 'share') return handleShare()
  // download / 其他动作目前还没有后端接口，留给后续接入
}

async function handleLikeToggle() {
  if (!isAuthenticated.value) return openAuthDialog('login')
  if (!resourceId.value || likeBusy.value) return
  likeBusy.value = true
  // 乐观更新：先翻 liked + 计数 ±1，让视觉/数字立刻响应；服务端确认后用真实状态落定。
  const wasLiked = actionStatus.value.liked
  actionStatus.value = { ...actionStatus.value, liked: !wasLiked }
  bumpActionCount('like', wasLiked ? -1 : 1)
  try {
    const liked = await toggleVideoLike(resourceId.value, {
      apiBase: apiBase.value,
      authToken: authToken.value ?? undefined
    })
    // 服务端可能返回与本地预期不同的状态（重复点击/竞态），用真实值校准
    if (liked !== !wasLiked) {
      actionStatus.value = { ...actionStatus.value, liked }
      bumpActionCount('like', liked ? 1 : -1)  // 反向再补一次差
    }
    feedback.success(liked ? t('feedback.actions.liked') : t('feedback.actions.unliked'))
  } catch (err) {
    // 失败回滚 UI；ApiError 由全局 hook 弹 toast，这里只回滚状态
    actionStatus.value = { ...actionStatus.value, liked: wasLiked }
    bumpActionCount('like', wasLiked ? 1 : -1)
    if (typeof console !== 'undefined') {
      console.warn('[VideoDetailPage] 点赞失败：', err)
    }
  } finally {
    likeBusy.value = false
  }
}

async function handleCollectToggle() {
  if (!isAuthenticated.value) return openAuthDialog('login')
  if (!resourceId.value || collectBusy.value) return
  collectBusy.value = true
  // 收藏跟点赞同款乐观逻辑：状态翻转 + count 同步增减。
  const wasCollected = actionStatus.value.collected
  actionStatus.value = { ...actionStatus.value, collected: !wasCollected }
  bumpActionCount('favorite', wasCollected ? -1 : 1)
  try {
    const collected = await toggleVideoCollect(resourceId.value, {
      apiBase: apiBase.value,
      authToken: authToken.value ?? undefined
    })
    if (collected !== !wasCollected) {
      actionStatus.value = { ...actionStatus.value, collected }
      bumpActionCount('favorite', collected ? 1 : -1)
    }
    feedback.success(collected ? t('feedback.actions.collected') : t('feedback.actions.uncollected'))
  } catch (err) {
    actionStatus.value = { ...actionStatus.value, collected: wasCollected }
    bumpActionCount('favorite', wasCollected ? 1 : -1)
    if (typeof console !== 'undefined') {
      console.warn('[VideoDetailPage] 收藏失败：', err)
    }
  } finally {
    collectBusy.value = false
  }
}

/**
 * 给操作栏某个 action 的 count 临时加减——跟乐观更新搭配用，无需 await load() 整页重拉。
 * count 是字符串（"1.2万"等格式化结果），所以要先解格式化。简化处理：只对纯数字字符串做加减；
 * "万"/"亿" 这类大数情况下加 1 看不出变化，直接保留原值——操作栏数字过万的视频极少，
 * 命中场景几乎没有。
 */
function bumpActionCount(key: string, delta: number) {
  if (!detail.value?.actions) return
  const idx = detail.value.actions.findIndex((a) => a.key === key)
  if (idx < 0) return
  const action = detail.value.actions[idx]
  if (!action) return
  const current = action.count
  if (!current) return
  const num = Number(current)
  if (!Number.isFinite(num)) return  // "1.2万" 这种格式化值跳过
  const next = Math.max(0, num + delta)
  detail.value.actions = detail.value.actions.map((a, i) => i === idx ? { ...a, count: String(next) } : a)
}

async function handleFollowToggle() {
  if (!isAuthenticated.value) return openAuthDialog('login')
  const authorId = detail.value.author.id
  if (!authorId || followBusy.value) return
  followBusy.value = true
  // 乐观更新：先翻转，失败再回滚
  const previous = detail.value.author.followed
  detail.value.author.followed = !previous
  try {
    await toggleAuthorFollow(authorId, {
      apiBase: apiBase.value,
      authToken: authToken.value ?? undefined
    })
    feedback.success(previous ? t('feedback.actions.unfollowed') : t('feedback.actions.followed'))
  } catch (err) {
    detail.value.author.followed = previous
    if (typeof console !== 'undefined') {
      console.warn('[VideoDetailPage] 关注操作失败：', err)
    }
  } finally {
    followBusy.value = false
  }
}

function handleShare() {
  if (typeof window === 'undefined') return
  const url = window.location.href
  const nav = (window.navigator as Navigator & { share?: (data: { url: string; title?: string }) => Promise<void> })
  if (typeof nav.share === 'function') {
    nav.share({ url, title: detail.value.title }).catch(() => undefined)
    return
  }
  if (nav.clipboard?.writeText) {
    nav.clipboard.writeText(url).catch(() => undefined)
  }
}

/**
 * 私信跳转：未登录先唤起登录对话框；登录后带上作者 id 与名称跳到消息中心。
 * - `with` 是消息中心识别"要打开哪个会话"的 query key
 * - `name` 是占位用：消息列表里如果还没有这个会话，先用名字塞一个临时项，避免空空一片
 */
function handleDirectMessage() {
  if (!isAuthenticated.value) return openAuthDialog('login')
  const author = detail.value.author
  if (!author.id) return
  void router.push({
    path: '/messages',
    query: { with: author.id, name: author.nickname || '' }
  })
}

/**
 * 当前登录用户即作者本人：把"关注 / 私信"换成"发布文章 / 用户中心"。
 * 没登录或作者 id 为空一律视为非本人，避免空字符串相等的误判。
 */
const isAuthorSelf = computed(() => {
  const me = currentUser.value
  if (!me) return false
  const authorId = detail.value.author.id
  if (!authorId) return false
  return String(me.id) === authorId
})

function handleComposeArticle() {
  void router.push('/newposts')
}

function handleViewUserCenter() {
  // 本人查看自己的卡片：直接进账号设置
  void router.push('/account/profile')
}

/** 点击作者头像/昵称：跳到该用户的公开主页 */
function handleViewAuthor() {
  const authorId = detail.value.author.id
  if (!authorId) return
  void router.push(`/user/${authorId}`)
}

/** 点击评论作者头像/昵称：跳到该用户公开主页 */
function handleViewUser(userId: string | number) {
  if (!userId) return
  void router.push(`/user/${userId}`)
}

// ============== 评论提交 ==============
const commentSubmitting = ref(false)
/** 评论分页：当前已加载到第几页（首屏拿到的就是 page=1 的前 20 条） */
const commentLoadedPages = ref(1)
/** 是否还有更多评论可加载——首屏不知道，等首次 loadMore 失败后才能判定 */
const commentHasMore = ref(true)
const commentLoadingMore = ref(false)
/** 当前正在点赞的评论 id 集合，避免重复触发 */
const commentLikingIds = ref<string[]>([])
const commentTotalCount = computed(() => {
  // 优先用后端 ResourceDetailDTO.commentCount（真实总数），降级回当前列表长度
  // 实际后端 commentCount 字段填到了 actions 里，这里直接读 actions
  const action = detail.value?.actions?.find((a) => a.key === 'comment')
  if (action?.count) {
    const num = Number(action.count)
    if (Number.isFinite(num)) return num
  }
  return detail.value?.comments?.length ?? 0
})

async function handleCommentSubmit(payload: { content: string; parentId?: string; replyToUserId?: string }) {
  if (!isAuthenticated.value) return openAuthDialog('login')
  if (!resourceId.value || commentSubmitting.value) return
  const content = payload.content.trim()
  if (!content) return
  commentSubmitting.value = true
  try {
    const parentIdNum = payload.parentId ? Number(payload.parentId) : undefined
    const replyToIdNum = payload.replyToUserId ? Number(payload.replyToUserId) : undefined
    const comment = await postVideoComment(
      resourceId.value,
      {
        content,
        parentId: Number.isFinite(parentIdNum) ? parentIdNum : null,
        replyToUserId: Number.isFinite(replyToIdNum) ? replyToIdNum : null
      },
      { apiBase: apiBase.value, authToken: authToken.value ?? undefined }
    )
    if (payload.parentId) {
      // 子评论：挂到对应根评论的 children 末尾
      detail.value.comments = detail.value.comments.map((root) => {
        if (root.id !== payload.parentId) return root
        return { ...root, children: [...(root.children ?? []), comment] }
      })
    } else {
      // 根评论：插到列表最前
      detail.value.comments = [comment, ...detail.value.comments]
    }
    // 评论数 +1（不区分根/子，都要计数）
    bumpActionCount('comment', 1)
    feedback.success(t('feedback.actions.commentPosted'))
  } catch (err) {
    if (typeof console !== 'undefined') {
      console.warn('[VideoDetailPage] 评论发布失败：', err)
    }
  } finally {
    commentSubmitting.value = false
  }
}

/**
 * 加载更多评论：拉下一页根评论（含每条的 children），追加到列表尾。
 */
async function handleLoadMoreComments() {
  if (!resourceId.value || commentLoadingMore.value || !commentHasMore.value) return
  commentLoadingMore.value = true
  try {
    const nextPage = commentLoadedPages.value + 1
    const result = await fetchCommentsPage(resourceId.value, nextPage, {
      apiBase: apiBase.value,
      authToken: authToken.value ?? undefined
    })
    detail.value.comments = [...detail.value.comments, ...result.items]
    commentLoadedPages.value = nextPage
    commentHasMore.value = result.hasMore
  } catch (err) {
    if (typeof console !== 'undefined') {
      console.warn('[VideoDetailPage] 加载更多评论失败：', err)
    }
  } finally {
    commentLoadingMore.value = false
  }
}

/**
 * 切换评论点赞：乐观更新（先翻 isLiked + likes ±1），服务端校准；失败回滚。
 * 评论列表是嵌套树（root + children），改对应那一条要先找到位置。
 */
async function handleCommentLike(payload: { commentId: string }) {
  if (!isAuthenticated.value) return openAuthDialog('login')
  if (!resourceId.value) return
  const commentId = payload.commentId
  if (commentLikingIds.value.includes(commentId)) return

  // 在评论树里找到目标，记录"操作前"状态用于乐观更新与回滚
  const target = findCommentInTree(detail.value.comments, commentId)
  if (!target) return
  const wasLiked = target.isLiked
  // 乐观翻转
  mutateCommentInTree(detail.value.comments, commentId, (c) => ({
    ...c,
    isLiked: !wasLiked,
    likes: Math.max(0, c.likes + (wasLiked ? -1 : 1))
  }))
  commentLikingIds.value = [...commentLikingIds.value, commentId]

  try {
    const liked = await toggleCommentLike(resourceId.value, commentId, {
      apiBase: apiBase.value,
      authToken: authToken.value ?? undefined
    })
    // 服务端真实状态如果跟乐观值不一致（重复点击 / 竞态），用真实值校准——再翻一次
    if (liked !== !wasLiked) {
      mutateCommentInTree(detail.value.comments, commentId, (c) => ({
        ...c,
        isLiked: liked,
        likes: Math.max(0, c.likes + (liked ? 1 : -1))
      }))
    }
  } catch (err) {
    // 失败回滚 UI
    mutateCommentInTree(detail.value.comments, commentId, (c) => ({
      ...c,
      isLiked: wasLiked,
      likes: Math.max(0, c.likes + (wasLiked ? 1 : -1))
    }))
    if (typeof console !== 'undefined') {
      console.warn('[VideoDetailPage] 评论点赞失败：', err)
    }
  } finally {
    commentLikingIds.value = commentLikingIds.value.filter((id) => id !== commentId)
  }
}

/** 在嵌套评论树（根 + children）里找到指定 id 的评论 */
function findCommentInTree(roots: typeof detail.value.comments, commentId: string) {
  for (const root of roots) {
    if (root.id === commentId) return root
    const child = root.children?.find((c) => c.id === commentId)
    if (child) return child
  }
  return null
}

/**
 * 在嵌套评论树里替换指定 id 的评论（用 mutator 函数计算新值）。
 *
 * 关键约束：**没匹配到目标的 root 必须保持原引用不变**，否则 Vue 会无谓重建整个 tree，
 * 触发子组件 v-if（如回复输入框）的 unmount → mount 循环，本地状态全丢。
 *
 * 历史 bug：早期写法用 `root.children.map(...)` 后比较 `newChildren !== root.children`——
 * Array.map **永远返回新数组**，引用永不等，所以 mutator 没匹配到目标也会让所有 root 重建。
 * 表现是用户点击回复展开输入框后再点其他按钮（点赞等），输入框消失、页面卡死。
 *
 * 现在用 findIndex 精确判定"这个 root 是否需要更新"，没匹配的 root 原样返回。
 */
function mutateCommentInTree(
  roots: typeof detail.value.comments,
  commentId: string,
  mutator: (c: typeof roots[number]) => typeof roots[number]
) {
  let mutated = false
  const next = roots.map((root) => {
    if (root.id === commentId) {
      mutated = true
      return mutator(root)
    }
    if (root.children?.length) {
      const childIdx = root.children.findIndex((c) => c.id === commentId)
      if (childIdx >= 0) {
        const newChildren = [...root.children]
        const target = newChildren[childIdx]
        if (target) {
          newChildren[childIdx] = mutator(target)
          mutated = true
          return { ...root, children: newChildren }
        }
      }
    }
    return root  // 没匹配到，保持原引用
  })
  if (mutated) detail.value.comments = next
}

const hasTitle = computed(() => detail.value.title.trim().length > 0)
const hasAuthor = computed(() => detail.value.author.id.length > 0 || detail.value.author.nickname.trim().length > 0)
const hasEpisodes = computed(() => detail.value.episodes.length > 0)
const hasRecommendations = computed(() => detail.value.recommendations.length > 0)
const hasPromotion = computed(() => detail.value.promotionImageUrl.trim().length > 0)
const hasDescription = computed(() => detail.value.description.trim().length > 0 || detail.value.tags.length > 0)
// 骨架显示条件：尚未拿到任何数据就显示。
// 之前用 pending && !loaded && !hasTitle，问题是 pending 默认 false——
// SSR 渲染那一刻 onMounted 还没跑、load() 还没调用，pending 仍然是 false，
// 浏览器先看到一段"什么都没有"的空白 HTML，等 JS 水合 + onMounted 触发后
// 骨架才出现，体感是"空白闪一下 → 骨架 → 数据"。
//
// 改成基于 loaded：只要数据没回来（且不是错误态），就一直显示骨架。
// 服务端 HTML 直接带骨架；客户端 hydrate 时若数据已到则立刻切真，否则
// 继续显示骨架直到接口返回，全程没有"空白窗口"。
const showSkeleton = computed(() => !loaded.value && !error.value && !hasTitle.value)
const showErrorState = computed(() => Boolean(error.value) && !loaded.value)
const errorMessage = computed(() => {
  const err = error.value
  if (err instanceof Error) return err.message
  if (typeof err === 'string') return err
  return t('video.detail.loadFailed')
})

async function bootstrapWatchingFromRest() {
  if (!resourceId.value) return
  try {
    const snapshot = await fetchVideoStats(resourceId.value, { apiBase: apiBase.value })
    if (watching.value === 0) watching.value = snapshot.watching
  } catch (_err) {
    // /stats 失败不阻塞页面渲染
  }
}

onMounted(async () => {
  void load()
  void bootstrapWatchingFromRest()
  // 已登录用户：先拿 5 分钟 WS ticket（authToken 内存里没有就从后端拉）。
  // 游客：跳过，useVideoSocket 内部允许匿名建连。
  if (isAuthenticated.value && !authToken.value) {
    await session.ensureWebSocketTicket()
  }
  void connectSocket()
  void refreshActionStatus()
})

// 鉴权状态切换：登录后重拉 like/collect 状态；登出后清空并重连 socket（让 STOMP 用新的 token 头）。
//
// 注意：onMounted 里 ensureWebSocketTicket 会让 authToken 从 null 变成 ticket——这种"首次填充"
// 不应该触发重连（onMounted 紧接着会 connect）。所以只在 prev 已有值的"真实切换"场景才重连。
watch(authToken, async (next, prev) => {
  if (next === prev) return
  void refreshActionStatus()
  if (!prev) return  // 首次填充 token，让 onMounted 的 connect 自然进行
  try {
    await disconnectSocket()
  } catch (_e) {
    // 忽略断开异常
  }
  void connectSocket()
})
</script>

<template>
  <div data-testid="video-detail-page" class="grid gap-6 pb-28 lg:grid-cols-[5.5rem_minmax(0,1fr)_20rem] lg:pb-0">
    <aside class="order-2 lg:order-1">
      <ResourceActionRail
        :actions="detail.actions"
        :active-keys="activeActionKeys"
        :loading="showSkeleton"
        @action="handleAction"
      />
    </aside>

    <main data-testid="video-detail-main" class="order-1 min-w-0 space-y-5 lg:order-2">
      <div
        v-if="showErrorState"
        data-testid="video-detail-error"
        class="flex flex-col items-start gap-3 rounded-xl border border-red-100 bg-red-50/70 p-5 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300"
      >
        <div class="inline-flex items-center gap-2 font-semibold">
          <UIcon name="i-lucide-circle-alert" class="size-4" />
          {{ errorMessage }}
        </div>
        <button
          data-testid="video-detail-retry"
          type="button"
          class="rounded-full border border-red-200 bg-white px-3.5 py-1 text-xs font-semibold text-red-600 transition hover:bg-red-50 dark:border-red-900 dark:bg-slate-900 dark:text-red-300"
          @click="load()"
        >
          {{ t('video.detail.retry') }}
        </button>
      </div>

      <header v-if="hasTitle" class="space-y-2.5">
        <h1 data-testid="video-detail-title" class="text-[1.75rem] font-extrabold leading-tight text-slate-950 dark:text-slate-50">
          {{ detail.title }}
        </h1>
        <div class="flex flex-wrap items-center gap-3 text-sm text-slate-500 dark:text-slate-400">
          <span class="rounded bg-blue-50 px-2.5 py-1 text-[0.6875rem] font-bold text-blue-600 dark:bg-blue-950/50 dark:text-blue-300">{{ detail.type }}</span>
          <span v-if="detail.publishedAt">{{ detail.publishedAt }}</span>
          <span v-if="detail.views" class="inline-flex items-center gap-1"><UIcon name="i-lucide-eye" class="size-4" />{{ detail.views }}</span>
          <span v-if="detail.likes" class="inline-flex items-center gap-1"><UIcon name="i-lucide-thumbs-up" class="size-4" />{{ detail.likes }}</span>
        </div>
      </header>

      <header v-else-if="showSkeleton" data-testid="video-detail-title-skeleton" class="space-y-2.5" aria-hidden="true">
        <div class="h-7 w-2/3 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
        <div class="flex gap-2">
          <div class="h-4 w-12 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
          <div class="h-4 w-20 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
          <div class="h-4 w-16 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
        </div>
      </header>

      <VideoPlayerPanel
        ref="playerPanelRef"
        :player="detail.player"
        :danmaku="detail.danmaku"
        :watching="watching"
        :can-send-danmaku="isAuthenticated"
        @danmaku-send="handleDanmakuSend"
        @request-auth="handleRequestAuth"
      />

      <AuthorCompactBar
        v-if="hasAuthor"
        :author="detail.author"
        :follow-busy="followBusy"
        :is-self="isAuthorSelf"
        @follow-toggle="handleFollowToggle"
        @direct-message="handleDirectMessage"
        @compose-article="handleComposeArticle"
        @view-user-center="handleViewUserCenter"
        @view-author="handleViewAuthor"
      />
      <!-- 作者条骨架：移动端始终显示在主区，xl 及以上由右侧栏 AuthorProfileCard 接管，
           所以骨架也只在 xl 以下显示 -->
      <div
        v-else-if="showSkeleton"
        data-testid="video-detail-author-bar-skeleton"
        class="flex items-center gap-3 rounded-xl border border-slate-100 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:hidden"
        aria-hidden="true"
      >
        <div class="size-12 animate-pulse rounded-full bg-slate-200 dark:bg-slate-800" />
        <div class="min-w-0 flex-1 space-y-2">
          <div class="h-4 w-1/3 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
          <div class="h-3 w-2/3 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
        </div>
        <div class="h-8 w-16 animate-pulse rounded-full bg-slate-200 dark:bg-slate-800" />
      </div>
      <VideoEpisodeScroller v-if="hasEpisodes" :episodes="detail.episodes" @episode-select="handleEpisodeSwitch" />

      <section v-if="hasDescription" class="rounded-xl border border-slate-100 bg-white p-5 text-base text-slate-600 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
        <!--
          简介内容：旧站点 (WordPress + 采集) 的脏 HTML 通过 LegacyRichText 走白名单清洗后渲染。
          新投稿系统上线后会切到结构化 JSON 渲染器，这里改组件名即可，详见 LegacyRichText.vue 顶部说明。
        -->
        <LegacyRichText v-if="detail.description" :html="detail.description">
          <template #empty>
            {{ t('video.detail.emptyDescription') }}
          </template>
        </LegacyRichText>
        <p v-else class="text-slate-400 dark:text-slate-500">{{ t('video.detail.emptyDescription') }}</p>
        <div v-if="detail.tags.length" class="mt-4 flex flex-wrap gap-2.5">
          <span v-for="tag in detail.tags" :key="tag" class="rounded-full bg-slate-50 px-3.5 py-1.5 text-sm text-slate-500 dark:bg-slate-800 dark:text-slate-300">{{ tag }}</span>
        </div>
      </section>
      <!-- 简介/标签骨架：跟真简介区域同高，避免加载完成后页面突然抖动 -->
      <section
        v-else-if="showSkeleton"
        data-testid="video-detail-description-skeleton"
        class="space-y-2.5 rounded-xl border border-slate-100 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
        aria-hidden="true"
      >
        <div class="h-4 w-full animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
        <div class="h-4 w-11/12 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
        <div class="h-4 w-3/4 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
      </section>

      <CommentPanel
        :comments="detail.comments"
        :total-count="commentTotalCount"
        :submitting="commentSubmitting"
        :has-more="commentHasMore"
        :loading-more="commentLoadingMore"
        :liking-ids="commentLikingIds"
        @comment-submit="handleCommentSubmit"
        @comment-like="handleCommentLike"
        @load-more="handleLoadMoreComments"
        @view-user="handleViewUser"
      />
    </main>

    <aside data-testid="video-detail-sidebar" class="order-3 space-y-5 lg:pt-10">
      <div v-if="hasAuthor" data-testid="desktop-author-profile" class="hidden lg:block">
        <AuthorProfileCard
          :author="detail.author"
          :follow-busy="followBusy"
          :is-self="isAuthorSelf"
          @follow-toggle="handleFollowToggle"
          @direct-message="handleDirectMessage"
          @compose-article="handleComposeArticle"
          @view-user-center="handleViewUserCenter"
          @view-author="handleViewAuthor"
        />
      </div>
      <!--
        桌面端作者卡骨架：跟 AuthorProfileCard 同构（banner + 头像 overlap + 昵称 + bio + 3 列统计 + 2 按钮），
        高度对齐避免数据回来后页面位移；banner 用 h-40 与真实卡 (h-40) 保持一致。
      -->
      <section
        v-else-if="showSkeleton"
        data-testid="desktop-author-profile-skeleton"
        class="hidden overflow-hidden rounded-lg border border-slate-100 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:block"
        aria-hidden="true"
      >
        <div class="h-40 animate-pulse bg-slate-200 dark:bg-slate-800" />
        <div class="px-4 pb-4 text-center">
          <div class="mx-auto -mt-12 size-24 animate-pulse rounded-full bg-slate-200 ring-4 ring-white shadow-md dark:bg-slate-800 dark:ring-slate-900" />
          <div class="mt-3 flex items-center justify-center gap-1.5">
            <div class="h-5 w-24 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
            <div class="h-5 w-10 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
          </div>
          <div class="mt-2 space-y-1.5">
            <div class="mx-auto h-3 w-3/4 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
            <div class="mx-auto h-3 w-1/2 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
          </div>
          <div class="mt-4 grid grid-cols-3 gap-2">
            <div v-for="n in 3" :key="n" class="space-y-1.5">
              <div class="mx-auto h-5 w-10 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
              <div class="mx-auto h-3 w-8 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
            </div>
          </div>
          <div class="mt-4 grid grid-cols-2 gap-2">
            <div class="h-9 animate-pulse rounded-md bg-slate-200 dark:bg-slate-800" />
            <div class="h-9 animate-pulse rounded-md bg-slate-200 dark:bg-slate-800" />
          </div>
        </div>
      </section>
      <div v-if="hasEpisodes" data-testid="desktop-episode-list" class="hidden lg:block">
        <VideoEpisodeList :episodes="detail.episodes" @episode-select="handleEpisodeSwitch" />
      </div>
      <section class="rounded-xl border border-slate-100 bg-white p-5 text-sm text-slate-500 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        <h2 class="mb-3 text-base font-bold text-slate-900 dark:text-slate-100">{{ t('video.detail.resourceInfo') }}</h2>
        <div class="rounded-lg bg-emerald-50 px-3.5 py-2.5 font-semibold text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-300">
          {{ t('video.detail.resourceBanner') }}
        </div>
      </section>
      <RecommendationList v-if="hasRecommendations" :items="detail.recommendations" />
      <!-- 推荐位骨架：3 行视频卡占位 -->
      <section
        v-else-if="showSkeleton"
        data-testid="video-detail-recommendations-skeleton"
        class="space-y-3 rounded-xl border border-slate-100 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
        aria-hidden="true"
      >
        <div class="h-4 w-24 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
        <div v-for="n in 3" :key="n" class="flex gap-3">
          <div class="aspect-video w-28 shrink-0 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
          <div class="min-w-0 flex-1 space-y-2">
            <div class="h-3.5 w-full animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
            <div class="h-3 w-1/2 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
          </div>
        </div>
      </section>
      <section v-if="hasPromotion" data-testid="video-detail-promotion" class="relative min-h-56 overflow-hidden rounded-xl bg-slate-950 p-6 text-white shadow-md">
        <img class="absolute inset-0 h-full w-full object-cover opacity-70" :src="detail.promotionImageUrl" alt="">
        <div class="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/30 to-transparent" />
        <div class="relative mt-20">
          <span class="rounded bg-white/10 px-2.5 py-1 text-xs">{{ t('video.detail.promotionTag') }}</span>
          <h2 class="mt-3 text-xl font-bold">{{ t('video.detail.promotionTitle') }}</h2>
          <p class="mt-2 text-sm text-white/70">{{ t('video.detail.promotionSubtitle') }}</p>
        </div>
      </section>
    </aside>
  </div>
</template>
