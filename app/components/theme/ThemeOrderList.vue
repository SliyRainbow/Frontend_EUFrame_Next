<script setup lang="ts">
/**
 * 一组入口的先后与显隐：上移、下移，开关决定显不显示。侧栏入口、首页频道共用。
 *
 * 发出的是这一组排好之后的全部标识（order）与藏起来的标识（hidden）；
 * 至少要留几个看得见由 minVisible 决定（首页频道至少留一个）。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import { orderByPreference } from '../../features/theme/model/theme-layout'
import { selectedOf } from '../../utils/control-value'

export interface ThemeOrderEntry {
  key: string
  label: string
  icon?: string
}

const props = withDefaults(defineProps<{
  entries: readonly ThemeOrderEntry[]
  order: readonly string[]
  hidden: readonly string[]
  testIdPrefix: string
  minVisible?: number
}>(), { minVisible: 0 })

const emit = defineEmits<{
  'update:order': [keys: string[]]
  'update:hidden': [keys: string[]]
}>()

const { t } = useI18n()

const ordered = computed(() => orderByPreference(props.entries, props.order))
const visibleCount = computed(() => ordered.value.filter(entry => !props.hidden.includes(entry.key)).length)

function move(index: number, delta: -1 | 1) {
  const keys = ordered.value.map(entry => entry.key)
  const target = index + delta
  if (target < 0 || target >= keys.length) return
  ;[keys[index], keys[target]] = [keys[target]!, keys[index]!]
  emit('update:order', keys)
}

function isShown(key: string): boolean {
  return !props.hidden.includes(key)
}

/** 关掉最后几个看得见的不行（开关会被弹回去）。 */
function toggle(event: Event, key: string) {
  const shown = selectedOf(event)
  if (!shown && isShown(key) && visibleCount.value <= props.minVisible) {
    (event.target as { selected?: boolean }).selected = true
    return
  }
  emit('update:hidden', shown ? props.hidden.filter(entry => entry !== key) : [...props.hidden, key])
}
</script>

<template>
  <ul class="divide-y divide-[var(--md-sys-color-outline-variant)] rounded-[var(--md-sys-shape-medium)] border border-[var(--md-sys-color-outline-variant)]">
    <li
      v-for="(entry, index) in ordered"
      :key="entry.key"
      :data-testid="`${testIdPrefix}-${entry.key}`"
      class="flex items-center gap-2 px-3 py-1.5"
    >
      <UIcon v-if="entry.icon" :name="entry.icon" class="size-4 shrink-0 text-[var(--md-sys-color-on-surface-variant)]" />
      <span
        class="min-w-0 flex-1 truncate text-sm"
        :class="isShown(entry.key) ? 'text-[var(--md-sys-color-on-surface)]' : 'text-[var(--md-sys-color-on-surface-variant)] line-through'"
      >{{ entry.label }}</span>
      <md-icon-button
        :data-testid="`${testIdPrefix}-${entry.key}-up`"
        :disabled="index === 0 || undefined"
        :aria-label="t('theme.editor.moveUp', { name: entry.label })"
        @click="move(index, -1)"
      >
        <UIcon name="i-lucide-chevron-up" class="size-4" />
      </md-icon-button>
      <md-icon-button
        :data-testid="`${testIdPrefix}-${entry.key}-down`"
        :disabled="index === ordered.length - 1 || undefined"
        :aria-label="t('theme.editor.moveDown', { name: entry.label })"
        @click="move(index, 1)"
      >
        <UIcon name="i-lucide-chevron-down" class="size-4" />
      </md-icon-button>
      <md-switch
        :data-testid="`${testIdPrefix}-${entry.key}-shown`"
        :selected="isShown(entry.key) || undefined"
        :aria-label="t('theme.editor.show', { name: entry.label })"
        @change="toggle($event, entry.key)"
      />
    </li>
  </ul>
</template>
