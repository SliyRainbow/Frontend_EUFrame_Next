<script setup lang="ts">
/**
 * 游戏信息：开发者、引擎、首发日期与可用平台。放在正文列（移动端没有侧栏），
 * 没有任何一项可展示时整块不渲染，老数据大多只有平台可推断。与下面的介绍区同一种白色区块。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import type { GameDetailDTO } from '../../../features/content/model/game-detail'

const props = defineProps<{ detail: GameDetailDTO }>()
const { t } = useI18n()

/** 只列作者或推断明确给出的平台，「其他平台」不算 */
const platforms = computed(() => {
  const codes = new Set(props.detail.releases.flatMap(release => [
    ...release.packages.map(item => item.platform),
    ...release.links.map(link => link.platform)
  ]))
  codes.delete('OTHER')
  return [...codes].map(code => t(`game.detail.platforms.${code}`))
})

const facts = computed(() => [
  { key: 'developer', label: t('game.detail.developer'), value: props.detail.developer.trim() },
  { key: 'engine', label: t('game.detail.engine'), value: props.detail.engine.trim() },
  { key: 'releaseDate', label: t('game.detail.releaseDate'), value: props.detail.releaseDate },
  { key: 'platforms', label: t('game.detail.platformsLabel'), value: platforms.value.join(' / ') }
].filter(fact => fact.value))
</script>

<template>
  <section v-if="facts.length" data-testid="game-info-card" class="rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
    <h2 class="sr-only">{{ t('game.detail.infoTitle') }}</h2>
    <dl class="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
      <div v-for="fact in facts" :key="fact.key" :data-testid="`game-info-${fact.key}`" class="min-w-0">
        <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ fact.label }}</dt>
        <dd class="mt-1 break-words text-sm font-semibold text-[var(--md-sys-color-on-surface)]">{{ fact.value }}</dd>
      </div>
    </dl>
  </section>
</template>
