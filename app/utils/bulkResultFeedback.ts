export interface BulkOperationFailureItem {
  id: string
  reason: string
}

export interface BulkOperationResult<TFailure extends BulkOperationFailureItem = BulkOperationFailureItem> {
  succeeded: readonly unknown[]
  failed: readonly TFailure[]
}

export interface BulkResultFeedbackTarget {
  success(message: string): void
  warning(payload: { title: string, description: string }): void
  error(payload: { title: string, description: string }): void
}

export interface BulkResultFeedbackMessages<TFailure extends BulkOperationFailureItem = BulkOperationFailureItem> {
  allSucceeded(succeeded: number): string
  partialSuccessTitle(succeeded: number, failed: number): string
  allFailedTitle(failed: number): string
  formatFailureItem(item: TFailure): string
}

export function formatBulkFailureSummary<TFailure extends BulkOperationFailureItem>(
  failed: readonly TFailure[],
  formatItem: (item: TFailure) => string,
  limit = 3
): string {
  return failed
    .slice(0, Math.max(0, limit))
    .map(formatItem)
    .join('; ')
}

export function reportBulkResultFeedback<TFailure extends BulkOperationFailureItem>(
  result: BulkOperationResult<TFailure>,
  feedback: BulkResultFeedbackTarget,
  messages: BulkResultFeedbackMessages<TFailure>,
  limit = 3
): void {
  const succeeded = result.succeeded.length
  const failed = result.failed.length
  if (failed === 0) {
    feedback.success(messages.allSucceeded(succeeded))
    return
  }
  const description = formatBulkFailureSummary(result.failed, messages.formatFailureItem, limit)
  if (succeeded > 0) {
    feedback.warning({
      title: messages.partialSuccessTitle(succeeded, failed),
      description
    })
    return
  }
  feedback.error({
    title: messages.allFailedTitle(failed),
    description
  })
}
