<script setup lang="ts">
import LoadErrorState from '../../../components/ui/LoadErrorState.vue'
/**
 * 帖子详情复用文章布局、操作栏及作者卡。
 * 宽屏侧栏展示作者、版块和相关帖子；窄屏将侧栏信息排在正文与回复之间。
 */
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useI18n, useRoute, useRouter, navigateTo } from '#imports'
import ContentDetailLayout from '../../../components/content/detail/ContentDetailLayout.vue'
import ContentCoverBanner from '../../../components/content/detail/ContentCoverBanner.vue'
import ArticleActionRail from '../../../components/content/common/ArticleActionRail.vue'
import AuthorProfileCard from '../../../components/content/detail/AuthorProfileCard.vue'
import ForumRichText from '../../../components/forum/ForumRichText.vue'
import ForumBreadcrumb from '../../../components/forum/ForumBreadcrumb.vue'
import ForumSubjectLink from '../../../components/forum/ForumSubjectLink.vue'
import ForumBoardCard from '../../../components/forum/ForumBoardCard.vue'
import ForumBoardCardSkeleton from '../../../components/forum/ForumBoardCardSkeleton.vue'
import ForumRelatedTopicsCard from '../../../components/forum/ForumRelatedTopicsCard.vue'
import ForumTopicDetailSkeleton from '../../../components/forum/ForumTopicDetailSkeleton.vue'
import { submitReport, type ReportReason } from '../../../features/moderation/api/reports'
import ConfirmDialog from '../../../components/ui/ConfirmDialog.vue'
import { useForumBoards } from '../../../composables/forum/useForumBoards'
import { useForumModeration } from '../../../composables/forum/useForumModeration'
import { useForumTopic } from '../../../composables/forum/useForumTopic'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useAuthDialog } from '../../../composables/auth/useAuthDialog'
import { usePublicProfile } from '../../../composables/user/usePublicProfile'
import { useFollow } from '../../../composables/user/useFollow'
import { useCopyWithFeedback } from '../../../composables/ui/useCopyWithFeedback'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useSharePoster } from '../../../composables/ui/useSharePoster'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { useSiteSettings } from '../../../composables/system/useSiteSettings'
import { isCreatorPublishTypeEnabled } from '../../../features/system/model/sitePolicy'
import { useSeo } from '../../../composables/ui/useSeo'
import { useStickySidebar } from '../../../composables/ui/useStickySidebar'
import type { DraftMention } from '../../../composables/content/useMentionDraft'
import type { ForumReply } from '../../../features/forum/api/forum'
import { commentHtmlToText, commentTextToHtml } from '../../../utils/commentHtml'
import { richTextToPlainText } from '../../../features/content/presentation/richTextSanitizer'
import type { ArticleActionView, ArticleAuthorView, ArticleCommentView } from '../../../features/content/api/articleDetail'
import { formatContentDate } from '../../../features/content/presentation/detailPresentation'
import { formatMessageTime } from '../../../utils/messageTime'
import { routeParamId, isValidId } from '../../../utils/id'
import { safeImageUrl } from '../../../utils/safeUrl'

const CommentPanel = defineAsyncComponent(() => import('../../../components/content/detail/CommentPanel.vue'))
const ImageLightbox = defineAsyncComponent(() => import('../../../components/content/common/ImageLightbox.vue'))
const ReportDialog = defineAsyncComponent(() => import('../../../components/moderation/ReportDialog.vue'))
const ForumPollPanel = defineAsyncComponent(() => import('../../../components/forum/ForumPollPanel.vue'))
const ForumModeratorMenu = defineAsyncComponent(() => import('../../../components/forum/ForumModeratorMenu.vue'))

const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const feedback = useFeedback()
const { copyText } = useCopyWithFeedback()
const { openSharePoster } = useSharePoster()
const { isAuthenticated, currentUser, sessionKey } = useAuthSession()
const { openAuthDialog } = useAuthDialog()
const siteSettings = useSiteSettings()
const composeDisabled = computed(() =>
  !(['VIDEO', 'MUSIC', 'GALLERY', 'LITERATURE', 'GAME', 'FORUM'] as const)
    .some(type => isCreatorPublishTypeEnabled(type, siteSettings.modules.value))
)

// 页面实例在帖子间复用（相关帖子跳转只换路由参数），id 必须保持响应式
const topicId = computed(() => routeParamId(route.params.id))
const pageIdentity = computed(() => JSON.stringify([topicId.value, sessionKey.value]))
const pageActions = useRequestScope(pageIdentity)
if (!isValidId(topicId.value)) {
  await navigateTo('/community', { replace: true })
}
watch(topicId, (value) => {
  if (!isValidId(value)) void navigateTo('/community', { replace: true })
})

