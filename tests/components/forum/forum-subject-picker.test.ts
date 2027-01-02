import { flushPromises, mount } from '@vue/test-utils'
import { nextTick, ref } from 'vue'
import { resetNuxtImportMocks } from '#imports'
import ForumSubjectPicker from '../../../app/components/forum/ForumSubjectPicker.vue'

const mockAuthSession = {
  sessionKey: ref('user:1')
}

vi.mock('../../../app/composables/auth/useAuthSession', () => ({
  useAuthSession: () => mockAuthSession
}))

const globalConfig = {
  stubs: {
    'UIcon': { props: ['name'], template: '<span :name="name" />' },
    'md-ripple': true
  }
}

describe('ForumSubjectPicker', () => {
  let teleportsCreated = false

  beforeEach(() => {
    vi.useFakeTimers()
    resetNuxtImportMocks()
    mockAuthSession.sessionKey.value = 'user:1'
    if (!document.getElementById('teleports')) {
      const el = document.createElement('div')
      el.id = 'teleports'
      document.body.appendChild(el)
      teleportsCreated = true
    } else {
      teleportsCreated = false
    }
  })

  afterEach(() => {
    vi.useRealTimers()
    if (teleportsCreated) {
      document.getElementById('teleports')?.remove()
    }
  })

  it('defers dialog mount and subject search until first open, then initializes query, fetches, and focuses the input', async () => {
    const fetchMock = vi.fn(async () => ({
      data: [
        { id: '11', name: '月下闲话', postCount: 3, pinned: false },
        { id: '12', name: '山谷绘画', postCount: 1, pinned: true }
      ]
    }))
    ;(globalThis as Record<string, unknown>).$fetch = fetchMock

    const wrapper = mount(ForumSubjectPicker, {
      props: { modelValue: '月下闲话' },
      global: globalConfig,
      attachTo: document.body
    })

    await flushPromises()
    vi.advanceTimersByTime(500)
    await flushPromises()

    expect(document.body.querySelector('[data-testid="forum-subject-dialog"]')).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()

    await wrapper.get('[data-testid="forum-subject-picker"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()
    await nextTick()

    const dialog = document.body.querySelector('[data-testid="forum-subject-dialog"]')
    expect(dialog).not.toBeNull()

    const input = document.body.querySelector<HTMLInputElement>('[data-testid="forum-subject-query"]')
    expect(input).not.toBeNull()
    expect(input!.value).toBe('月下闲话')
    expect(document.activeElement).toBe(input)

    vi.advanceTimersByTime(300)
    await flushPromises()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/forum/subjects',
      expect.objectContaining({ query: { query: '月下闲话', size: 8 } })
    )

    const option = document.body.querySelector<HTMLButtonElement>('[data-testid="forum-subject-option-12"]')
    expect(option).not.toBeNull()
    option!.click()
    await flushPromises()

    expect(wrapper.emitted('update:modelValue')).toEqual([['山谷绘画']])
    expect(document.body.querySelector('[data-testid="forum-subject-dialog"]')).toBeNull()

    wrapper.unmount()
  })

  it('supports custom #trigger slot, resets on session change, and re-focuses on reopen', async () => {
    const fetchMock = vi.fn(async () => ({ data: [] }))
    ;(globalThis as Record<string, unknown>).$fetch = fetchMock

    const wrapper = mount(ForumSubjectPicker, {
      props: { modelValue: '' },
      slots: {
        trigger: '<template #trigger="{ open }"><button type="button" data-testid="custom-trigger" @click="open">Pick</button></template>'
      },
      global: globalConfig,
      attachTo: document.body
    })

    expect(document.body.querySelector('[data-testid="forum-subject-dialog"]')).toBeNull()

    await wrapper.get('[data-testid="custom-trigger"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()
    await nextTick()

    const firstInput = document.body.querySelector<HTMLInputElement>('[data-testid="forum-subject-query"]')
    expect(firstInput).not.toBeNull()
    expect(document.activeElement).toBe(firstInput)

    mockAuthSession.sessionKey.value = 'user:2'
    await flushPromises()
    expect(document.body.querySelector('[data-testid="forum-subject-dialog"]')).toBeNull()

    await wrapper.setProps({ modelValue: '二次打开' })
    await wrapper.get('[data-testid="custom-trigger"]').trigger('click')
    await flushPromises()
    await nextTick()

    const reopenedInput = document.body.querySelector<HTMLInputElement>('[data-testid="forum-subject-query"]')
    expect(reopenedInput).not.toBeNull()
    expect(reopenedInput!.value).toBe('二次打开')
    expect(document.activeElement).toBe(reopenedInput)

    wrapper.unmount()
  })
})
