import { computed, ref, watch, type Ref } from 'vue'
import { useI18n, useRouter } from '#imports'
import { setFollowing } from '../../features/user/api/follow'
import type { ArticleAuthorView } from '../../features/content/api/article-detail'
import { fetchUserProfile } from '../../features/user/api/profile'
import { useAuthNavigation } from '../auth/useAuthNavigation'
import { useAuthSession } from '../auth/useAuthSession'
import { useFeedback } from '../ui/useFeedback'
import { useRequestScope } from '../ui/useRequestScope'

interface DetailWithAuthor {
  author: ArticleAuthorView
}

/** Shared author-card data and actions for every content detail page. */
export function useContentAuthorActions<T extends DetailWithAuthor>(
  detail: Ref<T>,
  apiBase: Readonly<Ref<string | undefined>>,
  i18nPrefix = 'video.detail'
) {
  const { t } = useI18n()
  const router = useRouter()
  const { isAuthenticated, currentUser, sessionKey } = useAuthSession()
  const { goToAuthPage } = useAuthNavigation()
  const feedback = useFeedback()
  const followBusy = ref(false)
  const identity = computed(() => JSON.stringify([detail.value.author.id, sessionKey.value]))
  const actions = useRequestScope(identity)
  const profiles = useRequestScope(identity)
  watch(identity, () => { followBusy.value = false }, { flush: 'sync' })

  async function handleFollowToggle() {
    if (!isAuthenticated.value) return goToAuthPage('login')
    const authorId = detail.value.author.id
    if (!authorId || followBusy.value) return
    followBusy.value = true
    const previous = detail.value.author.followed
    const request = actions.begin()
    profiles.invalidate()
    detail.value.author.followed = !previous
    try {
      const result = await setFollowing(authorId, !previous, { apiBase: apiBase.value })
      if (!request.current()) return
      detail.value.author.followed = result.followed
      if (result.followed !== previous) {
        detail.value.author.stats = detail.value.author.stats.map(stat => stat.key === 'followers'
          ? { ...stat, value: String(Math.max(0, (Number(stat.value) || 0) + (result.followed ? 1 : -1))) }
          : stat)
      }
      feedback.success(result.followed ? t('feedback.actions.followed') : t('feedback.actions.unfollowed'))
    } catch (error) {
      if (!request.current()) return
      detail.value.author.followed = previous
      if (typeof console !== 'undefined') console.warn('[ContentAuthor] follow action failed', error)
    } finally {
      if (request.current()) followBusy.value = false
      request.finish()
    }
  }

  function handleDirectMessage() {
    if (!isAuthenticated.value) return goToAuthPage('login')
    const author = detail.value.author
    if (!author.id) return
    void router.push({ path: '/messages', query: { with: author.id, name: author.nickname || '' } })
  }

  const isAuthorSelf = computed(() => {
    const authorId = detail.value.author.id
    return Boolean(currentUser.value && authorId && String(currentUser.value.id) === authorId)
  })

  watch(
    identity,
    async () => {
      const authorId = detail.value.author.id
      if (!authorId) return
      const request = profiles.begin(true)
      try {
        const profile = await fetchUserProfile(authorId, { apiBase: apiBase.value })
        if (!request.current()) return
        detail.value.author = {
          ...detail.value.author,
          nickname: profile.nickname || detail.value.author.nickname,
          avatarUrl: profile.avatar || detail.value.author.avatarUrl,
          coverUrl: profile.banner || '',
          bio: profile.bio || '',
          level: profile.level ?? 1,
          followed: Boolean(profile.followed),
          stats: [
            { key: 'contents', label: t(`${i18nPrefix}.author.stats.contents`), value: String(profile.contentCount ?? 0) },
            { key: 'following', label: t(`${i18nPrefix}.author.stats.following`), value: String(profile.followingCount ?? 0) },
            { key: 'followers', label: t(`${i18nPrefix}.author.stats.followers`), value: String(profile.followerCount ?? 0) }
          ]
        }
      } catch (error) {
        if (request.current() && typeof console !== 'undefined') console.warn('[ContentAuthor] profile load failed', error)
      } finally { request.finish() }
    },
    { immediate: true }
  )

  function handleComposeArticle() {
    // Reserved until the formal publishing workflow is enabled.
  }

  function handleViewUserCenter() {
    void router.push('/account/profile')
  }

  function handleViewAuthor() {
    const authorId = detail.value.author.id
    if (authorId) void router.push(`/user/${authorId}`)
  }

  function handleViewUser(userId: string | number) {
    if (userId) void router.push(`/user/${userId}`)
  }

  return {
    followBusy,
    isAuthorSelf,
    handleFollowToggle,
    handleDirectMessage,
    handleComposeArticle,
    handleViewUserCenter,
    handleViewAuthor,
    handleViewUser
  }
}