// 首屏加载由 useForumTopic 内部的 useAsyncData 接管：SSR 直出、客户端跳转由骨架屏兜底
const {
  topic, replies, highlightedReplies, related, relatedPending, hasMore, pending, repliesPending, repliesError, loadMoreError, submitting, togglingAction,
  likingReplyIds, expandingReplyIds, editingReplyIds, error, replySort,
  refresh, reloadReplies, retryReloadReplies, loadMoreReplies, expandChildren, submitReply, toggleFavorite,
  toggleReplyLike, accept, markAccepted, syncReplyHighlight, votePoll,
  deleteTopic, deleteReply, editReply, removeReplyLocally, refreshDetail, rate
} = useForumTopic(topicId)

// 版块目录由共享组合函数预取，客户端跳转时复用当前会话的目录。
const { findBySlug, setFollowing: setBoardFollowing, following: boardFollowing, loaded: boardsLoaded } = useForumBoards({ immediate: true })

// 封禁作者的帖子不展示作者卡（简介、关注、私信是给正常账号的），也就不取他的主页资料
const authorId = computed(() => topic.value?.contentMasked ? undefined : topic.value?.author.id)
const { profile: authorProfile, setFollowed } = usePublicProfile(authorId)
const { pending: followBusy, setFollowing: setUserFollowing } = useFollow()
const topicSidebarRef = ref<HTMLElement | null>(null)
const { stickySidebarStyle: topicSidebarStyle } = useStickySidebar(topicSidebarRef)

/** 封禁作者的帖子对普通读者只剩屏蔽提示（后端已清空标题）；版主与管理员照常看原标题 */
const displayTitle = computed(() => topic.value?.contentMasked
  ? t('common.bannedAuthor.title')
  : topic.value?.title ?? '')
/** 封面属于公开预览资料；正文阅读权限继续由正文区域的门禁控制。 */
const coverUrl = computed(() => topic.value?.contentMasked ? '' : safeImageUrl(topic.value?.coverImage))
const coverFailed = ref(false)
const coverPreviewOpen = ref(false)
const coverPreviewImages = computed(() => [{ id: 'cover', src: coverUrl.value, alt: displayTitle.value }])
watch([pageIdentity, coverUrl], () => {
  coverFailed.value = false
  coverPreviewOpen.value = false
})

useSeo({
  title: () => displayTitle.value || t('seo.forum.index.title'),
  description: () => topic.value?.title
    ? `${topic.value.title} - ${t('seo.forum.topic.descriptionFallback')}`
    : t('seo.forum.topic.descriptionFallback'),
  // 作者被封禁的帖子不让搜索引擎收录（爬虫拿到的本就是屏蔽版）
  robots: () => topic.value?.authorBanned ? 'noindex,follow' : undefined
})

// 版主/管理员：治理条 + 可删除他人回复（判权仍在后端，这里只决定入口）。
// immediate 在这里而不是在治理条组件里：组件自身要靠这份权限决定是否显示，
// 由它自己去拉就成了「没权限所以不加载、没加载所以没权限」。
const {
  canModerate,
  deleteReply: moderateDeleteReply,
  highlightReply,
  acceptReply: moderateAccept
} = useForumModeration({ immediate: true })
const canModerateTopic = computed(() => canModerate(topic.value?.boardSlug))

const isTopicAuthor = computed(() => !!topic.value && !!currentUser.value
  && String(currentUser.value.id) === topic.value.author.id)
const canReply = computed(() => !!topic.value && !topic.value.locked && topic.value.status === 'PUBLISHED')
// 版主可以代楼主采纳（老站 question_answer_adopt_other）；判权仍以后端为准
const canAccept = computed(() => !!topic.value && topic.value.type === 'QUESTION'
  && !topic.value.solved && (isTopicAuthor.value || canModerateTopic.value))
const board = computed(() => findBySlug(topic.value?.boardSlug))

