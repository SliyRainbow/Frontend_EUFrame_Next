import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useI18n } from '#imports'
import TaxonomyPicker from '../../app/components/content/editor/TaxonomyPicker.vue'
import type { ContentTaxonomyCatalog, ContentTaxonomyOptions, ContentTaxonomyTerm, ContentType } from '../../app/features/content/api/taxonomy'

const fetchTaxonomyMock = vi.hoisted(() => vi.fn<(options?: ContentTaxonomyOptions) => Promise<ContentTaxonomyCatalog>>())

vi.mock('../../app/features/content/api/taxonomy', () => ({
  fetchContentTaxonomy: fetchTaxonomyMock
}))

interface Deferred<T> {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (reason?: unknown) => void
}

function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function makeTerm(overrides: Partial<ContentTaxonomyTerm> & { id: string; articleType: ContentType; key: string }): ContentTaxonomyTerm {
  return {
    nameZh: overrides.key,
    nameEn: overrides.key,
    description: null,
    parentId: null,
    active: true,
    position: 0,
    ...overrides
  }
}

describe('TaxonomyPicker', () => {
  beforeEach(() => {
    fetchTaxonomyMock.mockReset()
    useI18n().locale.value = 'zh-CN'
  })

  afterEach(() => {
    useI18n().locale.value = 'zh-CN'
  })

  it('aborts stale requests, clears old terms on type switch, and ignores out-of-order responses', async () => {
    const first = createDeferred<ContentTaxonomyCatalog>()
    const second = createDeferred<ContentTaxonomyCatalog>()
    const signals: Array<AbortSignal | undefined> = []

    fetchTaxonomyMock
      .mockImplementationOnce((options) => {
        signals.push(options?.signal)
        return first.promise
      })
      .mockImplementationOnce((options) => {
        signals.push(options?.signal)
        return second.promise
      })

    const wrapper = mount(TaxonomyPicker, {
      props: { type: 'VIDEO', modelValue: [] }
    })

    expect(wrapper.find('[data-testid="taxonomy-picker-loading"]').exists()).toBe(true)
    expect(signals[0]?.aborted).toBe(false)

    await wrapper.setProps({ type: 'GAME' })
    expect(signals[0]?.aborted).toBe(true)
    expect(signals[1]?.aborted).toBe(false)
    expect(wrapper.find('[data-testid="taxonomy-picker-loading"]').exists()).toBe(true)

    second.resolve({
      terms: [makeTerm({ id: 'g1', articleType: 'GAME', key: 'rpg', nameZh: '角色扮演', nameEn: 'RPG' })]
    })
    await flushPromises()

    expect(wrapper.find('[data-testid="taxonomy-picker"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="taxonomy-chip-rpg"]').exists()).toBe(true)

    // Out-of-order resolution from the superseded VIDEO request must not overwrite GAME terms.
    first.resolve({
      terms: [makeTerm({ id: 'v1', articleType: 'VIDEO', key: 'amv', nameZh: '动画剪辑', nameEn: 'AMV' })]
    })
    await flushPromises()

    expect(wrapper.find('[data-testid="taxonomy-chip-rpg"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="taxonomy-chip-amv"]').exists()).toBe(false)

    // Switching to MUSIC clears stale GAME chips immediately while loading.
    const third = createDeferred<ContentTaxonomyCatalog>()
    fetchTaxonomyMock.mockImplementationOnce(() => third.promise)
    await wrapper.setProps({ type: 'MUSIC' })

    expect(wrapper.find('[data-testid="taxonomy-picker"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="taxonomy-chip-rpg"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="taxonomy-picker-loading"]').exists()).toBe(true)
  })

  it('ignores errors from aborted or superseded requests and aborts on unmount', async () => {
    const first = createDeferred<ContentTaxonomyCatalog>()
    const second = createDeferred<ContentTaxonomyCatalog>()
    const signals: Array<AbortSignal | undefined> = []

    fetchTaxonomyMock
      .mockImplementationOnce((options) => {
        signals.push(options?.signal)
        return first.promise
      })
      .mockImplementationOnce((options) => {
        signals.push(options?.signal)
        return second.promise
      })

    const wrapper = mount(TaxonomyPicker, {
      props: { type: 'VIDEO', modelValue: [] }
    })

    await wrapper.setProps({ type: 'GALLERY' })
    expect(signals[0]?.aborted).toBe(true)

    first.reject(new DOMException('Aborted', 'AbortError'))
    await flushPromises()

    // Rejected aborted request must not trigger an error alert or clear loading for the active request.
    expect(wrapper.find('[data-testid="taxonomy-picker-error"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="taxonomy-picker-loading"]').exists()).toBe(true)

    wrapper.unmount()
    expect(signals[1]?.aborted).toBe(true)

    second.reject(new DOMException('Aborted', 'AbortError'))
    await flushPromises()
  })

  it('shows an inline alert on failure and recovers when the user clicks retry', async () => {
    const retryDeferred = createDeferred<ContentTaxonomyCatalog>()
    fetchTaxonomyMock
      .mockRejectedValueOnce(new Error('network down'))
      .mockImplementationOnce(() => retryDeferred.promise)

    const wrapper = mount(TaxonomyPicker, {
      props: { type: 'LITERATURE', modelValue: [] }
    })
    await flushPromises()

    const alert = wrapper.get('[data-testid="taxonomy-picker-error"]')
    expect(alert.attributes('role')).toBe('alert')
    expect(alert.text()).toContain('分类加载失败')
    expect(wrapper.find('[data-testid="taxonomy-picker"]').exists()).toBe(false)

    await wrapper.get('[data-testid="taxonomy-picker-retry"]').trigger('click')
    expect(fetchTaxonomyMock).toHaveBeenCalledTimes(2)
    expect(fetchTaxonomyMock).toHaveBeenLastCalledWith(expect.objectContaining({
      type: 'LITERATURE',
      activeOnly: true,
      signal: expect.any(AbortSignal)
    }))
    expect(wrapper.find('[data-testid="taxonomy-picker-loading"]').exists()).toBe(true)

    retryDeferred.resolve({
      terms: [
        makeTerm({ id: 'l1', articleType: 'LITERATURE', key: 'fantasy', nameZh: '奇幻', nameEn: 'Fantasy' })
      ]
    })
    await flushPromises()

    expect(wrapper.find('[data-testid="taxonomy-picker-error"]').exists()).toBe(false)
    const chip = wrapper.get('[data-testid="taxonomy-chip-fantasy"]')
    expect(chip.text()).toBe('奇幻')

    await chip.trigger('click')
    expect(wrapper.emitted('update:modelValue')).toEqual([[['l1']]])
  })

  it('renders an empty state when no active terms exist for the selected type', async () => {
    useI18n().locale.value = 'en-US'
    fetchTaxonomyMock.mockResolvedValueOnce({
      terms: [
        makeTerm({ id: 'v1', articleType: 'VIDEO', key: 'inactive', active: false }),
        makeTerm({ id: 'g1', articleType: 'GAME', key: 'other-type', active: true })
      ]
    })

    const wrapper = mount(TaxonomyPicker, {
      props: { type: 'VIDEO', modelValue: [] }
    })
    await flushPromises()

    expect(wrapper.find('[data-testid="taxonomy-picker"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="taxonomy-picker-error"]').exists()).toBe(false)
    const empty = wrapper.get('[data-testid="taxonomy-picker-empty"]')
    expect(empty.text()).toBe('No categories available for this type.')
  })
})
