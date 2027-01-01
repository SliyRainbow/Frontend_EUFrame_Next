/**
 * `AdminTagMergeModal` 通用标签/话题合并弹窗单元测试：
 * 覆盖候选检索、查询规范化、并发/切换身份时的在途请求中止与状态重置、空结果与异常容错及合并中禁用保护。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resetNuxtImportMocks } from '#imports'
import AdminTagMergeModal, { type AdminTagMergeCandidate } from '../../../app/components/admin/AdminTagMergeModal.vue'
import SearchField from '../../../app/components/ui/SearchField.vue'

interface TestCandidate extends AdminTagMergeCandidate {
  usageCount: number
}

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    Teleport: true
  }
}

function createDeferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function mountModal(overrides: Record<string, unknown> = {}) {
  const searchCandidates = vi.fn<(query: string, signal: AbortSignal) => Promise<TestCandidate[]>>(
    async () => [{ id: '2', name: '规范标签', usageCount: 12 }]
  )
  const wrapper = mount(AdminTagMergeModal, {
    props: {
      open: true,
      identityKey: '1',
      title: '合并标签',
      hint: '请选择目标标签',
      searchPlaceholder: '搜索目标',
      noCandidatesText: '未找到匹配标签',
      confirmText: '确认合并',
      merging: false,
      testIdPrefix: 'demo-merge',
      searchCandidates,
      consequenceText: (selected: AdminTagMergeCandidate) => `将并入「${selected.name}」`,
      candidateHeadline: (item: TestCandidate) => `#${item.name}`,
      candidateSupportingText: (item: TestCandidate) => `${item.usageCount} 次使用`,
      ...overrides
    },
    global
  })
  return { wrapper, searchCandidates }
}

describe('AdminTagMergeModal', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    vi.clearAllMocks()
  })

  it('searches candidates, renders formatted text, and emits confirm on selection', async () => {
    const { wrapper, searchCandidates } = mountModal()

    wrapper.getComponent(SearchField).vm.$emit('search', '  规范  ')
    await flushPromises()

    expect(searchCandidates).toHaveBeenCalledWith('规范', expect.any(AbortSignal))
    const candidate = wrapper.get('[data-testid="demo-merge-candidate-2"]')
    expect(candidate.text()).toContain('#规范标签')
    expect(candidate.text()).toContain('12 次使用')
    expect(wrapper.get('[data-testid="demo-merge-confirm"]').attributes('disabled')).toBeDefined()

    await candidate.trigger('click')
    expect(wrapper.get('[data-testid="demo-merge-consequence"]').text()).toBe('将并入「规范标签」')
    expect(wrapper.get('[data-testid="demo-merge-confirm"]').attributes('disabled')).toBeUndefined()

    await wrapper.get('[data-testid="demo-merge-confirm"]').trigger('click')
    expect(wrapper.emitted('confirm')).toEqual([[{ id: '2', name: '规范标签' }]])
  })

  it('applies normalizeQuery and clears state without requesting when normalized query is empty', async () => {
    const { wrapper, searchCandidates } = mountModal({
      normalizeQuery: (value: string) => value.trim().replace(/^#+/, '').trim()
    })

    wrapper.getComponent(SearchField).vm.$emit('search', '  ###  ')
    await flushPromises()

    expect(searchCandidates).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="demo-merge-candidates"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('未找到匹配标签')
  })

  it('aborts stale requests on rapid re-search and resets state when identityKey changes', async () => {
    const first = createDeferred<TestCandidate[]>()
    const second = createDeferred<TestCandidate[]>()
    const signals: AbortSignal[] = []
    const searchCandidates = vi.fn((query: string, signal: AbortSignal) => {
      signals.push(signal)
      return query === 'first' ? first.promise : second.promise
    })

    const { wrapper } = mountModal({ searchCandidates })

    wrapper.getComponent(SearchField).vm.$emit('search', 'first')
    wrapper.getComponent(SearchField).vm.$emit('search', 'second')
    expect(signals[0]?.aborted).toBe(true)
    expect(signals[1]?.aborted).toBe(false)

    second.resolve([{ id: '20', name: '最新结果', usageCount: 5 }])
    await flushPromises()
    first.resolve([{ id: '10', name: '过期结果', usageCount: 1 }])
    await flushPromises()

    expect(wrapper.find('[data-testid="demo-merge-candidate-20"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="demo-merge-candidate-10"]').exists()).toBe(false)

    await wrapper.get('[data-testid="demo-merge-candidate-20"]').trigger('click')
    expect(wrapper.find('[data-testid="demo-merge-consequence"]').exists()).toBe(true)

    await wrapper.setProps({ identityKey: '99' })
    expect(wrapper.find('[data-testid="demo-merge-candidates"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="demo-merge-consequence"]').exists()).toBe(false)
  })

  it('shows empty state when no candidates match and tolerates rejected search requests', async () => {
    const searchCandidates = vi.fn()
      .mockResolvedValueOnce([])
      .mockRejectedValueOnce(new Error('network error'))
    const { wrapper } = mountModal({ searchCandidates })

    wrapper.getComponent(SearchField).vm.$emit('search', '不存在')
    await flushPromises()
    expect(wrapper.text()).toContain('未找到匹配标签')

    wrapper.getComponent(SearchField).vm.$emit('search', '故障')
    await flushPromises()
    expect(wrapper.find('[data-testid="demo-merge-candidates"]').exists()).toBe(false)
  })

  it('prevents closing and selection changes while merging is in progress', async () => {
    const { wrapper } = mountModal()

    wrapper.getComponent(SearchField).vm.$emit('search', '规范')
    await flushPromises()

    await wrapper.setProps({ merging: true })
    await wrapper.get('[data-testid="demo-merge-candidate-2"]').trigger('click')
    expect(wrapper.find('[data-testid="demo-merge-consequence"]').exists()).toBe(false)

    await wrapper.find('.ui-dialog-btn--text').trigger('click')
    expect(wrapper.emitted('close')).toBeUndefined()
  })
})