// ---------- 左侧操作栏（复用 ArticleActionRail，i18n 走 forum.topic.actions） ----------
// 帖子评分就是这里的「顶 / 踩」——它不该在正文下面再单独摆一块面板，
// 所以做成操作栏里的投票组：△ 加分 · 总分 · ▽ 扣分。
const actions = computed<ArticleActionView[]>(() => {
  if (!topic.value) return []
  const discussion: ArticleActionView[] = [
    { key: 'comment', label: t('forum.topic.actions.comment'), icon: 'i-lucide-message-circle', count: String(topic.value.replyCount) },
    { key: 'share', label: t('forum.topic.actions.share'), icon: 'i-lucide-share-2' }
  ]
  // 屏蔽的帖子只剩回复与分享：评分、收藏都是对内容的认可，后端也会 403
  if (topic.value.contentMasked) return discussion
  return [
    {
      key: 'score',
      label: t('forum.topic.actions.score'),
      icon: 'i-mdi-triangle-outline',
      count: String(topic.value.scoreTotal),
      toggle: true,
      down: { key: 'scoreDown', label: t('forum.topic.actions.scoreDown'), icon: 'i-mdi-triangle-down-outline' }
    },
    { key: 'favorite', label: t('forum.topic.actions.favorite'), icon: 'i-lucide-star', count: String(topic.value.favoriteCount), toggle: true },
    ...discussion
  ]
})
// myScore 是我在这帖上的净分（±5 封顶），正负决定哪一头亮着
const activeActionKeys = computed(() => {
  const keys: string[] = []
  const mine = topic.value?.myScore ?? 0
  if (mine > 0) keys.push('score')
  if (mine < 0) keys.push('scoreDown')
  if (topic.value?.favorited) keys.push('favorite')
  return keys
})
// 只标记正在请求的那个动作，避免评分时收藏按钮也一起进入 busy 闪烁
const busyActionKeys = computed(() => {
  if (togglingAction.value === 'score') return ['score', 'scoreDown']
  return togglingAction.value === 'favorite' ? [togglingAction.value] : []
})
/** 不能给自己的帖子评分（后端也会 403），按钮直接置灰而不是等报错。 */
const disabledActionKeys = computed(() => isTopicAuthor.value ? ['score', 'scoreDown'] : [])

function handlePageAction({ key }: { key: string }) {
  if (key === 'report') {
    openReport('topic')
    return
  }
  if (key === 'score' || key === 'scoreDown' || key === 'favorite') {
    if (!isAuthenticated.value) {
      openAuthDialog('login')
      return
    }
    if (key === 'favorite') void toggleFavorite()
    else void rate(key === 'score' ? 1 : -1)
    return
  }
  if (key === 'comment') {
    document.querySelector('[data-testid="comment-panel"], [data-testid="forum-comment-panel"]')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    return
  }
  if (key === 'share' && typeof window !== 'undefined') {
    if (topic.value) {
      openSharePoster({
        kind: 'FORUM',
        title: displayTitle.value,
        coverUrl: coverUrl.value || null,
        authorName: topic.value.contentMasked ? null : (authorView.value.nickname || topic.value.author.displayName),
        authorAvatarUrl: topic.value.contentMasked ? null : authorView.value.avatarUrl,
        metaBadge: topic.value.boardName || board.value?.name || null,
        summary: topic.value.contentMasked ? '' : richTextToPlainText(topic.value.contentHtml),
        tags: topic.value.labels.map(label => label.name),
        publishedAt: topic.value.createdAt ? formatContentDate(topic.value.createdAt) : null
      })
      return
    }
    void copyText(window.location.href, {
      successMessage: { title: t('forum.topic.shareCopied') }
    })
  }
}

// ---------- 右栏作者卡（复用 AuthorProfileCard，数据来自公开主页） ----------
const authorView = computed<ArticleAuthorView>(() => {
  const profile = authorProfile.value
  const fallback = topic.value?.author
  return {
    id: fallback?.id ?? '',
    nickname: profile?.nickname ?? fallback?.displayName ?? '',
    level: profile?.level ?? fallback?.level ?? 0,
    bio: profile?.bio ?? '',
    avatarUrl: profile?.avatar ?? fallback?.avatarUrl ?? '',
    coverUrl: profile?.banner ?? '',
    followed: profile?.followed ?? false,
    stats: [
      { key: 'contents', label: t('forum.topic.author.stats.contents'), value: String((profile?.contentCount ?? 0) + (profile?.postCount ?? 0)) },
      { key: 'following', label: t('forum.topic.author.stats.following'), value: String(profile?.followingCount ?? 0) },
      { key: 'followers', label: t('forum.topic.author.stats.followers'), value: String(profile?.followerCount ?? 0) }
    ]
  }
})

