import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resetNuxtImportMocks } from '#imports'
import PrivacyPage from '../../app/pages/account/privacy.vue'
import type { BlockedUserItem } from '../../app/features/user/api/userBlocks'

const blockApi = vi.hoisted(() => ({
  fetchBlockedUsers: vi.fn<() => Promise<BlockedUserItem[]>>(),
  unblockUser: vi.fn<(userId: string) => Promise<void>>()
}))

vi.mock('../../app/features/user/api/userBlocks', () => ({
  fetchBlockedUsers: blockApi.fetchBlockedUsers,
  unblockUser: blockApi.unblockUser
}))

const privacyState = {
  pending: ref(false),
  saving: ref<string | null>(null),
  saved: ref(false),
  error: ref<string | null>(null),
  profile: ref({
    profileVisibility: 'PUBLIC',
    directMessagePolicy: 'ALL'
  }),
  values: ref({
    collectionPublic: true,
    followingListPublic: true,
    followerListPublic: true,
    birthdayPublic: false
  }),
  disabled: vi.fn(() => false),
  load: vi.fn(async () => {}),
  save: vi.fn(async () => {})
}

vi.mock('../../app/composables/account/useAccountPrivacy', () => ({
  useAccountPrivacy: () => privacyState
}))

const mountOptions = {
  global: {
    stubs: {
      UIcon: { props: ['name'], template: '<span :name="name" />' },
      UMdSelect: { props: ['modelValue', 'options', 'label', 'disabled', 'testId'], template: '<div :data-testid="testId" />' }
    }
  }
}

beforeEach(() => {
  resetNuxtImportMocks()
  privacyState.pending.value = false
  privacyState.saving.value = null
  privacyState.saved.value = false
  privacyState.error.value = null
  blockApi.fetchBlockedUsers.mockReset()
  blockApi.unblockUser.mockReset().mockResolvedValue(undefined)
})

describe('account privacy blocked-users error state', () => {
  it('renders a compact retryable LoadErrorState when fetchBlockedUsers fails and recovers on retry', async () => {
    blockApi.fetchBlockedUsers.mockRejectedValueOnce(new Error('network down'))

    const wrapper = mount(PrivacyPage, mountOptions)
    await flushPromises()

    const section = wrapper.get('[data-testid="privacy-blocked-users"]')
    const errorState = section.get('[data-testid="load-error-state"]')
    expect(errorState.attributes('role')).toBe('alert')

    const retryButton = section.get('[data-testid="privacy-blocked-users-retry"]')
    expect(retryButton.attributes('disabled')).toBeUndefined()

    let resolveRetry!: (items: BlockedUserItem[]) => void
    blockApi.fetchBlockedUsers.mockImplementationOnce(() => new Promise((resolve) => {
      resolveRetry = resolve
    }))

    await retryButton.trigger('click')
    await flushPromises()

    // While retrying, LoadErrorState remains visible with pending state disabling duplicate clicks.
    expect(section.get('[data-testid="load-error-state"]').attributes('aria-busy')).toBe('true')
    expect(section.get('[data-testid="privacy-blocked-users-retry"]').attributes('disabled')).toBeDefined()
    expect(blockApi.fetchBlockedUsers).toHaveBeenCalledTimes(2)

    resolveRetry([
      {
        userId: '77',
        username: 'blocked_user',
        nickname: 'Blocked User',
        avatar: '',
        blockedAt: '2026-12-20T00:00:00Z'
      }
    ])
    await flushPromises()

    expect(wrapper.find('[data-testid="load-error-state"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="privacy-blocked-users"]').text()).toContain('Blocked User')

    wrapper.unmount()
  })
})
