<script setup lang="ts">
/**
 * 兴趣引导的选项：新用户第一次进首页时从这些里挑几个感兴趣的。顺序即展示顺序。
 *
 * 只负责排序与移除，发出改好的整份列表；保存（整份替换）由调用方负责。
 * 加入选项在下方标签表格的每一行上做——选项本来就是从标签里挑的。
 */
import { useI18n } from '#imports'
import type { ContentTagRef } from '../../../features/content/model/content-tag'
import { MAX_INTEREST_OPTIONS } from '../../../features/recommendation/api/interest-option-admin'

const props = defineProps<{
  options: ContentTagRef[]
  saving: boolean
}>()

const emit = defineEmits<{
  change: [options: ContentTagRef[]]
}>()

const { t } = useI18n()

function move(index: number, offset: -1 | 1) {
  const target = index + offset
  if (target < 0 || target >= props.options.length) return
  const next = [...props.options]
  const [moved] = next.splice(index, 1)
  next.splice(target, 0, moved!)
  emit('change', next)
}

function remove(index: number) {
  emit('change', props.options.filter((_, position) => position !== index))
}
</script>

<template>
  <section
    data-testid="admin-interest-options"
    class="rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)] px-4 py-4 sm:px-5"
  >
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <h2 class="text-base font-semibold text-[var(--md-sys-color-on-surface)]">{{ t('admin.contentTags.options.title') }}</h2>
      <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('admin.contentTags.options.count', { count: options.length, max: MAX_INTEREST_OPTIONS }) }}
      </span>
    </div>
    <p class="mt-1 text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">{{ t('admin.contentTags.options.hint') }}</p>

    <p v-if="options.length === 0" class="mt-3 text-sm text-[var(--md-sys-color-on-surface-variant)]">
      {{ t('admin.contentTags.options.empty') }}
    </p>
    <ol v-else class="mt-3 flex flex-wrap gap-2">
      <li
        v-for="(option, index) in options"
        :key="option.id"
        :data-testid="`admin-interest-option-${option.id}`"
        class="option-pill"
      >
        <md-icon-button
          type="button"
          class="option-pill__action"
          :aria-label="t('admin.contentTags.options.moveEarlier', { name: option.name })"
          :disabled="saving || index === 0 || undefined"
          @click="move(index, -1)"
        >
          <UIcon name="i-lucide-chevron-left" class="size-3.5" />
        </md-icon-button>
        <span class="px-1 text-sm text-[var(--md-sys-color-on-surface)]">{{ option.name }}</span>
        <md-icon-button
          type="button"
          class="option-pill__action"
          :aria-label="t('admin.contentTags.options.moveLater', { name: option.name })"
          :disabled="saving || index === options.length - 1 || undefined"
          @click="move(index, 1)"
        >
          <UIcon name="i-lucide-chevron-right" class="size-3.5" />
        </md-icon-button>
        <md-icon-button
          type="button"
          class="option-pill__action option-pill__action--remove"
          :data-testid="`admin-interest-option-remove-${option.id}`"
          :aria-label="t('admin.contentTags.options.remove', { name: option.name })"
          :disabled="saving || undefined"
          @click="remove(index)"
        >
          <UIcon name="i-lucide-x" class="size-3.5" />
        </md-icon-button>
      </li>
    </ol>
  </section>
</template>

<style scoped>
.option-pill {
  display: inline-flex;
  height: 2rem;
  align-items: center;
  gap: 0.125rem;
  border: 1px solid var(--md-sys-color-outline-variant);
  border-radius: var(--md-sys-shape-full);
  padding: 0 0.25rem;
}
/* 胶囊里的三个小按钮：默认 40px 的点击区太大，收成 24px */
.option-pill__action {
  width: 1.5rem;
  height: 1.5rem;
  --md-icon-button-state-layer-width: 1.5rem;
  --md-icon-button-state-layer-height: 1.5rem;
  --md-icon-button-icon-size: 0.875rem;
}
.option-pill__action--remove {
  --md-icon-button-hover-icon-color: var(--md-sys-color-error);
  --md-icon-button-hover-state-layer-color: var(--md-sys-color-error);
}
</style>
