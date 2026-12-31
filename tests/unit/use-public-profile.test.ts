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
    requestFetch.mockResolvedValue({ data: { id: 42, nickname: 'Demo', avatar: null, banner: null, bio: null, ipLocation: null, role: 'USER', createdAt: '', level: 1, experience: 0 } })
    const { usePublicProfile } = await import('../../app/composables/user/usePublicProfile')
    const state = usePublicProfile(ref('42'))
    await nextTick()
    await vi.waitFor(() => expect(state.profile.value?.id).toBe('42'))

    expect(requestFetch).toHaveBeenCalledWith('/api/v1/users/42', expect.objectContaining({ credentials: 'include' }))
    expect(Object.keys(nuxtAppPayload.data).some(key => key.startsWith('public-profile:42:'))).toBe(true)
    expect(nuxtAppPayload.data['public-profile']).toBeUndefined()
    expect(state.profile.value?.storefront).toBeNull()
  })

  it('preserves and normalizes optional storefront summary on public profiles', async () => {
    requestFetch.mockResolvedValue({
      data: {
        id: 42,
        nickname: 'Creator',
        avatar: null,
        banner: null,
        bio: null,
        ipLocation: null,
        role: 'USER',
        createdAt: '',
        level: 4,
        experience: 300,
        storefront: {
          merchantId: 901,
          shopName: '  星光周边工坊  ',
          activeProductCount: 12
        }
      }
    })
    const { usePublicProfile } = await import('../../app/composables/user/usePublicProfile')
    const state = usePublicProfile(ref('42'))
    await nextTick()
    await vi.waitFor(() => expect(state.profile.value?.id).toBe('42'))

    expect(state.profile.value?.storefront).toEqual({
      merchantId: '901',
      shopName: '星光周边工坊',
      activeProductCount: 12
    })
  })

  it('normalizes missing, null, or blank-id storefront payloads to null', async () => {
    const { mapUserProfile } = await import('../../app/features/user/api/profile')
    const base = {
      id: 42,
      nickname: 'Creator',
      avatar: null,
      banner: null,
      bio: null,
      ipLocation: null,
      role: 'USER',
      createdAt: '',
      level: 1,
      experience: 0
    }

    expect(mapUserProfile(base).storefront).toBeNull()
    expect(mapUserProfile({ ...base, storefront: null }).storefront).toBeNull()
    expect(mapUserProfile({ ...base, storefront: { merchantId: '   ', shopName: 'Empty', activeProductCount: 5 } }).storefront).toBeNull()
    expect(mapUserProfile({ ...base, storefront: { merchantId: 'm-12', shopName: null, activeProductCount: -3 } }).storefront).toEqual({
      merchantId: 'm-12',
      shopName: '',
      activeProductCount: 0
    })
  })
})
