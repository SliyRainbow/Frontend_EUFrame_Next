<script setup lang="ts">
/**
 * 用户主页（公开）：横幅 + 头像 + 昵称 + 操作按钮 + 内容 tab。
 *
 * 操作按钮放在名片右侧（aside-actions slot）：
 * - 自己看：单按钮"用户中心"（与 account 的"个人主页"按钮形状/位置对齐）
 * - 别人看：关注 + 私信
 *
 * 作品、收藏、评论与关注数据均由正式 API 加载。
 */
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { definePageMeta, useI18n, useRoute, useRouter, useRuntimeConfig } from '#imports'
import ProfileHero from '../../components/user/ProfileHero.vue'
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
import ConfirmDialog from '../../components/ui/ConfirmDialog.vue'
import SearchField from '../../components/ui/SearchField.vue'
import MixedContentCard from '../../components/content/cards/MixedContentCard.vue'
import MasonryGrid from '../../components/content/common/MasonryGrid.vue'
import ProductCardSkeleton from '../../components/commerce/ProductCardSkeleton.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import MixedContentCardSkeleton from '../../components/content/skeletons/MixedContentCardSkeleton.vue'
import CommentItemSkeleton from '../../components/content/skeletons/CommentItemSkeleton.vue'
import UserTopicCardSkeleton from '../../components/user/UserTopicCardSkeleton.vue'
import UserCardSkeleton from '../../components/user/UserCardSkeleton.vue'
import CardList from '../../components/content/common/CardList.vue'
import type { UserProfileVO } from '../../features/user/api/profile'
import { useAuthDialog } from '../../composables/auth/useAuthDialog'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useDebouncedKeywordSearch } from '../../composables/ui/useDebouncedKeywordSearch'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useFollow } from '../../composables/user/useFollow'
import { useSiteSettings } from '../../composables/system/useSiteSettings'
import { useReportDialog } from '../../composables/moderation/useReportDialog'
import { usePublicProfile } from '../../composables/user/usePublicProfile'
import { useUserCollectionFolders } from '../../composables/user/useUserCollectionFolders'
import { useUserContent, type FavoriteKind, type UserContentTabKey, type WorksSortOption, type WorksTypeFilter } from '../../composables/user/useUserContent'
import { useSeo } from '../../composables/ui/useSeo'
import { useTablist } from '../../composables/ui/useTablist'
import { totalFavoriteCount } from '../../features/user/api/profile'
import { blockUser, fetchBlockStatus, unblockUser } from '../../features/user/api/userBlocks'
import { ApiError } from '../../services/http'
import { ApiProblemCode } from '../../services/apiProblemCode'
import { resolveErrorMessage } from '../../utils/errorMessage'
import { routeQueryValue } from '../../utils/id'
import { CONTENT_CARD_COLUMNS, useContentCardGap } from '../../features/content/presentation/cardLayout'
import {
  addArticleToCollection,
  fetchArticleCollectionMembership,
  removeArticleFromCollection,
  type CollectionFolder,
  type CollectionVisibility
} from '../../features/content/api/collectionFolders'
import {
  AUTHOR_WORKS_MAX_KEYWORD_LENGTH,
  AUTHOR_WORKS_SORT_OPTIONS,
  COLLECTION_ARTICLE_MEDIA_TYPES,
  type CollectionArticleType,
  type UserCommentVO,
  type UserContentItem
} from '../../features/content/api/userContent'
import type { ForumTopicSummary } from '../../features/forum/api/forum'
import type { StorefrontProduct } from '../../features/commerce/model/storefront'

const CollectionFolderBar = defineAsyncComponent(() => import('../../components/user/CollectionFolderBar.vue'))
const CollectionArticleCard = defineAsyncComponent(() => import('../../components/user/CollectionArticleCard.vue'))
const ProductCard = defineAsyncComponent(() => import('../../components/commerce/ProductCard.vue'))
const UserCommentCard = defineAsyncComponent(() => import('../../components/user/UserCommentCard.vue'))
const UserTopicCard = defineAsyncComponent(() => import('../../components/user/UserTopicCard.vue'))
const UserCard = defineAsyncComponent(() => import('../../components/user/UserCard.vue'))
const ReportDialog = defineAsyncComponent(() => import('../../components/moderation/ReportDialog.vue'))
const CollectionFolderFormDialog = defineAsyncComponent(() => import('../../components/user/CollectionFolderFormDialog.vue'))
const CollectionMoveDialog = defineAsyncComponent(() => import('../../components/user/CollectionMoveDialog.vue'))

const contentCardGap = useContentCardGap()

definePageMeta({
  layout: 'default'
})

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const { currentUser, isAuthenticated, sessionKey } = useAuthSession()
const { openAuthDialog } = useAuthDialog()
const siteSettings = useSiteSettings()
const feedback = useFeedback()
const apiBase = useRuntimeConfig().public.apiBase as string | undefined

const userId = computed(() => Array.isArray(route.params.id) ? route.params.id[0] : route.params.id)
const { profile, pending, error, refresh, setFollowed } = usePublicProfile(userId)
const { setFollowing, pending: followBusy } = useFollow()
const report = useReportDialog()
const reportDialogMounted = ref(false)
watch(report.isOpen, (open) => {
  if (open) reportDialogMounted.value = true
}, { immediate: true })

const isSelf = computed(() => Boolean(currentUser.value && profile.value && String(currentUser.value.id) === String(profile.value.id)))
/**
 * 封禁账号与系统占位账号没有公开主页：后端只给名字、头像与等级，这里简介处换成说明，
 * 不给关注、私信、举报，也不展示内容 tab（封禁账号的作品、帖子、评论本来就已屏蔽）。
 */
const standing = computed(() => profile.value?.standing ?? 'ACTIVE')
const restricted = computed(() => standing.value !== 'ACTIVE')
const storefront = computed(() => {
  if (restricted.value || !siteSettings.isModuleEnabled('market')) return null
  return profile.value?.storefront ?? null
})
const storefrontPath = computed(() =>
  storefront.value ? `/market/shops/${encodeURIComponent(storefront.value.merchantId)}` : null
)
const storefrontTitle = computed(() => {
  const s = storefront.value
  if (!s) return ''
  const action = t('userHome.actions.visitShop')
  if (s.shopName && s.activeProductCount > 0) {
    return t('userHome.actions.storefrontTitleWithCount', { action, shop: s.shopName, count: s.activeProductCount })
  }
  if (s.shopName) {
    return t('userHome.actions.storefrontTitle', { action, shop: s.shopName })
  }
  if (s.activeProductCount > 0) {
    return `${action} (${t('userHome.actions.storefrontProductCount', { count: s.activeProductCount })})`
  }
  return action
})
const canBlock = computed(() =>
  isAuthenticated.value && Boolean(currentUser.value) && Boolean(profile.value) && !isSelf.value && !restricted.value
)

