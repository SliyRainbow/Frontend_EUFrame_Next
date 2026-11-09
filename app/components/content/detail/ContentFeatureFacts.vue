<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'
import type { ContentFact } from '../../../features/content/model/content-facts'

const props = defineProps<{ facts: ContentFact[] }>()
const { t, locale } = useI18n()
const languages = computed(() => new Intl.DisplayNames(locale.value, { type: 'language' }))
const number = computed(() => new Intl.NumberFormat(locale.value))
const icons: Record<ContentFact['label'], string> = {
  subtitles: 'i-lucide-captions', formats: 'i-lucide-file-type', resolution: 'i-lucide-scan',
  album: 'i-lucide-disc-3', releaseDate: 'i-lucide-calendar', developer: 'i-lucide-code-xml', engine: 'i-lucide-cog',
  lyricsTracks: 'i-lucide-file-text', discs: 'i-lucide-disc-3', downloadFiles: 'i-lucide-files', releases: 'i-lucide-git-branch'
}
function value(fact: ContentFact): string {
  switch (fact.kind) {
    case 'text': return fact.value
    case 'count': return number.value.format(fact.value)
    case 'languages': return fact.values.map(code => { try { return languages.value.of(code) ?? code } catch { return code } }).join(' / ')
  }
}
const rows = computed(() => props.facts.map(fact => ({ ...fact, text: value(fact) })))
</script>

<template>
  <span v-for="fact in rows" :key="fact.label" :data-testid="`content-fact-${fact.label}`" class="inline-flex min-w-0 max-w-full items-center gap-1" :title="`${t(`contentFacts.${fact.label}`)}：${fact.text}`">
    <UIcon :name="icons[fact.label]" class="size-4 shrink-0" aria-hidden="true" />
    <span :class="fact.kind === 'count' ? 'shrink-0' : 'sr-only'">{{ t(`contentFacts.${fact.label}`) }}</span>
    <span class="min-w-0 max-w-64 truncate">{{ fact.text }}</span>
  </span>
</template>
