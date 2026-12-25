import { onBeforeUnmount, onMounted, readonly, ref, watch } from 'vue'

/** 作品和帖子共用审核信息栏，切换稿件或跨越双栏断点时收起抽屉。 */
export function useReviewInspector(subjectId: () => string) {
  const compact = ref(false)
  const inspectorOpen = ref(false)
  let viewport: MediaQueryList | undefined

  function syncLayout() {
    compact.value = viewport?.matches ?? false
    inspectorOpen.value = false
  }

  onMounted(() => {
    viewport = window.matchMedia?.('(max-width: 1120px)')
    viewport?.addEventListener('change', syncLayout)
    syncLayout()
  })
  onBeforeUnmount(() => viewport?.removeEventListener('change', syncLayout))
  watch(subjectId, () => { inspectorOpen.value = false })

  return { compact: readonly(compact), inspectorOpen }
}