const isBlocked = ref(false)
const blockBusy = ref(false)
const blockConfirmOpen = ref(false)
const blockConfirmDialogMounted = ref(false)
watch(blockConfirmOpen, (open) => {
  if (open) blockConfirmDialogMounted.value = true
}, { immediate: true })
let blockStatusSeq = 0

watch([canBlock, () => profile.value?.id, () => sessionKey.value], async ([allowed, targetId]) => {
  const seq = ++blockStatusSeq
  isBlocked.value = false
  blockConfirmOpen.value = false
  if (!allowed || targetId == null || targetId === '') return
  try {
    const status = await fetchBlockStatus(String(targetId), { apiBase })
    if (seq === blockStatusSeq && String(profile.value?.id) === String(targetId)) {
      isBlocked.value = Boolean(status?.blocked)
    }
  } catch {
    if (seq === blockStatusSeq) isBlocked.value = false
  }
}, { immediate: true })

useSeo({
  title: () => profile.value?.nickname ?? '',
  description: () => {
    const p = profile.value
    if (!p) return ''
    return p.bio
      ? t('seo.user.descriptionWithBio', { nickname: p.nickname, bio: p.bio })
      : t('seo.user.descriptionFallback', { nickname: p.nickname })
  },
  image: () => profile.value?.avatar ?? null,
  ogType: 'profile',
  robots: () => restricted.value ? 'noindex,follow' : undefined
})

interface TabDef {
  key: UserContentTabKey
  labelKey: string
  icon: string
}
const allTabs: TabDef[] = [
  { key: 'works', labelKey: 'userHome.tabs.works', icon: 'i-lucide-layout-grid' },
  { key: 'posts', labelKey: 'userHome.tabs.posts', icon: 'i-lucide-message-square-text' },
  { key: 'favorites', labelKey: 'userHome.tabs.favorites', icon: 'i-lucide-bookmark' },
  { key: 'comments', labelKey: 'userHome.tabs.comments', icon: 'i-lucide-message-square' },
  { key: 'following', labelKey: 'userHome.stats.following', icon: 'i-lucide-users' },
  { key: 'followers', labelKey: 'userHome.tabs.followers', icon: 'i-lucide-users' }
]
const tabs = computed(() =>
  allTabs.filter(tab => tab.key !== 'posts' || siteSettings.isModuleEnabled('community'))
)
/**
 * 当前 tab 由 URL 的 ?tab= 决定，而不是组件内部 ref。
 *
 * 这样账户中心的统计格子才能直接链过来（点"动态"落到动态栏目），
 * 顺带让 tab 可被分享、可被前进/后退还原。写回用 replace 而不是 push：
 * 来回点几下 tab 不该在历史里堆一串记录，否则用户按返回得点很多次才回得去。
 */
const TAB_KEYS: readonly UserContentTabKey[] = allTabs.map(tab => tab.key)

/** 未知 tab 值一律回落到作品，不给伪造的 query 留渲染分支 */
const activeTab = computed<UserContentTabKey>(() => {
  const raw = routeQueryValue(route.query.tab) as UserContentTabKey | undefined
  return raw && TAB_KEYS.includes(raw) ? raw : 'works'
})

function selectTab(key: UserContentTabKey) {
  if (key === activeTab.value) return
  const query = { ...route.query }
  // 默认 tab 不写进 URL，保持 /user/7 这样的干净地址
  if (key === 'works') delete query.tab
  else query.tab = key
  if (key !== 'favorites') {
    delete query.kind
    delete query.folder
  }
  void router.replace({ query })
}

const {
  tablistRef: profileTablistRef,
  tablistAttrs: profileTablistAttrs,
  tabAttrs: profileTabAttrs,
  panelAttrs: profilePanelAttrs,
  onKeydown: onProfileTabKeydown
} = useTablist<UserContentTabKey>({
  keys: () => tabs.value.map(tab => tab.key),
  activeKey: activeTab,
  onSelect: selectTab,
  isPanelMounted: key => key === activeTab.value
})

const content = useUserContent()
const userFolders = useUserCollectionFolders()

const WORKS_TYPE_OPTIONS: readonly WorksTypeFilter[] = ['ALL', ...COLLECTION_ARTICLE_MEDIA_TYPES]
const WORKS_SORT_OPTIONS: readonly WorksSortOption[] = AUTHOR_WORKS_SORT_OPTIONS
const WORKS_SEARCH_DEBOUNCE_MS = 300

const {
  keywordInput: worksKeywordInput,
  onInput: onWorksKeywordInput,
  onSubmit: onWorksKeywordSubmit,
  setKeyword: setWorksKeywordInput
} = useDebouncedKeywordSearch({
  delayMs: WORKS_SEARCH_DEBOUNCE_MS,
  maxLength: AUTHOR_WORKS_MAX_KEYWORD_LENGTH,
  onSearch: (keyword) => {
    const id = userId.value
    if (id) void content.searchWorks(id, keyword)
  }
})

const hasActiveWorksFilters = computed(() => (
  content.worksType.value !== 'ALL' || content.worksKeyword.value.length > 0
))

function worksTypeCount(type: WorksTypeFilter): number | null {
  const p = profile.value
  if (!p) return null
  switch (type) {
    case 'ALL': return typeof p.contentCount === 'number' ? Math.max(0, p.contentCount) : null
    case 'VIDEO': return typeof p.videoCount === 'number' ? Math.max(0, p.videoCount) : null
    case 'MUSIC': return typeof p.musicCount === 'number' ? Math.max(0, p.musicCount) : null
    case 'GALLERY': return typeof p.galleryCount === 'number' ? Math.max(0, p.galleryCount) : null
    case 'GAME': return typeof p.gameCount === 'number' ? Math.max(0, p.gameCount) : null
    case 'LITERATURE': return typeof p.literatureCount === 'number' ? Math.max(0, p.literatureCount) : null
  }
}

function onSelectWorksType(type: WorksTypeFilter) {
  const id = userId.value
  if (!id) return
  void content.selectWorksType(id, type)
}

function onSelectWorksSort(sort: WorksSortOption) {
  const id = userId.value
  if (!id) return
  void content.selectWorksSort(id, sort)
}

function onResetWorksFilters() {
  setWorksKeywordInput('')
  const id = userId.value
  if (!id) return
  void content.resetWorksFilters(id)
}

/**
 * 收藏 tab 的分组。
 *
 * 帖子收藏与商品收藏的后端接口都只认登录态、不接受 userId，所以这两组只在
 * 自己主页上出现；别人来看只有走公开接口的作品收藏。商品收藏本质是心愿单，
 * 这个边界是有意的。
 */
