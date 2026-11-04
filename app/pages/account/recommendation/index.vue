<script setup lang="ts">
/**
 * 推荐设置：个性化推荐的开关与「推荐是怎么来的」，下面两个入口进内页——兴趣标签、不想看的内容。
 *
 * 算法推荐要让人知道依据什么、能随时关掉、能删掉给他贴的标签（《互联网信息服务算法推荐管理规定》
 * 第十六、十七条）：前两件在这一页，删标签在「兴趣标签」里。平时用不着的都收进内页，这一页只有一屏。
 * 记不记浏览历史是浏览历史页的开关。
 *
 * AccountShell 由父路由 /account 提供，本页只渲染右侧主区。开关是私人数据，只在浏览器里取。
 */
import { onMounted } from 'vue'
import { definePageMeta, useI18n } from '#imports'
import RecommendationPrivacySwitch from '../../../components/recommendation/RecommendationPrivacySwitch.vue'
import { useRecommendationPrivacy } from '../../../composables/recommendation/useRecommendationPrivacy'
import { useSeo } from '../../../composables/ui/useSeo'

definePageMeta({ middleware: 'auth' })

const { t } = useI18n()
const privacy = useRecommendationPrivacy()

const ENTRIES = [
  {
    key: 'interests',
    to: '/account/recommendation/interests',
    icon: 'i-lucide-tags',
    labelKey: 'recommendation.interests.title',
    hintKey: 'recommendation.settings.interestsHint'
  },
  {
    key: 'not-interested',
    to: '/account/recommendation/not-interested',
    icon: 'i-lucide-eye-off',
    labelKey: 'recommendation.muted.title',
    hintKey: 'recommendation.settings.notInterestedHint'
  }
] as const

const EXPLANATION_KEYS = [
  'recommendation.settings.basis',
  'recommendation.settings.method',
  'recommendation.settings.boundary'
] as const

onMounted(() => {
  void privacy.load()
})

useSeo({
  title: () => t('recommendation.settings.title'),
  description: () => t('recommendation.settings.description'),
  robots: 'noindex,nofollow'
})
</script>

<template>
  <section data-testid="account-recommendation-page" class="space-y-5">
    <header class="space-y-1.5">
      <h1 class="text-xl font-bold text-[var(--md-sys-color-on-surface)]">{{ t('recommendation.settings.title') }}</h1>
      <p class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('recommendation.settings.description') }}
      </p>
    </header>

    <section class="rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)] px-4 py-4 sm:px-5">
      <RecommendationPrivacySwitch
        privacy-key="personalizedEnabled"
        :setting="privacy.setting.value"
        :saving="privacy.saving.value"
        @change="privacy.update"
      />
      <details data-testid="recommendation-explanation" class="group mt-3 border-t border-[var(--md-sys-color-outline-variant)] pt-3">
        <summary class="flex cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-[var(--md-sys-color-primary)]">
          <UIcon name="i-lucide-info" class="size-4" />
          {{ t('recommendation.settings.howItWorks') }}
          <UIcon name="i-lucide-chevron-down" class="size-4 transition group-open:rotate-180" />
        </summary>
        <ul class="mt-2 space-y-1.5 text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
          <li v-for="key in EXPLANATION_KEYS" :key="key">{{ t(key) }}</li>
        </ul>
      </details>
    </section>

    <nav
      data-testid="account-recommendation-entries"
      :aria-label="t('recommendation.settings.title')"
      class="divide-y divide-[var(--md-sys-color-outline-variant)] overflow-hidden rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)]"
    >
      <NuxtLink
        v-for="entry in ENTRIES"
        :key="entry.key"
        :to="entry.to"
        :data-testid="`account-recommendation-entry-${entry.key}`"
        class="flex items-center gap-3 px-4 py-3.5 transition hover:bg-[var(--md-sys-color-surface-container-low)] sm:px-5"
      >
        <UIcon :name="entry.icon" class="size-5 shrink-0 text-[var(--md-sys-color-primary)]" />
        <span class="min-w-0 flex-1 space-y-0.5">
          <span class="block text-sm font-medium text-[var(--md-sys-color-on-surface)]">{{ t(entry.labelKey) }}</span>
          <span class="block text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">{{ t(entry.hintKey) }}</span>
        </span>
        <UIcon name="i-lucide-chevron-right" class="size-4 shrink-0 text-[var(--md-sys-color-on-surface-variant)]" />
      </NuxtLink>
    </nav>
  </section>
</template>
