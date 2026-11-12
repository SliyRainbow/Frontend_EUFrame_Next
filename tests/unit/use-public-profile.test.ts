import { nextTick, ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nuxtAppPayload, resetNuxtImportMocks } from '#imports'

const requestFetch = vi.fn()

beforeEach(() => {
  resetNuxtImportMocks()
  requestFetch.mockReset()
  ;(globalThis as { $fetch?: unknown }).$fetch = requestFetch
})

describe('usePublicProfile', () => {
  it('uses a user-specific async key and request-scoped fetcher', async () => {
    requestFetch.mockResolvedValue({
      code: 200,
      data: { id: 42, nickname: 'Demo', avatar: null, banner: null, bio: null, ipLocation: null, role: 'USER', createdAt: '', level: 1, experience: 0 }
    })
    const { usePublicProfile } = await import('../../app/composables/user/usePublicProfile')
    const state = usePublicProfile(ref('42'))
    await nextTick()
    await vi.waitFor(() => expect(state.profile.value?.id).toBe('42'))

    expect(requestFetch).toHaveBeenCalledWith('/api/users/42', expect.objectContaining({ credentials: 'include' }))
    expect(Object.keys(nuxtAppPayload.data).some(key => key.startsWith('public-profile:42:'))).toBe(true)
    expect(nuxtAppPayload.data['public-profile']).toBeUndefined()
  })
})