/** 按作者卡片上显示的状态说要哪一种；先改过去，失败改回（提示由全局 http 钩子负责） */
async function handleFollowToggle() {
  if (!isAuthenticated.value) {
    openAuthDialog('login')
    return
  }
  if (!authorId.value || followBusy.value) return
  const target = authorId.value
  const request = pageActions.begin()
  const before = authorProfile.value?.followed ?? false
  setFollowed(!before)
  try {
    const result = await setUserFollowing(target, !before)
    if (request.current() && authorId.value === target) setFollowed(result.followed)
  } catch {
    if (request.current() && authorId.value === target) setFollowed(before)
  } finally { request.finish() }
}

function handleViewAuthor() {
  if (authorId.value) void router.push(`/user/${authorId.value}`)
}

function handleComposeArticle() {
  if (composeDisabled.value) return
  if (isCreatorPublishTypeEnabled('FORUM', siteSettings.modules.value)) {
    void router.push('/creator/new?type=FORUM')
    return
  }
  void router.push('/creator/new')
}

// ---------- 回复区（复用 CommentPanel；服务端净化 HTML 富文本渲染，纯文本兜底） ----------
function toCommentView(reply: ForumReply): ArticleCommentView {
  return {
    id: reply.id,
    userId: reply.author.id,
    author: reply.author.displayName,
    avatarUrl: reply.author.avatarUrl,
    ...(typeof reply.author.level === 'number' ? { authorLevel: reply.author.level } : {}),
    content: commentHtmlToText(reply.contentHtml),
    contentHtml: reply.contentHtml,
    postedAt: formatMessageTime(reply.createdAt),
    editedAt: reply.editedAt ?? undefined,
    likes: reply.likeCount,
    isLiked: reply.liked,
    replyToUser: reply.replyToUserName ?? undefined,
    replyToUserId: reply.replyToUserId ?? undefined,
    floorNo: reply.floorNo ?? undefined,
    accepted: reply.accepted || undefined,
    highlighted: reply.highlighted || undefined,
    authorBanned: reply.authorBanned || undefined,
    contentMasked: reply.contentMasked || undefined,
    childCount: reply.childCount,
    children: reply.children.map(toCommentView)
  }
}
const commentViews = computed(() => replies.value.map(toCommentView))
const highlightedViews = computed(() => highlightedReplies.value.map(toCommentView))

async function handleCommentSubmit(payload: {
  content: string
  parentId?: string
  replyToUserId?: string
  mentions?: DraftMention[]
  images?: string[]
}) {
  const unlocked = topic.value && (!topic.value.accessible || topic.value.contentHtml.includes('data-hide-locked="reply"'))
  // 编辑框是纯文本，后端存的是净化后的富文本——这里做一次文本→HTML：
  // 换行转 <br>、``` 转 pre/code、附件转 <img>，选中的 @ 对象还原成 span[data-mention]。
  const result = await submitReply(
    commentTextToHtml(payload.content, payload.mentions, payload.images),
    payload.parentId ? { replyId: payload.parentId, replyToUserId: payload.replyToUserId } : undefined
  )
  if (!result.ok) return result
  feedback.success({ title: t('forum.topic.replySuccess') })
  if (unlocked) await refreshDetail()
  return { ok: true as const }
}

/** 版主标记/取消精彩回复。 */
async function handleCommentHighlight({ commentId, highlighted }: { commentId: string, highlighted: boolean }) {
  const request = pageActions.begin()
  try {
    const message = await highlightReply(commentId, highlighted)
    if (!request.current() || message === null) return
    feedback.success({ title: message })
    await syncReplyHighlight(commentId, highlighted)
  } catch {
    // 全局 toast 兜底（403 会带上后端的判权文案）
  } finally { request.finish() }
}

function handleCommentLike({ commentId }: { commentId: string }) {
  void toggleReplyLike(commentId)
}

async function handleCommentEdit({ commentId, content }: { commentId: string, content: string }) {
  try {
    await editReply(commentId, commentTextToHtml(content))
  } catch {
    // 全局 toast 兜底
  }
}

// 楼层排序：正序（楼层）/ 最新 / 最热，切换后整页重拉
const replySortOptions = computed(() => [
  { key: 'asc', label: t('forum.topic.comments.sortOldest') },
  { key: 'desc', label: t('forum.topic.comments.sortLatest') },
  { key: 'hot', label: t('forum.topic.comments.sortHot') }
])

function handleReplySortChange(sort: string) {
  if (sort === 'asc' || sort === 'desc' || sort === 'hot') void reloadReplies({ sort })
}