const FAVORITE_KINDS: readonly FavoriteKind[] = ['articles', 'topics', 'products']
const visibleFavoriteKinds = computed(() =>
  FAVORITE_KINDS.filter((kind) => {
    if (kind === 'topics' && !siteSettings.isModuleEnabled('community')) return false
    if (kind === 'products' && !siteSettings.isModuleEnabled('market')) return false
    return true
  })
)

const favoriteKind = computed<FavoriteKind>(() => {
  if (!isSelf.value) return 'articles'
  const raw = routeQueryValue(route.query.kind) as FavoriteKind | undefined
  return raw && visibleFavoriteKinds.value.includes(raw) ? raw : 'articles'
})

function selectFavoriteKind(kind: FavoriteKind) {
  if (kind === favoriteKind.value) return
  const query = { ...route.query }
  if (kind === 'articles') delete query.kind
  else {
    query.kind = kind
    delete query.folder
  }
  void router.replace({ query })
}

const selectedFolderId = computed<string | null>(() => {
  if (activeTab.value !== 'favorites' || favoriteKind.value !== 'articles') return null
  return routeQueryValue(route.query.folder) ?? null
})

const collectionType = ref<CollectionArticleType | null>(null)
const collectionKeyword = ref('')
const hasActiveCollectionFilters = computed(() => (
  collectionType.value !== null || collectionKeyword.value.trim().length > 0
))

function resetCollectionFilters() {
  collectionType.value = null
  collectionKeyword.value = ''
}

function selectCollectionType(nextType: CollectionArticleType | null) {
  collectionType.value = nextType
}

function updateCollectionKeyword(nextKeyword: string) {
  collectionKeyword.value = nextKeyword.trim()
}

function selectFolder(folderId: string | null) {
  if (folderId === selectedFolderId.value) return
  const query = { ...route.query }
  if (!folderId) delete query.folder
  else query.folder = folderId
  void router.replace({ query })
}

const folderFormOpen = ref(false)
const folderFormDialogMounted = ref(false)
watch(folderFormOpen, (open) => {
  if (open) folderFormDialogMounted.value = true
}, { immediate: true })
const folderFormMode = ref<'create' | 'edit'>('create')
const editingFolder = ref<CollectionFolder | null>(null)
const folderFormError = ref<string | null>(null)
const deletingFolder = ref<CollectionFolder | null>(null)
const deleteFolderDialogMounted = ref(false)
watch(deletingFolder, (folder) => {
  if (folder) deleteFolderDialogMounted.value = true
}, { immediate: true })

const busyCardArticleIds = ref<string[]>([])
const movingArticle = ref<UserContentItem | null>(null)
const moveDialogMounted = ref(false)
watch(movingArticle, (article) => {
  if (article) moveDialogMounted.value = true
}, { immediate: true })
const moveSubmitting = ref(false)

function isCardBusy(articleId: string | number): boolean {
  return busyCardArticleIds.value.includes(String(articleId))
}

function setCardBusy(articleId: string | number, busy: boolean) {
  const key = String(articleId)
  busyCardArticleIds.value = busy
    ? [...new Set([...busyCardArticleIds.value, key])]
    : busyCardArticleIds.value.filter(id => id !== key)
}

async function handleRemoveFavoriteArticle(item: UserContentItem) {
  if (!isSelf.value || isCardBusy(item.id)) return
  const articleId = String(item.id)
  const folderId = selectedFolderId.value
  const folderName = folderId
    ? userFolders.folders.value.find(folder => folder.id === folderId)?.name ?? ''
    : ''

  setCardBusy(articleId, true)
  try {
    if (folderId) {
      await removeArticleFromCollection(folderId, articleId, { apiBase })
    } else {
      const membership = await fetchArticleCollectionMembership(articleId, { apiBase })
      if (membership.collectionIds.length > 0) {
        await Promise.all(
          membership.collectionIds.map(id => removeArticleFromCollection(id, articleId, { apiBase }))
        )
      }
    }
    content.removeFavoriteItem(articleId)
    if (userId.value) void userFolders.load(userId.value, true)
    feedback.success(
      folderId
        ? t('collections.cardActions.removedFromFolder', { name: folderName })
        : t('collections.cardActions.removedFromAll')
    )
  } catch (err) {
    feedback.error(resolveErrorMessage(err, t, 'collections.cardActions.removeFailed'))
  } finally {
    setCardBusy(articleId, false)
  }
}

function openMoveArticleDialog(item: UserContentItem) {
  if (!isSelf.value || isCardBusy(item.id)) return
  movingArticle.value = item
}

function closeMoveArticleDialog() {
  if (moveSubmitting.value) return
  movingArticle.value = null
}

function handleMoveDialogCreateFolder() {
  movingArticle.value = null
  openCreateFolder()
}

async function handleMoveArticleToFolder(targetFolder: CollectionFolder) {
  const article = movingArticle.value
  if (!article || !isSelf.value || moveSubmitting.value) return
  const articleId = String(article.id)
  const sourceFolderId = selectedFolderId.value

  moveSubmitting.value = true
  setCardBusy(articleId, true)
  try {
    if (sourceFolderId) {
      await addArticleToCollection(targetFolder.id, articleId, { apiBase })
      await removeArticleFromCollection(sourceFolderId, articleId, { apiBase })
      content.removeFavoriteItem(articleId)
    } else {
      const membership = await fetchArticleCollectionMembership(articleId, { apiBase })
      if (!membership.collectionIds.includes(targetFolder.id)) {
        await addArticleToCollection(targetFolder.id, articleId, { apiBase })
      }
      const otherFolderIds = membership.collectionIds.filter(id => id !== targetFolder.id)
      if (otherFolderIds.length > 0) {
        await Promise.all(
          otherFolderIds.map(id => removeArticleFromCollection(id, articleId, { apiBase }))
        )
      }
    }
    movingArticle.value = null
    if (userId.value) void userFolders.load(userId.value, true)
    feedback.success(t('collections.cardActions.movedToFolder', { name: targetFolder.name }))
  } catch (err) {
    feedback.error(resolveErrorMessage(err, t, 'collections.cardActions.moveFailed'))
  } finally {
    moveSubmitting.value = false
    setCardBusy(articleId, false)
  }
}

function openCreateFolder() {
  folderFormMode.value = 'create'
  editingFolder.value = null
  folderFormError.value = null
  folderFormOpen.value = true
}

function openEditFolder(folder: CollectionFolder) {
  folderFormMode.value = 'edit'
  editingFolder.value = folder
  folderFormError.value = null
  folderFormOpen.value = true
}

function closeFolderForm() {
  folderFormOpen.value = false
  folderFormError.value = null
}

