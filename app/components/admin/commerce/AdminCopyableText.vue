<script setup lang="ts">
/**
 * 一串要拿去别处查的编号（通道流水号、支付单号、订单号），旁边带一个复制按钮。
 *
 * <p>核对退款要到支付通道后台按通道流水号查：手抄二三十位的流水号必然抄错，所以凡是要拿出去查的号都给复制。
 * 没有值时显示破折号，不给按钮。</p>
 */
import { useI18n } from '#imports'
import { useFeedback } from '../../../composables/ui/useFeedback'

const props = defineProps<{
  value: string | null | undefined
  /** 这串号是什么（「通道流水号」），用于按钮的读屏名与复制成功的提示。 */
  label: string
  testId?: string
}>()

const { t } = useI18n()
const feedback = useFeedback()

async function copy() {
  if (!props.value) return
  try {
    await navigator.clipboard.writeText(props.value)
    feedback.success(t('admin.commerce.copied', { label: props.label }))
  } catch {
    feedback.error(t('admin.commerce.copyFailed'))
  }
}
</script>

<template>
  <span v-if="value" class="inline-flex min-w-0 items-center gap-0.5" :data-testid="testId">
    <code class="min-w-0 break-all font-mono text-xs text-[var(--md-sys-color-on-surface)]">{{ value }}</code>
    <md-icon-button
      class="copyable-text__button shrink-0"
      type="button"
      :data-testid="testId ? `${testId}-copy` : undefined"
      :aria-label="t('admin.commerce.copy', { label })"
      :title="t('admin.commerce.copy', { label })"
      @click="copy"
    >
      <UIcon name="i-lucide-copy" />
    </md-icon-button>
  </span>
  <span v-else class="text-xs text-[var(--md-sys-color-on-surface-variant)]" :data-testid="testId">—</span>
</template>

<style scoped>
.copyable-text__button {
  --md-icon-button-icon-size: 16px;
  --md-icon-button-state-layer-height: 28px;
  --md-icon-button-state-layer-width: 28px;
  width: 28px;
  height: 28px;
}
</style>
