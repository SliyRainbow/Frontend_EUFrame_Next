import { defineComponent, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { resetNuxtAppMock } from '#imports'
import {
  normalizeSearchHistoryList,
  normalizeSearchHistoryTerm,
  SEARCH_HISTORY_MAX_ITEMS,
  SEARCH_HISTORY_MAX_LENGTH,
  searchHistoryStorageKey,
  useSearchHistory,
  type SearchHistoryMode
} from '../../app/composables/search/useSearchHistory'

describe('useSearchHistory', () => {
  beforeEach(() => {
    resetNuxtAppMock()
    window.localStorage.clear()
  })

  it('normalizes whitespace and rejects empty or overly long queries', () => {
    expect(normalizeSearchHistoryTerm('   ')).toBeNull()
    expect(normalizeSearchHistoryTerm('  flutter   shy \t mane  ')).toBe('flutter shy mane')
    expect(normalizeSearchHistoryTerm('a'.repeat(SEARCH_HISTORY_MAX_LENGTH))).toBe('a'.repeat(SEARCH_HISTORY_MAX_LENGTH))
    expect(normalizeSearchHistoryTerm('a'.repeat(SEARCH_HISTORY_MAX_LENGTH + 1))).toBeNull()
  })

  it('deduplicates case-insensitively and caps normalized lists at 10 items', () => {
    const raw = [
      '  Rainbow  Dash ',
      'rainbow dash',
      '',
      'x'.repeat(101),
      ...Array.from({ length: 12 }, (_, idx) => `query-${idx + 1}`)
    ]
    expect(normalizeSearchHistoryList(raw)).toEqual([
      'Rainbow Dash',
      'query-1',
      'query-2',
      'query-3',
      'query-4',
      'query-5',
      'query-6',
      'query-7',
      'query-8',
      'query-9'
    ])
  })

  it('persists up to 10 deduplicated items per mode, supports single delete and clear all', () => {
    const mode = ref<SearchHistoryMode>('content')
    const history = useSearchHistory(mode)

    expect(history.add('   ')).toBe(false)
    expect(history.add('x'.repeat(101))).toBe(false)
    expect(history.add('  Twilight   Sparkle  ')).toBe(true)
    expect(history.add('Pinkie Pie')).toBe(true)
    expect(history.add('twilight sparkle')).toBe(true)

    expect(history.items.value).toEqual(['twilight sparkle', 'Pinkie Pie'])
    expect(JSON.parse(window.localStorage.getItem(searchHistoryStorageKey('content')) ?? '[]')).toEqual([
      'twilight sparkle',
      'Pinkie Pie'
    ])

    // Fill beyond max limit (10)
    for (let i = 1; i <= SEARCH_HISTORY_MAX_ITEMS; i += 1) {
      history.add(`term-${i}`)
    }
    expect(history.items.value).toHaveLength(SEARCH_HISTORY_MAX_ITEMS)
    expect(history.items.value[0]).toBe('term-10')
    expect(history.items.value).not.toContain('Pinkie Pie')

    // Separate mall mode history
    mode.value = 'mall'
    expect(history.items.value).toEqual([])
    history.add('毛绒玩偶')
    expect(history.items.value).toEqual(['毛绒玩偶'])
    expect(JSON.parse(window.localStorage.getItem(searchHistoryStorageKey('mall')) ?? '[]')).toEqual(['毛绒玩偶'])

    // Single remove in mall mode does not affect content mode
    history.remove('毛绒玩偶')
    expect(history.items.value).toEqual([])
    expect(window.localStorage.getItem(searchHistoryStorageKey('mall'))).toBeNull()

    // Switch back to content mode and verify single remove & clear all
    mode.value = 'content'
    history.remove('term-10')
    expect(history.items.value).not.toContain('term-10')
    expect(history.items.value).toHaveLength(SEARCH_HISTORY_MAX_ITEMS - 1)

    history.clear()
    expect(history.items.value).toEqual([])
    expect(window.localStorage.getItem(searchHistoryStorageKey('content'))).toBeNull()
  })

  it('hydrates from localStorage on client mount and ignores corrupted JSON', async () => {
    window.localStorage.setItem(searchHistoryStorageKey('content'), JSON.stringify(['  音乐 ', '音乐', '动画']))
    window.localStorage.setItem(searchHistoryStorageKey('mall'), '{broken-json')

    const Probe = defineComponent({
      setup() {
        const contentHistory = useSearchHistory('content')
        const mallHistory = useSearchHistory('mall')
        return { contentHistory, mallHistory }
      },
      template: '<div>{{ contentHistory.items.value.join(",") }}|{{ mallHistory.items.value.join(",") }}</div>'
    })

    const wrapper = mount(Probe)
    await nextTick()
    expect(wrapper.text()).toBe('音乐,动画|')
    wrapper.unmount()
  })
})