async function handleFolderFormSubmit(payload: { name: string, description: string, visibility: CollectionVisibility }) {
  folderFormError.value = null
  try {
    if (folderFormMode.value === 'create') {
      await userFolders.create({
        name: payload.name,
        description: payload.description || undefined,
        visibility: payload.visibility
      })
    } else if (editingFolder.value) {
      await userFolders.update(editingFolder.value.id, {
        name: payload.name,
        description: payload.description,
        visibility: payload.visibility
      })
      feedback.success(t('collections.manage.updatedFeedback'))
    }
    closeFolderForm()
  } catch (err) {
    folderFormError.value = err instanceof Error && err.message
      ? err.message
      : t(folderFormMode.value === 'create' ? 'api.content.createCollectionFolder' : 'api.content.updateCollectionFolder')
  }
}

async function handleToggleFolderVisibility(folder: CollectionFolder) {
  await userFolders.toggleVisibility(folder)
}

function requestDeleteFolder(folder: CollectionFolder) {
  if (folder.isDefault) return
  deletingFolder.value = folder
}

async function confirmDeleteFolder() {
  const target = deletingFolder.value
  if (!target) return
  const ok = await userFolders.remove(target)
  if (!ok) return
  deletingFolder.value = null
  if (selectedFolderId.value === target.id) {
    const query = { ...route.query }
    delete query.folder
    void router.replace({ query })
    if (userId.value) {
      void content.reloadFavorites(userId.value, {
        collectionId: null,
        type: collectionType.value,
        keyword: collectionKeyword.value
      })
    }
  }
}

/**
 * Tab 后挂的数字 badge：来自 profile 上的字段。
 * 作品计数来自 Content 模块，不包含 Forum 模块中的帖子。
 *
 * 收藏这一格刻意分两种口径：自己看是三类总和（与账户中心那格一致，点进来能全看到），
 * 访客不显示私有收藏总数；列表只返回访客有权读取的公开收藏。
 */
function tabCount(key: UserContentTabKey): number | null {
  const p = profile.value
  if (!p) return 0
  switch (key) {
    case 'works': return Math.max(0, p.contentCount ?? 0)
    case 'posts': return p.postCount ?? 0
    case 'favorites': return isSelf.value ? totalFavoriteCount(p) : null
    case 'comments': return p.commentCount ?? 0
    case 'followers': return p.followerCount ?? 0
    case 'following': return p.followingCount ?? 0
  }
}

const socialListPrivate = computed(() => !isSelf.value && (
  activeTab.value === 'following'
    ? profile.value?.followingListVisible === false
    : activeTab.value === 'followers' && profile.value?.followerListVisible === false
))

/** 切换 user/[id] 路径时清掉所有 tab 缓存，避免上一个用户的数据串到下一个 */
watch([userId, () => sessionKey.value], ([id]) => {
  setWorksKeywordInput('')
  resetCollectionFilters()
  movingArticle.value = null
  busyCardArticleIds.value = []
  content.reset()
  userFolders.reset()
  if (id) void loadTab(activeTab.value, id)
}, { immediate: true, flush: 'sync' })

watch([activeTab, favoriteKind], ([tab, kind]) => {
  if (tab !== 'favorites' || kind !== 'articles') {
    resetCollectionFilters()
    movingArticle.value = null
  }
})

/** profile 到位之前无法判断是不是本人，收藏分组要等它 */
const profileResolved = computed(() => Boolean(profile.value))

/**
 * 切 tab / 切收藏分组 / 改收藏筛选时按需加载——已加载过的 slot 内部会短路，不会重发。
 * 也监听 profileResolved：profile 是异步到的，它落地的那一刻 isSelf 才算数，
 * 收藏分组要到那时才能确定该取哪一份。
 */
watch([activeTab, favoriteKind, selectedFolderId, collectionType, collectionKeyword, profileResolved, socialListPrivate], () => {
  const id = userId.value
  if (id) void loadTab(activeTab.value, id)
})

async function loadTab(key: UserContentTabKey, id: number | string) {
  // 资料已到而且没有公开主页：内容 tab 不展示，也就不取
  if (restricted.value) return
  if ((key === 'following' || key === 'followers') && (!profile.value || socialListPrivate.value)) return
  switch (key) {
    case 'works': return content.loadWorks(id)
    case 'posts': return content.loadPosts(id)
    case 'favorites': return loadFavoriteKind(id)
    case 'comments': return content.loadComments(id)
    case 'followers': return content.loadFollowers(id)
    case 'following': return content.loadFollowing(id)
  }
}

async function loadFavoriteKind(id: number | string) {
  // URL 指名了分组、但 profile 还没到：此刻 favoriteKind 必然还回落在 articles
  // （isSelf 尚不可知），照它去取就是一次注定被丢弃的请求。
  // profileResolved 变化时 watch 会再来一次，那时才分得清该取哪一份。
  if (!profile.value && routeQueryValue(route.query.kind)) return
  switch (favoriteKind.value) {
    case 'topics': return content.loadFavoriteTopics()
    case 'products': return content.loadFavoriteProducts()
    default:
      void userFolders.load(id)
      return content.loadFavorites(id, {
        collectionId: selectedFolderId.value,
        type: collectionType.value,
        keyword: collectionKeyword.value
      })
  }
}

async function retryActiveTab() {
  const id = userId.value
  if (!id || restricted.value) return
  if (activeTab.value === 'works') {
    return content.reloadWorks(id)
  }
  if (activeTab.value === 'favorites' && favoriteKind.value === 'articles') {
    void userFolders.load(id)
    return content.reloadFavorites(id, {
      collectionId: selectedFolderId.value,
      type: collectionType.value,
      keyword: collectionKeyword.value
    })
  }
  return loadTab(activeTab.value, id)
}

async function loadMoreActive() {
  const id = userId.value
  if (!id) return
  switch (activeTab.value) {
    case 'works': return content.loadMoreWorks(id)
    case 'posts': return content.loadMorePosts(id)
    case 'favorites': return loadMoreFavoriteKind(id)
    case 'comments': return content.loadMoreComments(id)
    case 'followers': return content.loadMoreFollowers(id)
    case 'following': return content.loadMoreFollowing(id)
  }
}

async function loadMoreFavoriteKind(id: number | string) {
  switch (favoriteKind.value) {
    case 'topics': return content.loadMoreFavoriteTopics()
    case 'products': return content.loadMoreFavoriteProducts()
    default: return content.loadMoreFavorites(id)
  }
}

/** 收藏 tab 当前分组对应的槽，其余 tab 一一对应 */
const favoriteSlot = computed(() => {
  switch (favoriteKind.value) {
    case 'topics': return content.favoriteTopics
    case 'products': return content.favoriteProducts
    default: return content.favorites
  }
})