async function handleCommentAccept({ commentId }: { commentId: string }) {
  const request = pageActions.begin()
  try {
    // 楼主走自己的采纳端点；版主代采纳走治理端点（会写审计流水）
    if (isTopicAuthor.value) {
      if (!await accept(commentId)) return
    } else {
      if (await moderateAccept(topicId.value, commentId) === null) return
      if (!request.current()) return
      markAccepted(commentId)
    }
    if (request.current()) feedback.success({ title: t('forum.topic.acceptSuccess') })
  } catch {
    // 全局 toast 兜底
  } finally { request.finish() }
}

function handleViewUser(userId: string | number) {
  void router.push(`/user/${userId}`)
}

// ---------- 作者管理（编辑/删除）与举报 ----------
function handleEditTopic() {
  navigateTo(`/creator/new?type=FORUM&topic=${topicId.value}`)
}

/** 确认弹窗状态：'topic' 删整帖 / 回复 id 删回复；null 关闭。 */
const confirmTarget = ref<'topic' | string | null>(null)
const confirmDialogMounted = ref(false)
watch(confirmTarget, (target) => {
  if (target !== null) confirmDialogMounted.value = true
}, { immediate: true })
const confirmBusy = ref(false)
const confirmMessage = computed(() => confirmTarget.value === 'topic'
  ? t('forum.topic.deleteConfirm')
  : t('forum.topic.replyDeleteConfirm'))

function handleCommentDelete({ commentId }: { commentId: string }) {
  confirmTarget.value = commentId
}

/** 回复是否由当前用户所发；决定删除走作者端点还是版主端点。 */
function isOwnReply(replyId: string): boolean {
  const me = currentUser.value?.id
  if (me === undefined || me === null) return false
  const match = (list: ArticleCommentView[]): boolean => list.some(item =>
    (item.id === replyId && item.userId === String(me)) || match(item.children ?? []))
  return match(commentViews.value)
}

async function onConfirmDelete() {
  const target = confirmTarget.value
  if (!target || confirmBusy.value) return
  const request = pageActions.begin()
  confirmBusy.value = true
  try {
    if (target === 'topic') {
      if (!await deleteTopic() || !request.current()) return
      feedback.success({ title: t('forum.topic.deleteSuccess') })
      await navigateTo('/community')
    } else if (isOwnReply(target)) {
      if (!await deleteReply(target) || !request.current()) return
      feedback.success({ title: t('forum.topic.replyDeleteSuccess') })
    } else {
      // 别人的回复：只有版主/管理员能删，走治理端点（会写审计流水）
      await moderateDeleteReply(target)
      if (!request.current()) return
      removeReplyLocally(target)
      feedback.success({ title: t('forum.topic.replyDeleteSuccess') })
    }
    if (request.current()) confirmTarget.value = null
  } catch {
    // ApiError 已由全局 http-errors 插件 toast
  } finally {
    if (request.current()) confirmBusy.value = false
    request.finish()
  }
}

/** 举报弹窗：null 关闭，'topic' 举报整帖，其余为回复 id。 */
const reportTarget = ref<'topic' | string | null>(null)
const reportDialogMounted = ref(false)
watch(reportTarget, (target) => {
  if (target !== null) reportDialogMounted.value = true
}, { immediate: true })
const reportBusy = ref(false)
watch(pageIdentity, () => {
  confirmTarget.value = null
  confirmBusy.value = false
  reportTarget.value = null
  reportBusy.value = false
}, { flush: 'sync' })

function openReport(target: 'topic' | string) {
  if (!isAuthenticated.value) {
    openAuthDialog('login')
    return
  }
  reportTarget.value = target
}

async function onSubmitReport(payload: { reason: ReportReason, detail: string }) {
  const target = reportTarget.value
  if (!target || reportBusy.value) return
  const request = pageActions.begin()
  reportBusy.value = true
  try {
    // 帖子与回复只是举报中心的两种目标类型，共用同一个端点
    await submitReport(
      target === 'topic'
        ? { targetType: 'TOPIC', targetId: topicId.value }
        : { targetType: 'REPLY', targetId: target },
      payload
    )
    if (!request.current()) return
    feedback.success({ title: t('report.success') })
    reportTarget.value = null
  } catch {
    // 全局 toast 兜底
  } finally {
    if (request.current()) reportBusy.value = false
    request.finish()
  }
}

async function onFollowBoard() {
  if (!isAuthenticated.value) {
    openAuthDialog('login')
    return
  }
  if (board.value) await setBoardFollowing(board.value.slug, !board.value.followed)
}

