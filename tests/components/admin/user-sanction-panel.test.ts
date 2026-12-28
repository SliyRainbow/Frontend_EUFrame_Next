/**
 * 用户详情里的禁言面板：看得到当前是否在禁言、禁言要写原因（对方发言时会看到）、
 * 再禁一次是续期、解除后刷新记录；管理账号与自己不给表单，只说明原因。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import UserSanctionPanel from '../../../app/components/admin/users/UserSanctionPanel.vue'
import { useAuthSession } from '../../../app/composables/auth/useAuthSession'
import type { AdminSanctionRecord } from '../../../app/features/moderation/api/sanctionAdmin'

const api = vi.hoisted(() => ({ fetchUserSanctions: vi.fn(), muteUser: vi.fn(), unmuteUser: vi.fn() }))
vi.mock('../../../app/features/moderation/api/sanctionAdmin', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../app/features/moderation/api/sanctionAdmin')>()),
  ...api
}))

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const global = { stubs: { UIcon: { props: ['name'], template: '<span :name="name" />' } } }

function record(overrides: Partial<AdminSanctionRecord> = {}): AdminSanctionRecord {
  return {
    id: '1', userId: '9', type: 'MUTE', reason: '刷屏', issuedBy: '2', issuedByName: '巡查小马',
    startsAt: '2026-09-20T00:00:00Z', expiresAt: '2026-09-23T00:00:00Z', revokedAt: null, active: false,
    ...overrides
  }
}

async function typeReason(wrapper: ReturnType<typeof mount>, value: string) {
  const field = wrapper.get('[data-testid="admin-user-mute-reason"]')
  ;(field.element as HTMLInputElement).value = value
  await field.trigger('input')
}

describe('UserSanctionPanel', () => {
  it('discards a delayed mute after changing the administrator session', async () => {
    api.fetchUserSanctions.mockResolvedValue([])
    let finish!: (value: AdminSanctionRecord) => void
    api.muteUser.mockReturnValue(new Promise(resolve => { finish = resolve }))
    const wrapper = mount(UserSanctionPanel, { props: { userId: '9' }, global })
    await flushPromises()
    await typeReason(wrapper, 'audit')
    await wrapper.get('form').trigger('submit')
    useAuthSession().invalidateSession()
    finish(record({ active: true }))
    await flushPromises()
    expect(api.fetchUserSanctions).toHaveBeenCalledTimes(1)
    expect(feedback.success).not.toHaveBeenCalled()
    expect(wrapper.text()).not.toContain('audit')
    wrapper.unmount()
  })

  it('does not describe an unavailable sanction history as an unrestricted account', async () => {
    api.fetchUserSanctions.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([record({ active: true })])
    const wrapper = mount(UserSanctionPanel, { props: { userId: '9' }, global })
    await flushPromises()
    expect(wrapper.find('[data-testid="admin-user-mute-state"]').exists()).toBe(false)
    expect(wrapper.find('form').exists()).toBe(false)
    await wrapper.get('[data-testid="admin-sanctions-retry"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="admin-user-mute-state"]').text()).toContain('刷屏')
    wrapper.unmount()
  })
  beforeEach(() => {
    resetNuxtImportMocks()
    for (const mock of Object.values(api)) mock.mockReset()
    for (const spy of Object.values(feedback)) spy.mockClear()
  })

  it('mutes for the chosen duration with a reason and reloads the history', async () => {
    api.fetchUserSanctions.mockResolvedValue([record({ revokedAt: '2026-09-21T00:00:00Z' })])
    api.muteUser.mockResolvedValue(record({ active: true }))
    const wrapper = mount(UserSanctionPanel, { props: { userId: '9' }, global })
    await flushPromises()

    expect(wrapper.get('[data-testid="admin-user-mute-state"]').text()).toBe('当前未禁言')
    expect(wrapper.get('[data-sanction-id="1"]').text()).toContain('禁言 3 天')
    expect(wrapper.get('[data-sanction-id="1"]').text()).toContain('已解除')
    // 处置记录写明是谁处置的，而不是一串账号 id
    expect(wrapper.get('[data-sanction-id="1"]').text()).toContain('操作人 巡查小马')
    // 原因必填：对方发言时会看到它
    expect(wrapper.get('[data-testid="admin-user-mute"]').attributes('disabled')).toBeDefined()

    await wrapper.get('[data-mute-days="7"]').trigger('click')
    await typeReason(wrapper, '  连续发广告  ')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(api.muteUser).toHaveBeenCalledWith('9', { days: 7, reason: '连续发广告' }, expect.anything())
    expect(feedback.success).toHaveBeenCalledWith('已禁言')
    expect(api.fetchUserSanctions).toHaveBeenCalledTimes(2)
  })

  it('shows an active permanent mute, offers to lift it, and calls the next one a renewal', async () => {
    api.fetchUserSanctions.mockResolvedValue([record({ active: true, expiresAt: null, reason: '骚扰他人' })])
    api.unmuteUser.mockResolvedValue(undefined)
    const wrapper = mount(UserSanctionPanel, { props: { userId: '9' }, global })
    await flushPromises()

    const state = wrapper.get('[data-testid="admin-user-mute-state"]').text()
    expect(state).toContain('永久禁言中，需手动解除')
    expect(state).toContain('原因：骚扰他人')
    expect(wrapper.get('[data-testid="admin-user-mute"]').text()).toBe('重新禁言')

    await wrapper.get('[data-testid="admin-user-unmute"]').trigger('click')
    await flushPromises()

    expect(api.unmuteUser).toHaveBeenCalledWith('9', expect.anything())
    expect(feedback.success).toHaveBeenCalledWith('已解除禁言')
  })

  it('explains instead of offering a form for staff accounts', async () => {
    api.fetchUserSanctions.mockResolvedValue([])
    const wrapper = mount(UserSanctionPanel, { props: { userId: '2', blockedReason: 'protectedAccount' }, global })
    await flushPromises()

    expect(wrapper.get('[data-testid="admin-user-mute-blocked"]').text()).toBe('管理员与审核员账号不可在此禁言')
    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.text()).toContain('暂无处置记录')
  })

  it('formats sanction timestamps in Asia/Shanghai and preserves raw invalid values', async () => {
    const startsAt = '2026-05-01T16:30:00Z' // 2026-05-02 00:30 in Asia/Shanghai
    const expiresAt = '2026-05-04T16:30:00Z' // 2026-05-05 00:30 in Asia/Shanghai
    const expectedStart = new Intl.DateTimeFormat('zh-CN', {
      timeZone: 'Asia/Shanghai',
      dateStyle: 'short',
      timeStyle: 'short'
    }).format(new Date(startsAt))
    const expectedExpire = new Intl.DateTimeFormat('zh-CN', {
      timeZone: 'Asia/Shanghai',
      dateStyle: 'short',
      timeStyle: 'short'
    }).format(new Date(expiresAt))

    api.fetchUserSanctions.mockResolvedValue([
      record({ id: '1', active: true, startsAt, expiresAt }),
      record({ id: '2', active: false, startsAt: 'legacy-invalid-ts', expiresAt: null })
    ])
    const wrapper = mount(UserSanctionPanel, { props: { userId: '9' }, global })
    await flushPromises()

    expect(wrapper.get('[data-testid="admin-user-mute-state"]').text()).toContain(expectedExpire)
    expect(wrapper.get('[data-sanction-id="1"]').text()).toContain(expectedStart)
    expect(wrapper.get('[data-sanction-id="2"]').text()).toContain('legacy-invalid-ts')
    wrapper.unmount()
  })
})
