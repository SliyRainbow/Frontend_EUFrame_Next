<script setup lang="ts">
/**
 * 轻量确认弹窗：删帖/删回复、版主处置（填理由、选目标版块）共用这一个外壳。
 * 默认插槽放补充输入；不传插槽就是纯文案的二次确认。
 */
import { useI18n } from '#imports'

withDefaults(defineProps<{
  open: boolean
  message: string
  submitting?: boolean
  /** 确认按钮语气：danger 红（默认，多数是不可逆动作）、primary 蓝（仅改归属这类可回退的） */
  tone?: 'danger' | 'primary'
  confirmDisabled?: boolean
  testId?: string
}>(), { tone: 'danger', testId: 'forum-confirm-dialog' })

const emit = defineEmits<{
  (e: 'confirm'): void
  (e: 'close'): void
}>()

const { t } = useI18n()
</script>

<template>
  <Teleport to="body">
    <!-- 遮罩与 ModalDialog 一致：z-[60]（Nuxt 服务端渲染把 Teleport to="body" 放在 #__nuxt 前面，同为 z-50 时侧栏会压在遮罩上）；
         用黑色（主题把 slate-950 映射成 on-surface，暗色下会变成一层浅色蒙层） -->
    <div
      v-if="open"
      :data-testid="testId"
      class="fixed inset-0 z-[60] grid place-items-center bg-black/40 p-4"
      @click.self="emit('close')"
    >
      <div class="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl dark:bg-slate-900">
        <p class="text-sm text-slate-700 dark:text-slate-200">{{ message }}</p>
        <div v-if="$slots.default" class="mt-3">
          <slot />
        </div>
        <div class="mt-4 flex items-center justify-end gap-2">
          <md-text-button type="button" class="dialog-button" @click="emit('close')">
            {{ t('report.cancel') }}
          </md-text-button>
          <md-filled-button
            type="button"
            class="dialog-button"
            :class="{ 'dialog-button--danger': tone !== 'primary' }"
            data-testid="forum-confirm-submit"
            :disabled="submitting || confirmDisabled"
            @click="emit('confirm')"
          >
            {{ t('forum.confirmOk') }}
          </md-filled-button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
/* 弹窗按钮沿用原来的 36px 高度，避免 MD3 默认 40px 把底部操作区撑高 */
.dialog-button {
  --md-filled-button-container-height: 2.25rem;
  --md-text-button-container-height: 2.25rem;
}

/* 危险操作用 error 容器，普通确认走 primary */
.dialog-button--danger {
  --md-filled-button-container-color: var(--md-sys-color-error);
  --md-filled-button-label-text-color: var(--md-sys-color-on-error);
  --md-filled-button-hover-label-text-color: var(--md-sys-color-on-error);
  --md-filled-button-focus-label-text-color: var(--md-sys-color-on-error);
  --md-filled-button-pressed-label-text-color: var(--md-sys-color-on-error);
}
</style>
