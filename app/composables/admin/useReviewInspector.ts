import { ref, watch } from 'vue'
import { useMediaQuery } from '../ui/useMediaQuery'

/** 作品和帖子共用审核信息栏，切换稿件或跨越双栏断点时收起抽屉。 */
export function useReviewInspector(subjectId: () => string) {
  const inspectorOpen = ref(false)
  const compact = useMediaQuery('(max-width: 1120px)', () => {
    inspectorOpen.value = false
  })

  watch(subjectId, () => { inspectorOpen.value = false })

  return { compact, inspectorOpen }
}