/** 当前 tab 的状态切片，模板里读这个判定 loading/empty/list 三态 */
const activeSlot = computed(() => {
  switch (activeTab.value) {
    case 'works': return content.works
    case 'posts': return content.posts
    case 'favorites': return favoriteSlot.value
    case 'comments': return content.comments
    case 'followers': return content.followers
    case 'following': return content.following
    default: return content.works
  }
})

/**
 * 面板渲染哪种列表形态。收藏 tab 会随分组在文章卡/帖子行/商品卡之间切换，
 * 模板判这个而不是判 activeTab，省掉一串 `activeTab === 'x' && kind === 'y'` 的复合条件。
 */
type PanelKind = 'content' | 'topics' | 'products' | 'comments' | 'followers'

const panelKind = computed<PanelKind>(() => {
  switch (activeTab.value) {
    case 'posts': return 'topics'
    case 'comments': return 'comments'
    case 'followers': return 'followers'
    case 'following': return 'followers'
    case 'favorites': return favoriteKind.value === 'articles' ? 'content' : favoriteKind.value
    default: return 'content'
  }
})

const showTabSkeleton = computed(() => activeSlot.value.pending.value && !activeSlot.value.loaded.value)
const showTabEmpty = computed(() => activeSlot.value.loaded.value && activeSlot.value.items.value.length === 0)
const activeTabErrorMessage = computed(() =>
  activeSlot.value.error.value
    ? resolveErrorMessage(activeSlot.value.error.value, t, 'common.loadFailed')
    : ''
)

const hasMoreActive = computed(() => {
  switch (activeTab.value) {
    case 'works': return content.hasMoreWorks()
    case 'posts': return content.hasMorePosts()
    case 'favorites': return hasMoreFavoriteKind()
    case 'comments': return content.hasMoreComments()
    case 'followers': return content.hasMoreFollowers()
    case 'following': return content.hasMoreFollowing()
    default: return false
  }
})

function hasMoreFavoriteKind(): boolean {
  switch (favoriteKind.value) {
    case 'topics': return content.hasMoreFavoriteTopics()
    case 'products': return content.hasMoreFavoriteProducts()
    default: return content.hasMoreFavorites()
  }
}

/** 按按钮上显示的状态说要哪一种；先改过去，失败改回（提示由全局 http 钩子负责） */
async function onFollowToggle() {
  if (!profile.value || followBusy.value || isBlocked.value) return
  if (!isAuthenticated.value) {
    void openAuthDialog('login')
    return
  }
  const before = profile.value.followed ?? false
  setFollowed(!before)
  try {
    const result = await setFollowing(profile.value.id, !before)
    setFollowed(result.followed)
    feedback.success(result.followed ? t('feedback.actions.followed') : t('feedback.actions.unfollowed'))
  } catch (err) {
    setFollowed(before)
    const errorCode = err instanceof ApiError
      ? err.code
      : (err && typeof err === 'object' && 'code' in err ? (err as { code?: unknown }).code : undefined)
    if (errorCode === ApiProblemCode.FOLLOW_BLOCKED) {
      if (err instanceof ApiError) err.silent = true
      feedback.error(resolveErrorMessage(err, t, 'userHome.block.followBlocked'))
    }
  }
}

function onBlockToggleClick() {
  if (!canBlock.value || blockBusy.value) return
  if (isBlocked.value) {
    void onUnblock()
  } else {
    blockConfirmOpen.value = true
  }
}

async function confirmBlock() {
  const targetId = profile.value?.id
  if (!targetId || !canBlock.value || blockBusy.value) return
  blockBusy.value = true
  try {
    await blockUser(String(targetId), { apiBase })
    isBlocked.value = true
    blockConfirmOpen.value = false
    setFollowed(false)
    feedback.success(t('userHome.block.blockedSuccess'))
  } catch (err) {
    feedback.error(resolveErrorMessage(err, t, 'userHome.block.blockFailed'))
  } finally {
    blockBusy.value = false
  }
}

async function onUnblock() {
  const targetId = profile.value?.id
  if (!targetId || !canBlock.value || blockBusy.value) return
  blockBusy.value = true
  try {
    await unblockUser(String(targetId), { apiBase })
    isBlocked.value = false
    feedback.success(t('userHome.block.unblockedSuccess'))
  } catch (err) {
    feedback.error(resolveErrorMessage(err, t, 'userHome.block.unblockFailed'))
  } finally {
    blockBusy.value = false
  }
}

function goAccount() {
  void router.push('/account')
}

/**
 * 私信入口：跳到 /messages?with=<id>&name=<昵称>，由 messages 页面在 setup 阶段读取 query 打开会话。
 * name 参数让 seedConversation 用真名占位，避免会话列表先显示"用户 N"再被后端覆盖的闪烁。
 * 未登录时拉起登录弹窗，避免到了 /messages 再被路由守卫弹回。
 */
function onMessage() {
  if (!profile.value) return
  if (!isAuthenticated.value) {
    void openAuthDialog('login')
    return
  }
  void router.push({
    path: '/messages',
    query: { with: String(profile.value.id), name: profile.value.nickname }
  })
}
</script>

