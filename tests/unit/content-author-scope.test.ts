import { defineComponent, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import { useContentAuthorActions } from '../../app/composables/content/useContentAuthorActions'
import type { ArticleAuthorView } from '../../app/features/content/api/article-detail'

const api = vi.hoisted(() => ({ setFollowing: vi.fn(), fetchUserProfile: vi.fn(), success: vi.fn() }))
vi.mock('../../app/services/user/follow', () => ({ setFollowing: api.setFollowing }))
vi.mock('../../app/services/user/profile', () => ({ fetchUserProfile: api.fetchUserProfile }))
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