const typeBadge = computed(() => {
  if (!topic.value) return null
  if (topic.value.status === 'PENDING') {
    return { label: t('forum.badge.pending'), cls: 'bg-[var(--md-custom-color-warning-container)] text-[var(--md-custom-color-on-warning-container)]' }
  }
  if (topic.value.status === 'REJECTED') {
    return { label: t('forum.manage.status.REJECTED'), cls: 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]' }
  }
  if (topic.value.type === 'QUESTION') {
    return topic.value.solved
      ? { label: t('forum.badge.solved'), cls: 'bg-[var(--md-custom-color-success-container)] text-[var(--md-custom-color-on-success-container)]' }
      : { label: t('forum.badge.question'), cls: 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]' }
  }
  return null
})
</script>

<template>
  <div class="pb-10">
    <!-- 只有真正加载失败（且不在重试中）才展示错误态；首屏/切换一律走下方骨架 -->
    <LoadErrorState v-if="error && !pending" data-testid="forum-topic-error" :pending="pending" :message="error" retry-test-id="forum-topic-retry" @retry="refresh()">
      <template #actions>
        <NuxtLink to="/community" class="text-sm font-medium text-[var(--md-sys-color-primary)] transition-colors hover:underline">{{ t('forum.title') }}</NuxtLink>
      </template>
    </LoadErrorState>

    <!-- 加载中也渲染完整三栏布局：主列/操作栏/侧栏各自出骨架，与文章详情页一致 -->
    <ContentDetailLayout
      v-else
      page-test-id="forum-topic-page"
      main-test-id="forum-topic-main"
      sidebar-test-id="forum-topic-sidebar"
    >
      <template #actions>
        <ArticleActionRail
          :actions="actions"
          :active-keys="activeActionKeys"
          :busy-keys="busyActionKeys"
          :disabled-keys="disabledActionKeys"
          :loading="pending"
          :show-report="!isTopicAuthor && !topic?.contentMasked"
          i18n-namespace="forum.topic.actions"
          @action="handlePageAction"
        />
      </template>

      <!-- 主列 -->
      <template v-if="topic">
        <header class="space-y-2.5">
          <ForumBreadcrumb
            :board-slug="topic.boardSlug"
            :board-name="topic.boardName"
            :board-icon="board?.icon"
            :board-category-name="board?.categoryName"
          />
          <div data-testid="forum-topic-heading" class="flex flex-wrap items-center gap-x-2 gap-y-2">
            <h1 class="min-w-0 max-w-full break-words text-[1.75rem] font-extrabold leading-tight text-[var(--md-sys-color-on-surface)]">
              {{ displayTitle }}
            </h1>
            <div v-if="typeBadge || topic.featured" data-testid="forum-topic-badges" class="flex flex-wrap items-center gap-1.5">
              <span v-if="typeBadge" :class="['whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold', typeBadge.cls]">{{ typeBadge.label }}</span>
              <span v-if="topic.featured" class="whitespace-nowrap rounded-full bg-[var(--md-sys-color-primary-container)] px-2.5 py-1 text-xs font-semibold text-[var(--md-sys-color-on-primary-container)]">{{ t('forum.badge.featured') }}</span>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-3 text-sm text-[var(--md-sys-color-on-surface-variant)]">
            <time v-if="topic.createdAt" :datetime="topic.createdAt">{{ formatContentDate(topic.createdAt) }}</time>
            <span class="inline-flex items-center gap-1"><UIcon name="i-lucide-eye" class="size-4" />{{ topic.viewCount }}</span>
            <!-- 楼主：编辑 / 删除。举报不在这里——它和文章详情页一样收在左侧操作栏。 -->
            <template v-if="isTopicAuthor">
              <md-text-button
                type="button"
                data-testid="forum-topic-edit"
                class="topic-meta-action"
                @click="handleEditTopic"
              >
                <UIcon slot="icon" name="i-lucide-pencil" class="size-4" />{{ t('forum.topic.edit') }}
              </md-text-button>
              <md-text-button
                type="button"
                data-testid="forum-topic-delete"
                class="topic-meta-action topic-meta-action--danger"
                @click="confirmTarget = 'topic'"
              >
                <UIcon slot="icon" name="i-lucide-trash-2" class="size-4" />{{ t('forum.topic.delete') }}
              </md-text-button>
            </template>
            <!-- 版主/管理员的治理动作：收在 ⋯ 菜单里，与楼主动作同一行同一量级 -->
            <ForumModeratorMenu
              v-if="canModerateTopic"
              :topic="topic"
              @changed="refreshDetail"
              @removed="navigateTo('/community')"
              @edit="handleEditTopic"
            />
            <template v-for="label in topic.labels" :key="label.id">
              <ForumSubjectLink v-if="label.kind === 'TOPIC'" :id="label.id" :name="label.name" />
              <span v-else class="rounded-full bg-[var(--md-sys-color-surface-container-high)] px-2.5 py-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ label.name }}</span>
            </template>
          </div>
        </header>

        <template v-if="coverUrl">
          <LoadErrorState
            v-if="coverFailed"
            data-testid="forum-topic-cover-error"
            compact
            :pending="pending"
            :message="t('forum.topic.coverLoadFailed')"
            retry-test-id="forum-topic-cover-retry"
            @retry="coverFailed = false"
          />
          <button
            v-else
            :key="`${topic.id}:${coverUrl}`"
            type="button"
            data-testid="forum-topic-cover-open"
            class="block w-full cursor-zoom-in rounded-[var(--md-sys-shape-large)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-primary)]"
            :aria-label="t('forum.topic.coverExpand')"
            @click="coverPreviewOpen = true"
          >
            <ContentCoverBanner
              data-testid="forum-topic-cover"
              variant="banner"
              :url="coverUrl"
              :alt="t('forum.topic.coverAlt', { title: displayTitle })"
              @error="coverFailed = true; coverPreviewOpen = false"
            />
          </button>
          <ImageLightbox
            v-if="coverPreviewOpen && !coverFailed"
            data-testid="forum-topic-cover-preview"
            :title="displayTitle"
            :images="coverPreviewImages"
            :index="0"
            @close="coverPreviewOpen = false"
          />
        </template>

        <!-- 只对作者说"仅你自己可见"；版主看到的是同一篇帖子，那句话对他不成立 -->
        <p v-if="topic.status === 'PENDING' && isTopicAuthor" class="rounded-xl bg-orange-50 px-4 py-3 text-sm text-orange-600 dark:bg-orange-950/40 dark:text-orange-300">
          {{ t('forum.topic.pendingTip') }}
        </p>
        <!-- 版主/管理员看得到封禁作者的原文：提醒一句，其他人看到的是屏蔽提示 -->
        <p
          v-if="topic.authorBanned && !topic.contentMasked"
          data-testid="forum-topic-banned-notice"
          class="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600 dark:bg-red-950/40 dark:text-red-300"
        >
          {{ t('common.bannedAuthor.moderatorNotice') }}
        </p>

        <!-- 封禁作者的帖子：正文换成屏蔽提示，别人的回复照常显示在下面 -->
        <div
          v-if="topic.contentMasked"
          data-testid="forum-topic-masked"
          class="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 py-10 text-center dark:border-slate-700 dark:bg-slate-800/40"
        >
          <UIcon name="i-lucide-ban" class="size-8 text-slate-400" />
          <p class="text-sm text-slate-500 dark:text-slate-400">
            {{ t('common.bannedAuthor.masked') }}
          </p>
        </div>

        <!-- 帖子级阅读门槛未满足：正文替换为解锁引导 -->
        <div
          v-else-if="!topic.accessible"
          data-testid="forum-topic-gate"
          class="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 py-10 text-center dark:border-slate-700 dark:bg-slate-800/40"
        >
          <UIcon name="i-lucide-lock" class="size-8 text-slate-400" />
          <p class="text-sm text-slate-500 dark:text-slate-400">
            {{ t(`forum.topic.gate.${topic.viewAccess}`) }}
          </p>
          <md-filled-button
            v-if="!isAuthenticated"
            type="button"
            @click="openAuthDialog('login')"
          >
            {{ t('forum.topic.gate.signinAction') }}
          </md-filled-button>
        </div>

        <section v-else data-testid="forum-topic-body" class="rounded-[var(--md-sys-shape-extra-large)] bg-white p-5 sm:p-6 dark:bg-slate-900">
          <ForumRichText :html="topic.contentHtml" variant="reading" />
          <ForumPollPanel
            v-if="topic.poll"
            :poll="topic.poll"
            :can-vote="isAuthenticated && topic.status === 'PUBLISHED'"
            :submitting="togglingAction === 'poll'"
            @vote="optionIds => votePoll(optionIds)"
          />
        </section>
      </template>

      <!-- 首屏/切换骨架：结构对齐真实布局避免加载完跳动 -->
      <ForumTopicDetailSkeleton v-else />

      <ConfirmDialog
        v-if="confirmDialogMounted"
        :open="confirmTarget !== null"
        :message="confirmMessage"
        :submitting="confirmBusy"
        confirm-test-id="forum-confirm-submit"
        test-id="forum-confirm-dialog"
        @confirm="onConfirmDelete"
        @close="confirmTarget = null"
      />
      <ReportDialog
        v-if="reportDialogMounted"
        :open="reportTarget !== null"
        :submitting="reportBusy"
        @submit="onSubmitReport"
        @close="reportTarget = null"
      />

      <template #sidebar>
        <div
          ref="topicSidebarRef"
          data-testid="forum-topic-sidebar-rail"
          class="space-y-5 xl:sticky xl:top-[var(--ef-sticky-sidebar-top,0px)]"
          :style="topicSidebarStyle"
        >
          <div v-if="!topic?.contentMasked" class="hidden lg:block">
            <AuthorProfileCard
              :author="authorView"
              :follow-busy="followBusy"
              :is-self="isTopicAuthor"
              :compose-disabled="composeDisabled"
              :loading="pending"
              i18n-prefix="forum.topic"
              @follow-toggle="handleFollowToggle"
              @direct-message="router.push('/messages')"
              @compose-article="handleComposeArticle"
              @view-user-center="router.push('/account')"
              @view-author="handleViewAuthor"
            />
          </div>

          <div
            v-if="board || (topic && !boardsLoaded) || related.length || (relatedPending && !topic?.contentMasked)"
            data-testid="forum-topic-context"
            class="space-y-5"
          >
            <ForumBoardCard
              v-if="board"
              :board="board"
              :following="boardFollowing"
              @follow="onFollowBoard"
            />
            <ForumBoardCardSkeleton v-else-if="topic && !boardsLoaded" />

            <ForumRelatedTopicsCard
              v-if="related.length || (relatedPending && !topic?.contentMasked)"
              :items="related"
              :loading="relatedPending && !related.length"
            />
          </div>
        </div>
      </template>

      <template #discussion>
        <div data-testid="forum-comment-panel">
          <CommentPanel
            :comments="commentViews"
            :highlighted-comments="highlightedViews"
            :total-count="topic?.replyCount ?? 0"
            :loading="pending"
            :submitting="submitting"
            :has-more="hasMore"
            :loading-more="repliesPending"
            :replies-error="repliesError"
            :load-more-error="loadMoreError"
            :liking-ids="likingReplyIds"
            :expanding-ids="expandingReplyIds"
            :editing-ids="editingReplyIds"
            :allow-creation="canReply"
            :acceptable="canAccept"
            :sort="replySort"
            :sort-options="replySortOptions"
            :on-submit-comment="handleCommentSubmit"
            i18n-prefix="forum.topic"
            deletable
            editable
            reportable
            mentionable
            multiline
            :moderating="canModerateTopic"
            @comment-like="handleCommentLike"
            @comment-accept="handleCommentAccept"
            @comment-delete="handleCommentDelete"
            @comment-edit="handleCommentEdit"
            @comment-report="({ commentId }) => openReport(commentId)"
            @comment-highlight="handleCommentHighlight"
            @comment-expand-children="({ commentId }) => expandChildren(commentId)"
            @load-more="loadMoreReplies"
            @retry-replies="retryReloadReplies"
            @retry-load-more="loadMoreReplies"
            @sort-change="handleReplySortChange"
            @view-user="handleViewUser"
          />
        </div>
      </template>
    </ContentDetailLayout>
  </div>
</template>

<style scoped>
/* 楼主元信息行里的编辑 / 删除：文字按钮，压到 28px 与右侧时间、浏览数同一行 */
.topic-meta-action {
  --md-text-button-container-height: 1.75rem;
  --md-text-button-label-text-size: 0.8125rem;
  --md-text-button-label-text-color: var(--md-sys-color-on-surface-variant);
  --md-text-button-icon-color: var(--md-sys-color-on-surface-variant);
}

.topic-meta-action--danger {
  --md-text-button-label-text-color: var(--md-sys-color-error);
  --md-text-button-hover-label-text-color: var(--md-sys-color-error);
  --md-text-button-focus-label-text-color: var(--md-sys-color-error);
  --md-text-button-pressed-label-text-color: var(--md-sys-color-error);
  --md-text-button-icon-color: var(--md-sys-color-error);
  --md-text-button-hover-icon-color: var(--md-sys-color-error);
  --md-text-button-focus-icon-color: var(--md-sys-color-error);
  --md-text-button-pressed-icon-color: var(--md-sys-color-error);
}
</style>
