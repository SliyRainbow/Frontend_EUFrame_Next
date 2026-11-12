import { defineComponent, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import { useContentAuthorActions } from '../../app/composables/content/useContentAuthorActions'
import type { ArticleAuthorView } from '../../app/features/content/api/article-detail'

const api = vi.hoisted(() => ({ setFollowing: vi.fn(), fetchUserProfile: vi.fn(), success: vi.fn() }))
vi.mock('../../app/features/user/api/follow', () => ({ setFollowing: api.setFollowing }))
vi.mock('../../app/features/user/api/profile', () => ({ fetchUserProfile: api.fetchUserProfile }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => ({ success: api.success }) }))
const session = { isAuthenticated: ref(true), currentUser: ref({ id: '1' }), sessionKey: ref('1:USER') }
vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => session }))

function author(id: string): ArticleAuthorView {
  return { id, nickname: id, followed: false, avatarUrl: '', coverUrl: '', bio: '', level: 1, stats: [] }
}

it('keeps a late follow and author profile from modifying the next detail page', async () => {
  resetNuxtImportMocks()
  let finish!: (result: { followed: boolean }) => void
  let profile!: (result: { nickname: string, followed: boolean }) => void
  api.setFollowing.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  api.fetchUserProfile.mockImplementationOnce(() => new Promise(resolve => { profile = resolve }))
    .mockResolvedValue({ nickname: 'current author', followed: false })
  const detail = ref({ author: author('7') })
  let actions!: ReturnType<typeof useContentAuthorActions>
  mount(defineComponent({ setup() {
    actions = useContentAuthorActions(detail, ref(''))
    return () => null
  } }))
  const pending = actions.handleFollowToggle()
  detail.value = { author: author('8') }
  await flushPromises()
  finish({ followed: true })
  profile({ nickname: 'previous author', followed: true })
  await pending
  await flushPromises()
  expect(detail.value.author).toMatchObject({ id: '8', nickname: 'current author', followed: false })
  expect(actions.followBusy.value).toBe(false)
  expect(api.success).not.toHaveBeenCalled()
})

it('updates the displayed follower count only after a successful follow change', async () => {
  resetNuxtImportMocks()
  api.fetchUserProfile.mockResolvedValue({ nickname: 'Author', followed: false, followerCount: 6, followingCount: 4 })
  const detail = ref({ author: author('7') })
  let actions!: ReturnType<typeof useContentAuthorActions>
  mount(defineComponent({ setup() { actions = useContentAuthorActions(detail, ref('')); return () => null } }))
  await flushPromises()
  const followers = () => detail.value.author.stats.find(stat => stat.key === 'followers')?.value
  expect(followers()).toBe('6')
  api.setFollowing.mockResolvedValueOnce({ followed: true })
  await actions.handleFollowToggle()
  expect(followers()).toBe('7')
  api.setFollowing.mockRejectedValueOnce(new Error('offline'))
  await actions.handleFollowToggle()
  expect(detail.value.author.followed).toBe(true)
  expect(followers()).toBe('7')
  api.setFollowing.mockResolvedValueOnce({ followed: false })
  await actions.handleFollowToggle()
  expect(followers()).toBe('6')
})
