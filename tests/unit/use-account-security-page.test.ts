import { defineComponent, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import { useAccountSecurityPage } from '../../app/composables/account/useAccountSecurityPage'
import {
  listActiveSessions,
  revokeActiveSession,
  revokeOtherActiveSessions
} from '../../app/features/user/api/authSessions'
import type { UserProfileVO } from '../../app/features/user/api/profile'

const profileRef = ref<UserProfileVO | null>(null)
vi.mock('../../app/composables/user/useCurrentUserProfile', () => ({
  useCurrentUserProfile: () => ({ profile: profileRef })
}))

const settingsRef = ref({
  registration: {
    passwordMinLength: 8,
    mailAvailable: true
  }
})
vi.mock('../../app/composables/system/useSiteSettings', () => ({
  useSiteSettings: () => ({ settings: settingsRef })
}))

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

function buildProfile(overrides: Partial<UserProfileVO> = {}): UserProfileVO {
  return {
    id: '42',
    username: 'security_user',
    nickname: 'Security User',
    email: 'user@example.com',
    phone: '',
    qqBound: false,
    avatar: null,
    banner: null,
    bio: null,
    ipLocation: null,
    role: 'USER',
    createdAt: '2026-01-01T00:00:00Z',
    level: 1,
    experience: 0,
    ...overrides
  }
}

function setupComposable() {
  let result!: ReturnType<typeof useAccountSecurityPage>
  const wrapper = mount(defineComponent({
    setup() {
      result = useAccountSecurityPage()
      return () => null
    }
  }))
  return { result, wrapper }
}

describe('useAccountSecurityPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    profileRef.value = buildProfile()
    feedback.success.mockClear()
    feedback.error.mockClear()
  })

  it('scores an email-verified account with a password as low risk with no unactionable missing prompt', () => {
    profileRef.value = buildProfile({ email: 'verified@example.com', phone: '', qqBound: false })
    const { result, wrapper } = setupComposable()

    expect(result.security.value).toEqual({
      score: 100,
      level: 'low',
      missing: []
    })
    expect(result.riskRingColor.value).toBe('var(--md-sys-color-primary)')
    expect(result.riskIcon.value).toBe('i-lucide-shield-check')
    expect(result.firstMissingKind.value).toBeNull()
    expect(result.firstMissingActionKey.value).toBeNull()
    expect(result.securityChecks.value).toEqual([
      { key: 'password', labelKey: 'account.security.settings.password.label', done: true },
      { key: 'email', labelKey: 'account.security.settings.email.label', done: true }
    ])

    wrapper.unmount()
  })

  it('prompts only for email when email is unbound and excludes disabled phone and QQ bindings', () => {
    profileRef.value = buildProfile({ email: '', phone: '', qqBound: false })
    const { result, wrapper } = setupComposable()

    expect(result.security.value).toEqual({
      score: 50,
      level: 'high',
      missing: ['email']
    })
    expect(result.riskRingColor.value).toBe('var(--md-sys-color-error)')
    expect(result.riskIcon.value).toBe('i-lucide-shield-alert')
    expect(result.firstMissingKind.value).toBe('email')
    expect(result.firstMissingActionKey.value).toBe('account.security.hero.bindEmail')
    expect(result.securityChecks.value).toEqual([
      { key: 'password', labelKey: 'account.security.settings.password.label', done: true },
      { key: 'email', labelKey: 'account.security.settings.email.label', done: false }
    ])

    wrapper.unmount()
  })
})

describe('authSessions API client', () => {
  it('targets the backend session listing and revocation endpoints with expected methods', async () => {
    const fetcher = vi.fn(async (url: string, options?: { method?: string }) => {
      if (!options?.method || options.method === 'GET') {
        return {
          data: [
            {
              id: 'sess-1',
              familyId: 'fam-1',
              clientChannel: 'WEB',
              issuedAt: '2026-12-28T10:00:00Z',
              expiresAt: '2027-01-27T10:00:00Z',
              current: true
            }
          ]
        }
      }
      return undefined
    })

    const sessions = await listActiveSessions({ fetcher: fetcher as never })
    expect(sessions).toHaveLength(1)
    expect(sessions[0]?.id).toBe('sess-1')
    expect(fetcher).toHaveBeenCalledWith('/api/v1/auth/sessions', expect.objectContaining({ credentials: 'include' }))

    await revokeActiveSession('sess/2', { fetcher: fetcher as never })
    expect(fetcher).toHaveBeenCalledWith(
      '/api/v1/auth/sessions/sess%2F2',
      expect.objectContaining({ method: 'DELETE' })
    )

    await revokeOtherActiveSessions({ fetcher: fetcher as never })
    expect(fetcher).toHaveBeenCalledWith(
      '/api/v1/auth/sessions/others',
      expect.objectContaining({ method: 'DELETE' })
    )
  })
})
