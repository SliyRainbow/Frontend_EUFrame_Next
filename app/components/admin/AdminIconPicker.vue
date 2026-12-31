<script setup lang="ts">
/**
 * 管理后台可视化图标选择器：
 * 替代手输 `i-lucide-*` 字符串的原始输入框，提供当前图标实时预览、一键清除，
 * 以及支持六大语义分类与中英文关键词检索的 MDUI 2 图标网格面板。
 */
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from '#imports'
import SearchField from '../ui/SearchField.vue'
import {
  ADMIN_ICON_CATALOG,
  ADMIN_ICON_CATEGORIES,
  type AdminIconCategoryKey,
  type AdminIconEntry
} from '../../config/adminIconCatalog'
import { useReducedMotion } from '../../composables/ui/useReducedMotion'
import { UI_TRANSITION_MS } from '../../utils/uiMotion'

const props = withDefaults(defineProps<{
  modelValue: string
  label: string
  /** 未配置自定义图标时预览格展示的默认回退图标 */
  fallbackIcon?: string
  disabled?: boolean
  testId?: string
}>(), {
  fallbackIcon: 'i-lucide-folder',
  disabled: false,
  testId: 'admin-icon-picker'
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const { t, locale } = useI18n()
const reducedMotion = useReducedMotion()
const triggerRef = ref<HTMLElement | null>(null)
const panelOpen = ref(false)
const keyword = ref('')
const activeCategory = ref<'ALL' | AdminIconCategoryKey>('ALL')

const isZh = computed(() => locale.value.startsWith('zh'))

const selectedEntry = computed<AdminIconEntry | null>(() => {
  const current = props.modelValue.trim()
  if (!current) return null
  return ADMIN_ICON_CATALOG.find(entry => entry.name === current) ?? null
})

const displayLabel = computed(() => {
  const current = props.modelValue.trim()
  if (!current) return t('admin.iconPicker.noneSelected')
  if (selectedEntry.value) {
    return isZh.value ? selectedEntry.value.labelZh : selectedEntry.value.labelEn
  }
  return current
})

const filteredIcons = computed<readonly AdminIconEntry[]>(() => {
  const q = keyword.value.trim().toLowerCase()
  return ADMIN_ICON_CATALOG.filter((entry) => {
    if (activeCategory.value !== 'ALL' && entry.category !== activeCategory.value) {
      return false
    }
    if (!q) return true
    return (
      entry.name.toLowerCase().includes(q)
      || entry.labelZh.toLowerCase().includes(q)
      || entry.labelEn.toLowerCase().includes(q)
      || entry.keywords.toLowerCase().includes(q)
    )
  })
})

watch(() => props.disabled, (isDisabled) => {
  if (isDisabled) panelOpen.value = false
})

function entryTitle(entry: AdminIconEntry): string {
  return isZh.value ? entry.labelZh : entry.labelEn
}

function togglePanel() {
  if (props.disabled) return
  panelOpen.value = !panelOpen.value
  if (panelOpen.value) {
    keyword.value = ''
    activeCategory.value = 'ALL'
  }
}

function pickIcon(iconName: string) {
  if (props.disabled) return
  emit('update:modelValue', iconName)
  panelOpen.value = false
  void nextTick(() => triggerRef.value?.focus({ preventScroll: true }))
}

function clearIcon() {
  if (props.disabled) return
  emit('update:modelValue', '')
}
</script>

<template>
  <div class="admin-icon-picker" :data-testid="testId">
    <span class="ui-dialog-field-label">{{ label }}</span>

    <div class="admin-icon-picker__bar">
      <div
        class="admin-icon-picker__preview"
        :class="modelValue.trim()
          ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'
          : 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)]'"
      >
        <UIcon :name="modelValue.trim() || fallbackIcon" class="size-5" />
      </div>

      <div class="min-w-0 flex-1">
        <p class="truncate text-sm font-medium text-[var(--md-sys-color-on-surface)]" :data-testid="`${testId}-label`">
          {{ displayLabel }}
        </p>
        <p v-if="modelValue.trim()" class="truncate font-mono text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
          {{ modelValue.trim() }}
        </p>
      </div>

      <div class="flex shrink-0 items-center gap-1">
        <md-text-button
          v-if="modelValue.trim()"
          type="button"
          class="admin-icon-picker__compact-btn"
          :disabled="disabled || undefined"
          :data-testid="`${testId}-clear`"
          @click="clearIcon"
        >
          {{ t('admin.iconPicker.clear') }}
        </md-text-button>
        <md-filled-tonal-button
          ref="triggerRef"
          type="button"
          class="admin-icon-picker__compact-tonal"
          :disabled="disabled || undefined"
          :data-testid="`${testId}-trigger`"
          @click="togglePanel"
        >
          <UIcon slot="icon" :name="panelOpen ? 'i-lucide-chevron-up' : 'i-lucide-grid-2x2'" class="size-4" />
          {{ t(panelOpen ? 'admin.iconPicker.collapse' : 'admin.iconPicker.choose') }}
        </md-filled-tonal-button>
      </div>
    </div>

    <Transition name="ui-expand" :duration="reducedMotion ? UI_TRANSITION_MS.reduced : UI_TRANSITION_MS.expand">
      <div v-if="panelOpen" class="admin-icon-picker__panel" :data-testid="`${testId}-panel`">
        <SearchField
          :model-value="keyword"
          :placeholder="t('admin.iconPicker.searchPlaceholder')"
          :test-id="`${testId}-search`"
          class="!max-w-none w-full"
          @update:model-value="keyword = $event"
        />

        <md-chip-set
          v-if="!keyword.trim()"
          class="admin-icon-picker__categories"
          :aria-label="t('admin.iconPicker.categoriesLabel')"
        >
          <md-filter-chip
            :label="t('admin.iconPicker.categories.all')"
            :selected="activeCategory === 'ALL' || undefined"
            :data-testid="`${testId}-cat-ALL`"
            @click="activeCategory = 'ALL'"
          />
          <md-filter-chip
            v-for="cat in ADMIN_ICON_CATEGORIES"
            :key="cat"
            :label="t(`admin.iconPicker.categories.${cat}`)"
            :selected="activeCategory === cat || undefined"
            :data-testid="`${testId}-cat-${cat}`"
            @click="activeCategory = cat"
          />
        </md-chip-set>

        <p
          v-if="!filteredIcons.length"
          :data-testid="`${testId}-empty`"
          class="py-6 text-center text-xs text-[var(--md-sys-color-on-surface-variant)]"
        >
          {{ t('admin.iconPicker.empty') }}
        </p>

        <div v-else class="admin-icon-picker__grid" :data-testid="`${testId}-grid`">
          <template v-for="entry in filteredIcons" :key="entry.name">
            <md-filled-icon-button
              v-if="modelValue.trim() === entry.name"
              type="button"
              class="admin-icon-picker__tile"
              :title="entryTitle(entry)"
              :aria-label="entryTitle(entry)"
              :data-testid="`${testId}-option-${entry.name}`"
              @click="pickIcon(entry.name)"
            >
              <UIcon :name="entry.name" class="size-4.5" />
            </md-filled-icon-button>
            <md-icon-button
              v-else
              type="button"
              class="admin-icon-picker__tile"
              :title="entryTitle(entry)"
              :aria-label="entryTitle(entry)"
              :data-testid="`${testId}-option-${entry.name}`"
              @click="pickIcon(entry.name)"
            >
              <UIcon :name="entry.name" class="size-4.5" />
            </md-icon-button>
          </template>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.admin-icon-picker {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.admin-icon-picker__bar {
  display: flex;
  align-items: center;
  gap: 12px;
  border-radius: 14px;
  background: var(--md-sys-color-surface-container);
  padding: 8px 10px;
}

.admin-icon-picker__preview {
  display: grid;
  width: 38px;
  height: 38px;
  flex-shrink: 0;
  place-items: center;
  border-radius: 10px;
  transition: background-color 150ms ease, color 150ms ease;
}

.admin-icon-picker__compact-tonal {
  --md-filled-tonal-button-container-height: 34px;
  --md-filled-tonal-button-leading-space: 12px;
  --md-filled-tonal-button-trailing-space: 14px;
  --md-filled-tonal-button-with-leading-icon-leading-space: 10px;
  --md-filled-tonal-button-with-leading-icon-trailing-space: 14px;
}

.admin-icon-picker__compact-btn {
  --md-text-button-container-height: 34px;
  --md-text-button-leading-space: 10px;
  --md-text-button-trailing-space: 10px;
}

.admin-icon-picker__panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 2px;
  border-radius: 16px;
  background: var(--md-sys-color-surface-container);
  padding: 12px;
}

.admin-icon-picker__categories {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  --md-filter-chip-container-height: 28px;
  --md-filter-chip-label-text-size: 12px;
}

.admin-icon-picker__grid {
  display: grid;
  max-height: 12.5rem;
  grid-template-columns: repeat(auto-fill, minmax(38px, 1fr));
  gap: 4px;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding-right: 2px;
}

.admin-icon-picker__tile {
  --md-icon-button-state-layer-width: 38px;
  --md-icon-button-state-layer-height: 38px;
  --md-filled-icon-button-container-width: 38px;
  --md-filled-icon-button-container-height: 38px;
  --md-filled-icon-button-container-color: var(--md-sys-color-primary);
  --md-filled-icon-button-icon-color: var(--md-sys-color-on-primary);
  width: 38px;
  height: 38px;
  margin-inline: auto;
}
</style>
