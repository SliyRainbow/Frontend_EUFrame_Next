<script setup lang="ts">
/**
 * 站内通用举报弹窗：原因单选（与后端白名单一致）+ 选填补充说明。
 * 作品、帖子、回复、评论、用户共用；调用方只负责拿到 payload 后带上 targetType 提交。
 */
import { ref, watch } from 'vue'
import { useI18n } from '#imports'
import { REPORT_REASONS, type ReportReason } from '../../features/moderation/api/reports'

const props = defineProps<{
  open: boolean
  submitting?: boolean
  /** 被举报对象的一句话说明，让用户确认举报的是哪一条；缺省则不显示。 */
  targetLabel?: string
}>()

const emit = defineEmits<{
  (e: 'submit', payload: { reason: ReportReason, detail: string }): void
  (e: 'close'): void
}>()

const { t } = useI18n()
const reason = ref<ReportReason>('SPAM')
const detail = ref('')

// 每次重新打开都回到默认选项，避免残留上一次的输入
watch(() => props.open, (open) => {
  if (open) {
    reason.value = 'SPAM'
    detail.value = ''
  }
})
</script>

<template>
  <Teleport to="body">
    <!-- 遮罩与 ModalDialog 一致：z-[60]（Nuxt 服务端渲染把 Teleport to="body" 放在 #__nuxt 前面，同为 z-50 时侧栏会压在遮罩上）；
         用黑色（主题把 slate-950 映射成 on-surface，暗色下会变成一层浅色蒙层） -->
    <div
      v-if="open"
      data-testid="report-dialog"
      class="fixed inset-0 z-[60] grid place-items-center bg-black/40 p-4"
      @click.self="emit('close')"
    >
      <div class="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl dark:bg-slate-900">
        <h2 class="text-base font-bold text-slate-900 dark:text-slate-100">{{ t('report.title') }}</h2>
        <p v-if="targetLabel" class="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">{{ targetLabel }}</p>

        <p class="mt-3 text-xs font-semibold text-slate-500 dark:text-slate-400">{{ t('report.reasonLabel') }}</p>
        <div class="mt-1.5 flex flex-wrap gap-1.5">
          <button
            v-for="key in REPORT_REASONS"
            :key="key"
            type="button"
            :data-testid="`report-reason-${key}`"
            :class="[
              'rounded-full px-3 py-1.5 text-xs transition-colors',
              reason === key
                ? 'bg-blue-600 font-semibold text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
            ]"
            @click="reason = key"
          >
            {{ t(`report.reasons.${key}`) }}
          </button>
        </div>

        <textarea
          v-model="detail"
          data-testid="report-detail"
          rows="3"
          maxlength="500"
          :placeholder="t('report.detailPlaceholder')"
          class="mt-3 w-full resize-none rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-700 outline-none ring-1 ring-transparent focus:ring-blue-200 dark:bg-slate-950 dark:text-slate-100 dark:focus:ring-blue-800"
        />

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
            data-testid="report-submit"
            :disabled="submitting"
            class="h-9 rounded-full bg-blue-600 px-4 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-60 dark:bg-blue-500"
            @click="emit('submit', { reason, detail: detail.trim() })"
          >
            {{ t('report.submit') }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
