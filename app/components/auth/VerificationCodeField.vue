<script setup lang="ts">
/**
 * 邮件验证码输入框 + 获取按钮。倒计时里按钮不可点，与后端「同一邮箱一分钟一次」的限流对齐；
 * 只收数字、最多 6 位，手机上弹数字键盘，浏览器能从短信 / 邮件里自动填码。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'

const props = withDefaults(defineProps<{
  modelValue: string
  /** 距离能再次获取还有几秒；0 表示现在就能获取 */
  remaining: number
  sending: boolean
  disabled?: boolean
  testId?: string
  invalid?: boolean
  describedBy?: string
}>(), { disabled: false, testId: 'verification-code', invalid: false, describedBy: undefined })

const emit = defineEmits<{ 'update:modelValue': [value: string], 'send': [] }>()

const { t } = useI18n()

const buttonLabel = computed(() => {
  if (props.sending) return t('auth.code.sending')
  if (props.remaining > 0) return t('auth.code.resendIn', { seconds: props.remaining })
  return t('auth.code.send')
})

function onInput(event: Event) {
  const input = event.target as HTMLInputElement
  const digits = input.value.replace(/\D/g, '').slice(0, 6)
  if (digits !== input.value) input.value = digits
  emit('update:modelValue', digits)
}
</script>

<template>
  <div class="flex gap-2">
    <label class="auth-field-shell grid h-12 min-w-0 flex-1 grid-cols-[3rem_minmax(0,1fr)] items-center rounded-[12px] border border-transparent bg-slate-50 text-slate-500 transition duration-200 focus-within:border-blue-200 focus-within:bg-white focus-within:ring-4 focus-within:ring-blue-500/10 dark:bg-slate-950 dark:text-slate-400 dark:focus-within:border-blue-800 dark:focus-within:bg-slate-900">
      <span class="grid place-items-center">
        <UIcon name="i-lucide-key-round" class="size-5" aria-hidden="true" />
      </span>
      <input
        :value="modelValue" :data-testid="`${testId}-input`" type="text" inputmode="numeric" autocomplete="one-time-code"
        maxlength="6" :aria-label="t('auth.code.label')" :placeholder="t('auth.code.placeholder')"
        :aria-invalid="invalid ? 'true' : undefined"
        :aria-describedby="describedBy || undefined"
        class="auth-field-input h-full w-full bg-transparent text-sm tracking-[0.2em] text-slate-900 outline-none placeholder:tracking-normal placeholder:text-slate-400 dark:text-slate-100"
        @input="onInput"
      >
    </label>
    <button
      type="button" :data-testid="`${testId}-send`" :disabled="disabled || sending || remaining > 0"
      class="h-12 shrink-0 rounded-[12px] bg-blue-50 px-4 text-sm font-semibold text-blue-600 transition duration-200 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-blue-950/40 dark:text-blue-300"
      @click="emit('send')"
    >
      {{ buttonLabel }}
    </button>
  </div>
</template>