<template>
  <div data-testid="user-home" class="mx-auto w-full max-w-[88rem]">
    <div v-if="pending && !profile" data-testid="user-home-skeleton" aria-hidden="true" class="space-y-4">
      <div class="overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)]">
        <div class="ef-shimmer h-44 w-full sm:h-56" />
        <div class="flex flex-col items-center gap-4 px-6 pb-6 sm:flex-row sm:items-end">
          <div class="ef-shimmer -mt-12 size-24 shrink-0 rounded-full ring-4 ring-[var(--md-sys-color-surface-container-low)] sm:-mt-16 sm:size-32" />
          <div class="flex-1 space-y-2.5 pb-1">
            <div class="ef-shimmer h-6 w-40 rounded-full" />
            <div class="ef-shimmer h-3.5 w-60 rounded-full" />
            <div class="ef-shimmer h-3.5 w-72 rounded-full" />
          </div>
        </div>
      </div>
      <div class="ef-account-panel p-5">
        <div class="content-card-columns">
          <MixedContentCardSkeleton v-for="i in 8" :key="i" :index="i" />
        </div>
      </div>
    </div>

    <LoadErrorState v-else-if="error && !profile" data-testid="user-profile-error" :message="t('userHome.loadFailed')" :pending="pending" @retry="refresh()" />

    <template v-else-if="profile">
      <ProfileHero
        :profile="profile"
        :empty-bio-key="restricted ? `userHome.restricted.${standing.toLowerCase()}` : undefined"
      >
        <template v-if="!restricted" #aside-actions>
          <div class="flex flex-wrap items-center gap-2">
            <NuxtLink
              v-if="storefront && storefrontPath"
              :to="storefrontPath"
              data-testid="user-home-storefront"
              :title="storefrontTitle"
              :aria-label="storefrontTitle"
              class="inline-flex h-9 max-w-full items-center gap-1.5 rounded-full border border-[var(--md-sys-color-primary)]/30 bg-[var(--md-sys-color-primary-container)] px-4 text-sm font-semibold text-[var(--md-sys-color-on-primary-container)] no-underline transition hover:opacity-92"
            >
              <UIcon name="i-lucide-store" class="size-3.5 shrink-0" />
              <span class="shrink-0">{{ t('userHome.actions.visitShop') }}</span>
              <span v-if="storefront.shopName" data-testid="user-home-storefront-name" class="max-w-36 truncate font-medium opacity-85">
                · {{ storefront.shopName }}
              </span>
              <span
                v-if="storefront.activeProductCount > 0"
                data-testid="user-home-storefront-count"
                class="shrink-0 rounded-full bg-[var(--md-sys-color-surface-container-lowest)]/75 px-1.5 py-0.5 text-[11px] font-semibold leading-none tabular-nums"
              >
                {{ storefront.activeProductCount }}
              </span>
            </NuxtLink>
            <button
              v-if="isSelf"
              type="button"
              class="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-4 text-sm font-semibold text-[var(--md-sys-color-on-surface)] transition hover:bg-[var(--md-sys-color-surface-container)]"
              @click="goAccount"
            >
              <UIcon name="i-lucide-settings" class="size-3.5" />
              {{ t('userHome.actions.editAccount') }}
            </button>
            <template v-else>
              <button
                v-if="!isBlocked"
                type="button"
                data-testid="user-home-follow"
                :disabled="followBusy"
                :aria-pressed="profile.followed ? 'true' : 'false'"
                class="inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition disabled:cursor-not-allowed"
                :class="profile.followed
                  ? 'border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container)]'
                  : 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] hover:opacity-92'"
                @click="onFollowToggle"
              >
                <UIcon :name="profile.followed ? 'i-lucide-user-check' : 'i-lucide-user-plus'" class="size-3.5" />
                {{ profile.followed ? t('userHome.actions.following') : t('userHome.actions.follow') }}
              </button>
              <button
                v-if="siteSettings.isModuleEnabled('messages')"
                type="button"
                class="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-4 text-sm font-semibold text-[var(--md-sys-color-on-surface)] transition hover:bg-[var(--md-sys-color-surface-container)]"
                @click="onMessage"
              >
                <UIcon name="i-lucide-mail" class="size-3.5" />
                {{ t('userHome.actions.message') }}
              </button>
              <button
                v-if="canBlock"
                type="button"
                data-testid="user-home-block"
                :disabled="blockBusy"
                :aria-pressed="isBlocked ? 'true' : 'false'"
                class="inline-flex h-9 items-center gap-1.5 rounded-full border px-4 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60"
                :class="isBlocked
                  ? 'border-[var(--md-sys-color-error)]/40 bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)] hover:opacity-90'
                  : 'border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container)] hover:text-[var(--md-sys-color-on-surface)]'"
                @click="onBlockToggleClick"
              >
                <UIcon :name="isBlocked ? 'i-lucide-user-check' : 'i-lucide-ban'" class="size-3.5" />
                {{ isBlocked ? t('userHome.actions.unblock') : t('userHome.actions.block') }}
              </button>
              <button
                type="button"
                data-testid="user-home-report"
                class="inline-flex size-9 items-center justify-center rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-on-surface-variant)] transition hover:bg-[var(--md-sys-color-surface-container)] hover:text-[var(--md-sys-color-on-surface)]"
                :title="t('report.action')"
                :aria-label="t('report.action')"
                @click="report.open({ targetType: 'USER', targetId: String(userId ?? ''), label: profile.nickname })"
              >
                <UIcon name="i-lucide-flag" class="size-3.5" />
              </button>
            </template>
          </div>
        </template>
      </ProfileHero>

      <section v-if="!restricted" data-testid="user-home-content" class="mt-4 overflow-hidden rounded-[var(--md-sys-shape-extra-large)]">
        <nav
          ref="profileTablistRef"
          v-bind="profileTablistAttrs"
          :aria-label="t('userHome.tabs.label')"
          class="flex gap-2 overflow-x-auto px-4 pt-4 pb-1 sm:px-6 sm:pt-5"
          @keydown="onProfileTabKeydown"
        >
          <button
            v-for="tab in tabs"
            :key="tab.key"
            type="button"
            v-bind="profileTabAttrs(tab.key)"
            :class="[
              'inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors',
              activeTab === tab.key
                ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]'
                : 'bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-[var(--md-sys-color-on-surface)] dark:bg-[var(--md-sys-color-surface-container)] dark:hover:bg-[var(--md-sys-color-surface-container-highest)]'
            ]"
            :data-testid="`user-home-tab-${tab.key}`"
            @click="selectTab(tab.key)"
          >
            <UIcon :name="tab.icon" class="size-4" />
            {{ t(tab.labelKey) }}
            <span
              v-if="tabCount(tab.key) !== null"
              :class="[
                'inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full px-1.5 text-[0.6875rem] font-bold tabular-nums',
                activeTab === tab.key
                  ? 'bg-[var(--md-sys-color-on-primary)]/20 text-[var(--md-sys-color-on-primary)]'
                  : 'bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface-variant)] dark:bg-[var(--md-sys-color-surface-container-high)]'
              ]"
            >
              {{ tabCount(tab.key) }}
            </span>
          </button>
        </nav>

        <!--
          收藏分组只在自己主页上出现：收藏的帖子与商品都是私有数据，
          接口也只认登录态，别人来看这里就只有公开的作品收藏，不必多一排空壳按钮。
        -->
        <div v-bind="profilePanelAttrs()">
          <div
            v-if="activeTab === 'works'"
            data-testid="works-controls"
            class="space-y-2.5 px-4 pt-3 pb-0 sm:px-6"
          >
            <div
              role="group"
              data-testid="works-type-filters"
              :aria-label="t('userHome.worksFilter.typeLabel')"
              class="flex flex-wrap items-center gap-1.5"
            >
              <button
                v-for="type in WORKS_TYPE_OPTIONS"
                :key="type"
                type="button"
                :data-testid="`works-type-chip-${type.toLowerCase()}`"
                :aria-pressed="content.worksType.value === type ? 'true' : 'false'"
                :class="[
                  'inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors',
                  content.worksType.value === type
                    ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'
                    : 'bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-[var(--md-sys-color-on-surface)] dark:bg-[var(--md-sys-color-surface-container)]'
                ]"
                @click="onSelectWorksType(type)"
              >
                {{ t(`userHome.worksFilter.types.${type}`) }}
                <span
                  v-if="worksTypeCount(type) !== null"
                  :data-testid="`works-type-count-${type.toLowerCase()}`"
                  :class="[
                    'inline-flex h-4 min-w-[1.125rem] items-center justify-center rounded-full px-1 text-[0.6875rem] font-bold tabular-nums',
                    content.worksType.value === type
                      ? 'bg-[var(--md-sys-color-on-secondary-container)]/15 text-[var(--md-sys-color-on-secondary-container)]'
                      : 'bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface-variant)] dark:bg-[var(--md-sys-color-surface-container-high)]'
                  ]"
                >
                  {{ worksTypeCount(type) }}
                </span>
              </button>
            </div>

            <div class="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <div
                role="group"
                data-testid="works-sort-filters"
                :aria-label="t('userHome.worksFilter.sortLabel')"
                class="flex flex-wrap items-center gap-1.5"
              >
                <button
                  v-for="sort in WORKS_SORT_OPTIONS"
                  :key="sort"
                  type="button"
                  :data-testid="`works-sort-chip-${sort.toLowerCase()}`"
                  :aria-pressed="content.worksSort.value === sort ? 'true' : 'false'"
                  :class="[
                    'inline-flex h-7 shrink-0 items-center rounded-full px-3 text-xs font-semibold transition-colors',
                    content.worksSort.value === sort
                      ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'
                      : 'bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-[var(--md-sys-color-on-surface)] dark:bg-[var(--md-sys-color-surface-container)]'
                  ]"
                  @click="onSelectWorksSort(sort)"
                >
                  {{ t(`userHome.worksFilter.sorts.${sort}`) }}
                </button>
              </div>

              <SearchField
                :model-value="worksKeywordInput"
                test-id="works-search-input"
                :maxlength="AUTHOR_WORKS_MAX_KEYWORD_LENGTH"
                :placeholder="t('userHome.worksFilter.searchPlaceholder')"
                :aria-label="t('userHome.worksFilter.searchLabel')"
                @update:model-value="onWorksKeywordInput"
                @search="onWorksKeywordSubmit"
              />
            </div>
          </div>

          <div
            v-if="activeTab === 'favorites' && isSelf && visibleFavoriteKinds.length > 1"
            data-testid="user-home-favorite-kinds"
            class="flex gap-2 px-4 pt-2.5 pb-0 sm:px-6"
          >
            <button
              v-for="kind in visibleFavoriteKinds"
              :key="kind"
              type="button"
              :data-testid="`user-home-favorite-kind-${kind}`"
              :aria-pressed="favoriteKind === kind ? 'true' : 'false'"
              :class="[
                'inline-flex h-8 items-center rounded-full px-3.5 text-xs font-semibold transition-colors',
                favoriteKind === kind
                  ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'
                  : 'bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-[var(--md-sys-color-on-surface)] dark:bg-[var(--md-sys-color-surface-container)]'
              ]"
              @click="selectFavoriteKind(kind)"
            >
              {{ t(`userHome.favoriteKinds.${kind}`) }}
            </button>
          </div>

          <CollectionFolderBar
            v-if="activeTab === 'favorites' && favoriteKind === 'articles'"
            :folders="userFolders.folders.value"
            :selected-folder-id="selectedFolderId"
            :is-self="isSelf"
            :pending="userFolders.pending.value"
            :busy-folder-id="userFolders.busyFolderId.value"
            :selected-type="collectionType"
            :keyword="collectionKeyword"
            @select="selectFolder"
            @create="openCreateFolder"
            @edit="openEditFolder"
            @toggle-visibility="handleToggleFolderVisibility"
            @delete="requestDeleteFolder"
            @update:type="selectCollectionType"
            @update:keyword="updateCollectionKeyword"
          />

          <!-- @container：作品/收藏的骨架按面板宽度分列，与 MasonryGrid 的分档同一把尺子 -->
          <div :key="`${activeTab}:${favoriteKind}:${selectedFolderId ?? 'all'}`" class="user-tab-panel @container p-4 sm:px-6 sm:pb-6 sm:pt-4">
            <EmptyState v-if="socialListPrivate" plain :message="t(`userHome.privateList.${activeTab}`)" />
            <template v-else-if="showTabSkeleton">
              <div v-if="panelKind === 'comments'" class="grid gap-3.5 lg:grid-cols-2">
                <CommentItemSkeleton v-for="i in 4" :key="i" />
              </div>
              <CardList v-else-if="panelKind === 'followers'" :items="[1, 2, 3, 4, 5, 6]" variant="grid" grid-gap-class="gap-5" aria-hidden="true">
                <template #default>
                  <UserCardSkeleton />
                </template>
              </CardList>
              <div v-else-if="panelKind === 'products'" class="product-grid">
                <ProductCardSkeleton v-for="i in 8" :key="i" />
              </div>
              <div v-else-if="panelKind === 'topics'" class="grid gap-3.5 lg:grid-cols-2">
                <UserTopicCardSkeleton v-for="i in 4" :key="i" />
              </div>
              <!-- 异构骨架轮换视频/文学/图集三种形态，提前告诉用户"这是混排的"，落地时跳变更小 -->
              <div v-else class="content-card-columns">
                <MixedContentCardSkeleton v-for="i in 8" :key="i" :index="i" />
              </div>
            </template>

            <EmptyState
              v-else-if="showTabEmpty && activeTab === 'works' && hasActiveWorksFilters"
              plain
              icon="i-lucide-search-x"
              data-testid="works-empty-filtered"
              :message="content.worksKeyword.value ? t('userHome.worksFilter.emptySearch') : t('userHome.worksFilter.emptyFiltered')"
            >
              <template #actions>
                <button
                  type="button"
                  data-testid="works-reset-filter"
                  class="inline-flex h-8 items-center rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-4 text-xs font-semibold text-[var(--md-sys-color-on-surface)] transition hover:bg-[var(--md-sys-color-surface-container)]"
                  @click="onResetWorksFilters"
                >
                  {{ t('userHome.worksFilter.reset') }}
                </button>
              </template>
            </EmptyState>

            <EmptyState
              v-else-if="showTabEmpty && activeTab === 'favorites' && favoriteKind === 'articles' && hasActiveCollectionFilters"
              plain
              icon="i-lucide-search-x"
              data-testid="collection-empty-filtered"
              :message="t('collections.filters.emptyFiltered')"
            >
              <template #actions>
                <button
                  type="button"
                  data-testid="collection-reset-filters"
                  class="inline-flex h-8 items-center rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-4 text-xs font-semibold text-[var(--md-sys-color-on-surface)] transition hover:bg-[var(--md-sys-color-surface-container)]"
                  @click="resetCollectionFilters"
                >
                  {{ t('collections.filters.resetFilters') }}
                </button>
              </template>
            </EmptyState>

            <EmptyState
              v-else-if="showTabEmpty"
              plain
              :message="activeTab === 'favorites' && favoriteKind === 'articles' && selectedFolderId
                ? t('collections.manage.emptyFolder')
                : t(activeTab === 'favorites' && !isSelf ? 'userHome.empty.publicFavorites' : `userHome.empty.${activeTab}`)"
            />

            <LoadErrorState
              v-else-if="activeSlot.error.value && activeSlot.items.value.length === 0"
              data-testid="user-tab-error"
              retry-test-id="user-tab-retry"
              :message="activeTabErrorMessage"
              :pending="activeSlot.pending.value"
              @retry="retryActiveTab"
            />

            <template v-else>
              <!--
              作品/收藏是异构列表（视频、文学、游戏、图集、音乐混在一起），各分区卡片高度天生不同，
              必须走瀑布流。等高的 CSS grid 会把同一行拉成一样高——横版文学卡被撑出大片空白，
              视频/游戏卡的 h-full 也跟着被拉长。gap 与首页信息流一致。
            -->
              <MasonryGrid
                v-if="panelKind === 'content'"
                :items="(activeSlot.items.value as UserContentItem[])"
                :gap="contentCardGap"
                :column-breakpoints="CONTENT_CARD_COLUMNS"
                data-testid="user-home-content-masonry"
              >
                <template #default="{ item }">
                  <CollectionArticleCard
                    v-if="activeTab === 'favorites' && favoriteKind === 'articles' && isSelf"
                    :item="item"
                    :can-manage="isSelf"
                    :in-specific-folder="Boolean(selectedFolderId)"
                    :busy="isCardBusy(item.id)"
                    @remove="handleRemoveFavoriteArticle"
                    @move="openMoveArticleDialog"
                  />
                  <MixedContentCard v-else :item="item" />
                </template>
              </MasonryGrid>

              <!-- 个人主页动态与帖子收藏共用双列 MD3 动态卡：动态页去重本人头像，收藏页展示原作者 -->
              <div v-else-if="panelKind === 'topics'" data-testid="user-home-topics-grid" class="grid gap-3.5 lg:grid-cols-2">
                <UserTopicCard
                  v-for="r in (activeSlot.items.value as ForumTopicSummary[])"
                  :key="r.id"
                  :topic="r"
                  :show-author="activeTab === 'favorites'"
                />
              </div>

              <!-- 收藏的商品：复用店面的商品卡，下架商品后端已经滤掉 -->
              <div v-else-if="panelKind === 'products'" class="product-grid">
                <ProductCard
                  v-for="r in (activeSlot.items.value as StorefrontProduct[])"
                  :key="r.id"
                  :data="r"
                />
              </div>

              <div v-else-if="panelKind === 'comments'" data-testid="user-home-comments-grid" class="grid gap-3.5 lg:grid-cols-2">
                <UserCommentCard
                  v-for="c in (activeSlot.items.value as UserCommentVO[])"
                  :key="c.id"
                  :comment="c"
                  :author-name="profile.nickname || profile.username"
                  :author-avatar="profile.avatar"
                />
              </div>

              <CardList v-else-if="panelKind === 'followers'" :items="(activeSlot.items.value as UserProfileVO[])" variant="grid" grid-gap-class="gap-5" data-testid="user-home-people">
                <template #default="{ item }">
                  <UserCard :data="item" />
                </template>
              </CardList>

              <LoadErrorState
                v-if="activeSlot.error.value"
                data-testid="user-tab-load-more-error"
                retry-test-id="user-tab-load-more-retry"
                compact
                class="mt-5"
                :message="activeTabErrorMessage"
                :pending="activeSlot.pending.value"
                @retry="loadMoreActive"
              />
              <div v-else-if="hasMoreActive" class="mt-5 flex justify-center">
                <button
                  type="button"
                  data-testid="user-home-load-more"
                  class="inline-flex h-9 items-center justify-center rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-5 text-sm font-semibold text-[var(--md-sys-color-on-surface)] transition hover:bg-[var(--md-sys-color-surface-container)] disabled:cursor-not-allowed disabled:opacity-60"
                  :disabled="activeSlot.pending.value"
                  @click="loadMoreActive"
                >
                  {{ activeSlot.pending.value ? t('common.loading') : t('userHome.loadMore') }}
                </button>
              </div>
            </template>
          </div>
        </div>
      </section>
    </template>

    <CollectionMoveDialog
      v-if="moveDialogMounted"
      :open="Boolean(movingArticle)"
      :article-title="movingArticle?.title"
      :folders="userFolders.folders.value"
      :current-folder-id="selectedFolderId"
      :submitting="moveSubmitting"
      @select="handleMoveArticleToFolder"
      @create-folder="handleMoveDialogCreateFolder"
      @close="closeMoveArticleDialog"
    />

    <CollectionFolderFormDialog
      v-if="folderFormDialogMounted"
      :open="folderFormOpen"
      :mode="folderFormMode"
      :folder="editingFolder"
      :submitting="userFolders.submitting.value"
      :error-message="folderFormError"
      @submit="handleFolderFormSubmit"
      @close="closeFolderForm"
    />

    <ConfirmDialog
      v-if="deleteFolderDialogMounted"
      :open="Boolean(deletingFolder)"
      :title="t('collections.manage.deleteConfirmTitle')"
      :message="deletingFolder ? t('collections.manage.deleteConfirmMessage', { name: deletingFolder.name }) : ''"
      :confirm-label="t('collections.manage.deleteConfirmAction')"
      :submitting="userFolders.submitting.value"
      test-id="collection-folder-delete-confirm"
      confirm-test-id="collection-folder-delete-confirm-submit"
      @confirm="confirmDeleteFolder"
      @close="deletingFolder = null"
    />

    <ConfirmDialog
      v-if="blockConfirmDialogMounted"
      :open="blockConfirmOpen"
      :title="t('userHome.block.confirmTitle')"
      :message="profile ? t('userHome.block.confirmMessage', { name: profile.nickname }) : ''"
      :confirm-label="t('userHome.block.confirmAction')"
      :submitting="blockBusy"
      test-id="user-home-block-confirm"
      confirm-test-id="user-home-block-confirm-submit"
      @confirm="confirmBlock"
      @close="blockConfirmOpen = false"
    />

    <ReportDialog
      v-if="reportDialogMounted"
      :open="report.isOpen.value"
      :submitting="report.submitting.value"
      :target-label="report.label.value"
      @submit="report.submit"
      @close="report.close"
    />
  </div>
</template>

<style scoped>
.user-tab-panel{animation:user-tab-in .18s ease-out both}@keyframes user-tab-in{from{opacity:0;transform:translateY(.35rem)}to{opacity:1;transform:translateY(0)}}@media(prefers-reduced-motion:reduce){.user-tab-panel{animation:none}}
</style>
