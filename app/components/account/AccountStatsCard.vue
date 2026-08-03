<script setup lang="ts">
/**
 * 账户中心 hero 卡下方的统计行：3 列 × 2 行。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import type { UserProfileVO } from '../../services/user/profile'

const props = defineProps<{
  profile: UserProfileVO | null
}>()

const { t } = useI18n()

interface StatCell {
  labelKey: string
  value: string | number
}

const stats = computed<StatCell[]>(() => {
  const p = props.profile
  return [
    { labelKey: 'account.stats.video',     value: p?.videoCount ?? 0 },
    { labelKey: 'account.stats.gallery',   value: p?.galleryCount ?? 0 },
    { labelKey: 'account.stats.music',     value: p?.musicCount ?? 0 },
    { labelKey: 'account.stats.posts',     value: p?.postCount ?? 0 },
    { labelKey: 'account.stats.likes',     value: p?.likeCount ?? 0 },
    { labelKey: 'account.stats.followers', value: p?.followerCount ?? 0 }
  ]
})
</script>

<template>
  <article
    data-testid="account-stats"
    class="rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white px-4 py-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
  >
    <div class="grid grid-cols-3 gap-y-3">
      <div
        v-for="cell in stats"
        :key="cell.labelKey"
        class="flex flex-col items-center"
      >
        <span class="text-lg font-black text-slate-900 dark:text-slate-100">{{ cell.value }}</span>
        <span class="mt-0.5 text-xs text-slate-400">{{ t(cell.labelKey) }}</span>
      </div>
    </div>
  </article>
</template>
