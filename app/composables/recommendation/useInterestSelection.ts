import { computed, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'
import {
  MAX_DECLARED_INTERESTS,
  type InterestOption,
  type InterestOverview
} from '../../features/recommendation/model/recommendation'

/**
 * 先在本地挑、再一次提交的兴趣选择：首页的兴趣引导、兴趣标签页的「选择兴趣」弹窗共用。
 *
 * 从他已经选的开始挑。已经不在可选项里的旧兴趣排在可选项后面、同样显示为选中：
 * 数量与看得见的勾对得上，想去掉就点掉；不点就照样随提交带上，不会被整份替换悄悄删掉。
 * 最多 MAX_DECLARED_INTERESTS 个，满了以后只能取消、不能再加。
 * 概览一变（读到了、保存后换成服务端给的）就从新的已选重来。
 */
export function useInterestSelection(overview: MaybeRefOrGetter<InterestOverview | null>) {
  const selected = ref<string[]>([])

  const options = computed<InterestOption[]>(() => {
    const current = toValue(overview)
    if (!current) return []
    const offered = new Set(current.options.map(option => option.id))
    const retired = current.declared
      .filter(tag => !offered.has(tag.id))
      .map(tag => ({ id: tag.id, name: tag.name, selected: false }))
    return [...current.options, ...retired].map(option => ({ ...option, selected: selected.value.includes(option.id) }))
  })
  const full = computed(() => selected.value.length >= MAX_DECLARED_INTERESTS)

  /** 放弃挑了一半的，回到他现在选的 */
  function reset(): void {
    selected.value = toValue(overview)?.declared.map(tag => tag.id) ?? []
  }

  function toggle(tagId: string): void {
    if (selected.value.includes(tagId)) selected.value = selected.value.filter(id => id !== tagId)
    else if (!full.value) selected.value = [...selected.value, tagId]
  }

  watch(() => toValue(overview), reset, { immediate: true })

  return {
    selected: computed(() => selected.value),
    options,
    full,
    reset,
    toggle
  }
}
