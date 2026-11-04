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
        <div class="mt-4 flex justify-end gap-2">
          <button
            type="button"
            class="h-9 rounded-full px-4 text-sm text-slate-500 transition-colors hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            @click="emit('close')"
          >
            {{ t('report.cancel') }}
          </button>
          <button
            type="button"
            data-testid="forum-confirm-submit"
            :disabled="submitting || confirmDisabled"
            :class="[
              'h-9 rounded-full px-4 text-sm font-medium text-white transition-colors disabled:opacity-60',
              tone === 'primary' ? 'bg-blue-600 hover:bg-blue-700' : 'bg-red-600 hover:bg-red-700'
            ]"
            @click="emit('confirm')"
          >
            {{ t('forum.confirmOk') }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
