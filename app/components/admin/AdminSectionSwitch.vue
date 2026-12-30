<script setup lang="ts">
/**
 * 管理后台一级功能域分段切换器（M3 Segmented Pill Switch）。
 *
 * 用于页面级子工作区切换（如「审核中心」的四类待审队列、「精选编排」的内容分区 vs 社区讨论、
 * 「论坛管理」的帖子/版块/版块分类），与表内状态筛选的 `AdminListToolbar` 下划线 Tabs 形成清晰视觉层级，
 * 彻底消除双层同款下划线 Tab 叠罗汉问题。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import { useTablist } from '../../composables/ui/useTablist'

export interface AdminSwitchOption {
  key: string
  label: string
  icon?: string
  badge?: number
  testId?: string
}

const props = withDefaults(defineProps<{
  options: AdminSwitchOption[]
  modelValue: string
  ariaLabel?: string
  idPrefix?: string
  /** `'single'` 仅激活项挂载面板，`'multi'` 所有面板同时挂载（如 `v-show`） */
  panelMode?: 'single' | 'multi'
  testId?: string
}>(), {
  ariaLabel: undefined,
  idPrefix: undefined,
  panelMode: 'single',
  testId: 'admin-section-switch'
})

const emit = defineEmits<{
  'update:modelValue': [key: string]
}>()

const { t } = useI18n()

const resolvedAriaLabel = computed(() => props.ariaLabel?.trim() || t('admin.common.sectionSwitch'))

const {
  tablistRef,
  tabId,
  panelId,
  tablistAttrs,
  tabAttrs,
  panelAttrs,
  onKeydown
} = useTablist<string>({
  keys: () => props.options.map(option => option.key),
  activeKey: () => props.modelValue,
  onSelect: (key) => {
    if (key !== props.modelValue) {
      emit('update:modelValue', key)
    }
  },
  idPrefix: () => props.idPrefix,
  isPanelMounted: key => (props.panelMode === 'multi' ? true : key === props.modelValue)
})

defineExpose({
  tabId,
  panelId,
  panelAttrs
})

function formatBadge(value: number | undefined): string {
  if (!value || value <= 0) return ''
  return value > 99 ? '99+' : String(value)
}
</script>

<!-- Material Web components expose native named slots. -->
<template>
  <div
    ref="tablistRef"
    v-bind="tablistAttrs"
    :aria-label="resolvedAriaLabel"
    :data-testid="testId"
    class="admin-section-switch inline-flex max-w-full flex-nowrap items-center gap-1 overflow-x-auto overscroll-x-contain rounded-2xl bg-[var(--md-sys-color-surface-container-low)] p-1 [scrollbar-width:none] sm:flex-wrap"
    @keydown="onKeydown"
  >
    <template v-for="option in options" :key="option.key">
      <md-filled-tonal-button
        v-if="option.key === modelValue"
        type="button"
        v-bind="tabAttrs(option.key)"
        class="admin-section-switch__btn admin-section-switch__btn--active"
        :data-testid="option.testId ?? `${testId}-${option.key}`"
        @click="emit('update:modelValue', option.key)"
      >
        <UIcon v-if="option.icon" slot="icon" :name="option.icon" class="size-4" />
        <span class="inline-flex items-center gap-1.5">
          <span>{{ option.label }}</span>
          <span
            v-if="formatBadge(option.badge)"
            class="inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-[var(--md-sys-color-primary)] px-1.5 text-[11px] font-bold leading-none text-[var(--md-sys-color-on-primary)] tabular-nums"
          >
            {{ formatBadge(option.badge) }}
          </span>
        </span>
      </md-filled-tonal-button>
      <md-text-button
        v-else
        type="button"
        v-bind="tabAttrs(option.key)"
        class="admin-section-switch__btn"
        :data-testid="option.testId ?? `${testId}-${option.key}`"
        @click="emit('update:modelValue', option.key)"
      >
        <UIcon v-if="option.icon" slot="icon" :name="option.icon" class="size-4" />
        <span class="inline-flex items-center gap-1.5">
          <span>{{ option.label }}</span>
          <span
            v-if="formatBadge(option.badge)"
            class="inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-[var(--md-sys-color-error-container)] px-1.5 text-[11px] font-bold leading-none text-[var(--md-sys-color-on-error-container)] tabular-nums"
          >
            {{ formatBadge(option.badge) }}
          </span>
        </span>
      </md-text-button>
    </template>
  </div>
</template>

<style scoped>
.admin-section-switch__btn {
  --md-filled-tonal-button-container-height: 36px;
  --md-filled-tonal-button-container-shape: 12px;
  --md-filled-tonal-button-leading-space: 14px;
  --md-filled-tonal-button-trailing-space: 14px;
  --md-filled-tonal-button-with-leading-icon-leading-space: 12px;
  --md-filled-tonal-button-with-leading-icon-trailing-space: 14px;
  --md-text-button-container-height: 36px;
  --md-text-button-container-shape: 12px;
  --md-text-button-leading-space: 14px;
  --md-text-button-trailing-space: 14px;
  --md-text-button-with-leading-icon-leading-space: 12px;
  --md-text-button-with-leading-icon-trailing-space: 14px;
  --md-text-button-label-text-color: var(--md-sys-color-on-surface-variant);
}
</style>
