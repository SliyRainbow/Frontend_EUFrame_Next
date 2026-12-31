import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resetNuxtImportMocks } from '#imports'
import PrivacyPage from '../../app/pages/account/privacy.vue'
import type { BlockedUserItem } from '../../app/features/user/api/userBlocks'
import type {
  NotificationPreferences,
  UpdateNotificationPreferencesRequest
} from '../../app/features/message/api/notifications'

const blockApi = vi.hoisted(() => ({
  fetchBlockedUsers: vi.fn<() => Promise<BlockedUserItem[]>>(),
  unblockUser: vi.fn<(userId: string) => Promise<void>>()
}))

const notifPrefApi = vi.hoisted(() => ({
  fetchNotificationPreferences: vi.fn<() => Promise<NotificationPreferences>>(),
  updateNotificationPreferences: vi.fn<(patch: UpdateNotificationPreferencesRequest) => Promise<NotificationPreferences>>()
}))

vi.mock('../../app/features/user/api/userBlocks', () => ({
  fetchBlockedUsers: blockApi.fetchBlockedUsers,
  unblockUser: blockApi.unblockUser
}))

vi.mock('../../app/features/message/api/notifications', () => ({
  fetchNotificationPreferences: notifPrefApi.fetchNotificationPreferences,
  updateNotificationPreferences: notifPrefApi.updateNotificationPreferences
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
  blockApi.fetchBlockedUsers.mockReset().mockResolvedValue([])
  blockApi.unblockUser.mockReset().mockResolvedValue(undefined)
  notifPrefApi.fetchNotificationPreferences.mockReset().mockResolvedValue({
    muteReplies: false,
    muteMentions: false,
    muteLikes: false,
    muteSystem: false
  })
  notifPrefApi.updateNotificationPreferences.mockReset().mockImplementation(async patch => ({
    muteReplies: Boolean(patch.muteReplies),
    muteMentions: Boolean(patch.muteMentions),
    muteLikes: Boolean(patch.muteLikes),
    muteSystem: Boolean(patch.muteSystem)
  }))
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

describe('account privacy notification mute preferences', () => {
  it('loads notification mute preferences on mount and saves toggle updates', async () => {
    notifPrefApi.fetchNotificationPreferences.mockResolvedValueOnce({
      muteReplies: false,
      muteMentions: true,
      muteLikes: false,
      muteSystem: false
    })
    notifPrefApi.updateNotificationPreferences.mockResolvedValueOnce({
      muteReplies: false,
      muteMentions: true,
      muteLikes: true,
      muteSystem: false
    })

    const wrapper = mount(PrivacyPage, mountOptions)
    await flushPromises()

    expect(notifPrefApi.fetchNotificationPreferences).toHaveBeenCalledTimes(1)
    const section = wrapper.get('[data-testid="privacy-notification-preferences"]')
    const likesSwitch = section.get('[data-testid="privacy-notif-muteLikes"]')
    const mentionsSwitch = section.get('[data-testid="privacy-notif-muteMentions"]')
    expect(mentionsSwitch.attributes('selected')).toBe('true')
    expect(likesSwitch.attributes('selected')).toBe('false')

    ;(likesSwitch.element as HTMLElement & { selected?: boolean }).selected = true
    await likesSwitch.trigger('change')
    await flushPromises()

    expect(notifPrefApi.updateNotificationPreferences).toHaveBeenCalledWith(
      { muteLikes: true },
      expect.any(Object)
    )
    expect((likesSwitch.element as HTMLElement & { selected?: boolean }).selected).toBe(true)
    expect(section.get('[data-testid="privacy-notification-preferences-status"]').attributes('role')).toBe('status')

    wrapper.unmount()
  })

  it('reverts toggle state and shows an alert when saving notification preferences fails', async () => {
    notifPrefApi.updateNotificationPreferences.mockRejectedValueOnce(new Error('save failed'))

    const wrapper = mount(PrivacyPage, mountOptions)
    await flushPromises()

    const section = wrapper.get('[data-testid="privacy-notification-preferences"]')
    const systemSwitch = section.get('[data-testid="privacy-notif-muteSystem"]')
    expect(systemSwitch.attributes('selected')).toBe('false')

    ;(systemSwitch.element as HTMLElement & { selected?: boolean }).selected = true
    await systemSwitch.trigger('change')
    await flushPromises()

    expect((systemSwitch.element as HTMLElement & { selected?: boolean }).selected).toBe(false)
    expect(section.get('[data-testid="privacy-notification-preferences-save-error"]').attributes('role')).toBe('alert')

    wrapper.unmount()
  })

  it('renders retryable LoadErrorState when loading notification preferences fails and recovers on retry', async () => {
    notifPrefApi.fetchNotificationPreferences
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({
        muteReplies: true,
        muteMentions: false,
        muteLikes: false,
        muteSystem: false
      })

    const wrapper = mount(PrivacyPage, mountOptions)
    await flushPromises()

    const section = wrapper.get('[data-testid="privacy-notification-preferences"]')
    const retryBtn = section.get('[data-testid="privacy-notification-preferences-retry"]')
    await retryBtn.trigger('click')
    await flushPromises()

    expect(notifPrefApi.fetchNotificationPreferences).toHaveBeenCalledTimes(2)
    expect(section.get('[data-testid="privacy-notif-muteReplies"]').attributes('selected')).toBe('true')

    wrapper.unmount()
  })
})
