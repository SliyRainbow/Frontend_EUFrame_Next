import { describe, expect, it, vi } from 'vitest'
import {
  formatBulkFailureSummary,
  reportBulkResultFeedback,
  type BulkOperationFailureItem,
  type BulkResultFeedbackMessages,
  type BulkResultFeedbackTarget
} from '../../app/utils/bulkResultFeedback'

function createFeedbackSpies() {
  const success = vi.fn<(message: string) => void>()
  const warning = vi.fn<(payload: { title: string, description: string }) => void>()
  const error = vi.fn<(payload: { title: string, description: string }) => void>()
  const target: BulkResultFeedbackTarget = { success, warning, error }
  return { target, success, warning, error }
}

function createMessages() {
  const formatFailureItem = vi.fn<(item: BulkOperationFailureItem) => string>(item => `${item.id}: ${item.reason}`)
  const messages: BulkResultFeedbackMessages = {
    allSucceeded: succeeded => `All ${succeeded} succeeded`,
    partialSuccessTitle: (succeeded, failed) => `${succeeded} succeeded, ${failed} failed`,
    allFailedTitle: failed => `All ${failed} failed`,
    formatFailureItem
  }
  return { messages, formatFailureItem }
}

describe('formatBulkFailureSummary', () => {
  it('returns an empty string when there are no failures', () => {
    const formatItem = vi.fn<(item: BulkOperationFailureItem) => string>(item => `${item.id}: ${item.reason}`)

    expect(formatBulkFailureSummary([], formatItem)).toBe('')
    expect(formatItem).not.toHaveBeenCalled()
  })

  it('joins formatted failure items with "; " up to the default limit of 3', () => {
    const failed: BulkOperationFailureItem[] = [
      { id: '1', reason: 'In use' },
      { id: '2', reason: 'Version conflict' },
      { id: '3', reason: 'Not found' },
      { id: '4', reason: 'Forbidden' },
      { id: '5', reason: 'Timeout' }
    ]
    const formatItem = vi.fn<(item: BulkOperationFailureItem) => string>(item => `#${item.id} (${item.reason})`)

    expect(formatBulkFailureSummary(failed, formatItem)).toBe('#1 (In use); #2 (Version conflict); #3 (Not found)')
    expect(formatItem).toHaveBeenCalledTimes(3)
  })

  it('respects custom limits and clamps negative limits to zero', () => {
    const failed: BulkOperationFailureItem[] = [
      { id: '1', reason: 'First' },
      { id: '2', reason: 'Second' },
      { id: '3', reason: 'Third' }
    ]
    const formatItem = (item: BulkOperationFailureItem) => `${item.id}:${item.reason}`

    expect(formatBulkFailureSummary(failed, formatItem, 2)).toBe('1:First; 2:Second')
    expect(formatBulkFailureSummary(failed, formatItem, 0)).toBe('')
    expect(formatBulkFailureSummary(failed, formatItem, -2)).toBe('')
  })
})

describe('reportBulkResultFeedback', () => {
  it('dispatches success and skips building failure description when all items succeed', () => {
    const { target, success, warning, error } = createFeedbackSpies()
    const { messages, formatFailureItem } = createMessages()

    reportBulkResultFeedback({ succeeded: ['1', '2'], failed: [] }, target, messages)

    expect(success).toHaveBeenCalledExactlyOnceWith('All 2 succeeded')
    expect(warning).not.toHaveBeenCalled()
    expect(error).not.toHaveBeenCalled()
    expect(formatFailureItem).not.toHaveBeenCalled()
  })

  it('dispatches warning with truncated failure summary on partial failure', () => {
    const { target, success, warning, error } = createFeedbackSpies()
    const { messages, formatFailureItem } = createMessages()

    reportBulkResultFeedback(
      {
        succeeded: ['1', '2'],
        failed: [
          { id: '3', reason: 'In use' },
          { id: '4', reason: 'Locked' },
          { id: '5', reason: 'Conflict' },
          { id: '6', reason: 'Ignored by limit' }
        ]
      },
      target,
      messages
    )

    expect(success).not.toHaveBeenCalled()
    expect(error).not.toHaveBeenCalled()
    expect(formatFailureItem).toHaveBeenCalledTimes(3)
    expect(warning).toHaveBeenCalledExactlyOnceWith({
      title: '2 succeeded, 4 failed',
      description: '3: In use; 4: Locked; 5: Conflict'
    })
  })

  it('dispatches error with truncated failure summary when all items fail', () => {
    const { target, success, warning, error } = createFeedbackSpies()
    const { messages, formatFailureItem } = createMessages()

    reportBulkResultFeedback(
      {
        succeeded: [],
        failed: [
          { id: '10', reason: 'Version conflict' },
          { id: '11', reason: 'Not found' },
          { id: '12', reason: 'Forbidden' },
          { id: '13', reason: 'Too many requests' }
        ]
      },
      target,
      messages
    )

    expect(success).not.toHaveBeenCalled()
    expect(warning).not.toHaveBeenCalled()
    expect(formatFailureItem).toHaveBeenCalledTimes(3)
    expect(error).toHaveBeenCalledExactlyOnceWith({
      title: 'All 4 failed',
      description: '10: Version conflict; 11: Not found; 12: Forbidden'
    })
  })

  it('forwards custom truncation limit to failure summary formatting', () => {
    const { target, error } = createFeedbackSpies()
    const { messages } = createMessages()

    reportBulkResultFeedback(
      {
        succeeded: [],
        failed: [
          { id: '10', reason: 'First' },
          { id: '11', reason: 'Second' },
          { id: '12', reason: 'Third' }
        ]
      },
      target,
      messages,
      2
    )

    expect(error).toHaveBeenCalledExactlyOnceWith({
      title: 'All 3 failed',
      description: '10: First; 11: Second'
    })
  })
})
