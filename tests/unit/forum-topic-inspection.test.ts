import { flushPromises } from '@vue/test-utils'
import { effectScope, nextTick, ref } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { useForumInspectionPage } from '../../app/composables/admin/useForumInspection'
import { adminForumTopicStatusTone, countVisibleTopicCharacters, topicEventActions } from '../../app/features/forum/presentation/topicInspection'
import type { AdminForumTopicStatus } from '../../app/features/forum/api/admin'
import { sanitizeRichText } from '../../app/features/content/presentation/richTextSanitizer'
import type { SpringPage } from '../../app/services/http'

function page(id: string, number = 0): SpringPage<{ id: string }> {
  return { content: [{ id }], totalElements: 2, totalPages: 2, number, size: 1, first: !number, last: number === 1, empty: false }
}

describe('forum topic inspection', () => {
  it('maps admin forum topic statuses to semantic badge tones with a neutral fallback', () => {
    expect(adminForumTopicStatusTone('PUBLISHED')).toBe('success')
    expect(adminForumTopicStatusTone('PENDING')).toBe('warning')
    expect(adminForumTopicStatusTone('REJECTED')).toBe('danger')
    expect(adminForumTopicStatusTone('DELETED')).toBe('neutral')
    expect(adminForumTopicStatusTone('HIDDEN' as unknown as AdminForumTopicStatus)).toBe('neutral')
    expect(adminForumTopicStatusTone('UNKNOWN' as unknown as AdminForumTopicStatus)).toBe('neutral')
  })

  it('counts ordinary body text without including hidden blocks or images', () => {
    const body = document.createElement('section')
    const image = '<img src="/api/v1/media/42/content">'
    const hidden = '<img src="/api/v1/media/13/content"><a href="https://hidden.example.org">hidden</a>'
    body.innerHTML = sanitizeRichText([
      '<p>主 文</p>', image, image,
      '<div data-hide="vip">' + hidden + '</div>',
      '<div data-hide-locked="reply">' + hidden + '</div>',
      '<details>' + hidden + '</details>',
      '<span data-spoiler>' + hidden + '</span>',
      '<a href="https://example.org/path">链接</a>'
    ].join(''), { revealHiddenRules: true, hiddenRuleLabels: { vip: '通行证可见' } })
    expect(countVisibleTopicCharacters(body)).toBe(4)
    expect(countVisibleTopicCharacters(null)).toBe(0)
  })

  it('renders multi-flag moderation events and falls back for old payloads', () => {
    const event = { id: '2', action: 'MODERATE', detail: 'pinned=BOARD featured=false locked=true', operatorName: 'Editor', createdAt: '' }
    expect(topicEventActions(event)).toEqual(['pinBoard', 'unfeature', 'lock'])
    expect(topicEventActions({ ...event, detail: '' })).toEqual(['MODERATE'])
  })

  it('retains the first page and retries the failed page once', async () => {
    const fetchPage = vi.fn().mockResolvedValueOnce(page('1')).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(page('2', 1))
    const scope = effectScope()
    const result = scope.run(() => useForumInspectionPage(() => '1', fetchPage))!
    await flushPromises()
    await result.load()
    expect(result.failed.value).toBe(true)
    expect(result.rows.value).toEqual([{ id: '1' }])
    await Promise.all([result.load(), result.load()])
    expect(result.failed.value).toBe(false)
    expect(result.hasMore.value).toBe(false)
    expect(result.rows.value).toEqual([{ id: '1' }, { id: '2' }])
    expect(fetchPage.mock.calls.map(args => args[0])).toEqual([1, 2, 2])
    scope.stop()
  })

  it('cancels stale history pages when switching topics', async () => {
    const topicId = ref('611')
    let finish!: (value: ReturnType<typeof page>) => void
    const deferred = new Promise<ReturnType<typeof page>>((resolve) => { finish = resolve })
    const fetchPage = vi.fn().mockReturnValueOnce(deferred).mockResolvedValueOnce(page('92'))
    const scope = effectScope()
    const result = scope.run(() => useForumInspectionPage(() => topicId.value, fetchPage))!
    topicId.value = '612'
    await nextTick()
    finish(page('ignored'))
    await flushPromises()
    expect(fetchPage.mock.calls[0]?.[1].aborted).toBe(true)
    expect(result.rows.value).toEqual([{ id: '92' }])
    scope.stop()
  })
})
