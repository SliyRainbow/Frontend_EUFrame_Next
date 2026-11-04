/**
 * 首页的兴趣引导：服务端说该问才出现；先选好再一起提交，最多 30 个；
 * 「完成」存下选择并通知首页重取推荐，「跳过」交给状态层。
 */
import { mount } from '@vue/test-utils'
import { computed, nextTick, ref } from 'vue'
import InterestOnboarding from '../../../app/components/recommendation/InterestOnboarding.vue'
import type { InterestOverview } from '../../../app/features/recommendation/model/recommendation'

const state = vi.hoisted(() => ({
  overview: null as unknown as { value: InterestOverview | null },
  saving: null as unknown as { value: boolean },
  load: vi.fn(async () => undefined),
  save: vi.fn(async () => true),
  skipOnboarding: vi.fn(async () => undefined)
}))

vi.mock('../../../app/composables/recommendation/useInterests', () => ({
  useInterests: () => ({
    overview: computed(() => state.overview.value),
    saving: computed(() => state.saving.value),
    load: state.load,
    save: state.save,
    skipOnboarding: state.skipOnboarding
  })
}))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<i :data-icon="name" />' },
    InterestPicker: {
      props: ['options', 'disabled'],
      emits: ['toggle'],
      template: '<div data-testid="picker"><button v-for="option in options" :key="option.id" :data-option="option.id" :data-selected="String(option.selected)" @click="$emit(\'toggle\', option.id)">{{ option.name }}</button></div>'
    }
  }
}

function overview(pending: boolean, optionCount = 3): InterestOverview {
  return {
    options: Array.from({ length: optionCount }, (_, index) => ({ id: String(index + 1), name: `兴趣 ${index + 1}`, selected: index === 0 })),
    declared: [{ id: '1', name: '兴趣 1' }],
    onboardingPending: pending
  }
}

describe('InterestOnboarding', () => {
  beforeEach(() => {
    state.overview = ref(null)
    state.saving = ref(false)
    state.load.mockClear()
    state.save.mockClear().mockResolvedValue(true)
    state.skipOnboarding.mockClear()
  })

  it('loads on mount and shows up only when the server asks for it', async () => {
    const wrapper = mount(InterestOnboarding, { global })
    expect(state.load).toHaveBeenCalledOnce()
    expect(wrapper.find('[data-testid="interest-onboarding"]').exists()).toBe(false)

    state.overview.value = overview(false)
    await nextTick()
    expect(wrapper.find('[data-testid="interest-onboarding"]').exists()).toBe(false)

    state.overview.value = overview(true)
    await nextTick()
    expect(wrapper.find('[data-testid="interest-onboarding"]').exists()).toBe(true)
  })

  it('collects the picks first, then saves them together and asks the home page to reload', async () => {
    state.overview.value = overview(true)
    const wrapper = mount(InterestOnboarding, { global })
    await nextTick()

    await wrapper.get('[data-option="2"]').trigger('click')
    await wrapper.get('[data-option="1"]').trigger('click')
    expect(state.save).not.toHaveBeenCalled()
    expect(wrapper.get('[data-testid="interest-onboarding-count"]').text()).toBe('已选 1 个')

    await wrapper.get('[data-testid="interest-onboarding-done"]').trigger('click')
    await vi.waitFor(() => expect(wrapper.emitted('completed')).toHaveLength(1))
    expect(state.save).toHaveBeenCalledWith(['2'])
  })

  it('cannot finish with nothing picked and stops adding at the limit', async () => {
    // 服务端给的 selected 与 declared 一致：一个都没选
    state.overview.value = { ...overview(true, 31), options: overview(true, 31).options.map(option => ({ ...option, selected: false })), declared: [] }
    const wrapper = mount(InterestOnboarding, { global })
    await nextTick()
    expect(wrapper.get('[data-testid="interest-onboarding-done"]').attributes('disabled')).toBeDefined()

    for (let id = 1; id <= 31; id++) await wrapper.get(`[data-option="${id}"]`).trigger('click')

    expect(wrapper.findAll('[data-selected="true"]')).toHaveLength(30)
    expect(wrapper.get('[data-testid="interest-onboarding-count"]').text()).toBe('最多选 30 个')
  })

  it('does not report completion when saving failed', async () => {
    state.overview.value = overview(true)
    state.save.mockResolvedValueOnce(false)
    const wrapper = mount(InterestOnboarding, { global })
    await nextTick()

    await wrapper.get('[data-testid="interest-onboarding-done"]').trigger('click')
    await nextTick()

    expect(wrapper.emitted('completed')).toBeUndefined()
  })

  it('hands skipping to the state layer', async () => {
    state.overview.value = overview(true)
    const wrapper = mount(InterestOnboarding, { global })
    await nextTick()

    await wrapper.get('[data-testid="interest-onboarding-skip"]').trigger('click')

    expect(state.skipOnboarding).toHaveBeenCalledOnce()
  })
})
