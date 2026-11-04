<script setup lang="ts">
/**
 * 推荐的一个隐私开关，连同一句说明：浏览历史页的「记录浏览历史」、推荐设置页的「个性化推荐」。
 * 各放在它管的数据旁边：关掉记录在看得见历史的地方，关掉个性化在推荐设置里。
 *
 * 只发出 change，保存与失败拨回由调用方（useRecommendationPrivacy）负责。
 */
import { useI18n } from '#imports'
import type { RecommendationPrivacyKey } from '../../composables/recommendation/useRecommendationPrivacy'
import type { RecommendationPrivacySetting } from '../../features/recommendation/model/recommendation'

defineProps<{
  privacyKey: RecommendationPrivacyKey
  /** 还没读到时为 null：开关置灰，而不是先摆出一个可能不对的状态 */
  setting: RecommendationPrivacySetting | null
  /** 正在保存的那一项；接口是整份替换，保存期间哪个开关都不能拨 */
  saving: RecommendationPrivacyKey | null
}>()

const emit = defineEmits<{
  change: [key: RecommendationPrivacyKey, enabled: boolean]
}>()

const { t } = useI18n()

const COPY: Record<RecommendationPrivacyKey, { labelKey: string, hintKey: string }> = {
  personalizedEnabled: { labelKey: 'recommendation.privacy.personalized', hintKey: 'recommendation.privacy.personalizedHint' },
  historyEnabled: { labelKey: 'recommendation.privacy.history', hintKey: 'recommendation.privacy.historyHint' }
}

function selectedFromEvent(event: Event): boolean {
  return (event.target as EventTarget & { selected?: boolean }).selected ?? false
}
</script>

<template>
  <label class="flex cursor-pointer items-start justify-between gap-4">
    <span class="min-w-0 space-y-1">
      <span class="block text-sm font-medium text-[var(--md-sys-color-on-surface)]">{{ t(COPY[privacyKey].labelKey) }}</span>
      <span class="block text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">{{ t(COPY[privacyKey].hintKey) }}</span>
    </span>
    <md-switch
      :data-testid="`recommendation-privacy-${privacyKey}`"
      class="shrink-0"
      :selected="setting?.[privacyKey] ?? false"
      :disabled="!setting || saving !== null || undefined"
      @change="emit('change', privacyKey, selectedFromEvent($event))"
    />
  </label>
</template>
