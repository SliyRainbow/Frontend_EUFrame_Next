<script setup lang="ts">
/**
 * 认证与账号表单通用的图标前缀输入框外壳。
 * 强制提供可读 label 并通过 for/id 与内部控件建立程序化关联，装饰图标标为 aria-hidden="true"，
 * 可选提供带动态 aria-label 与 aria-pressed 的密码可见性切换按钮。
 */
import { computed, ref, useId } from 'vue'
import { useI18n } from '#imports'
import UIcon from '../ui/UIcon.vue'

const props = withDefaults(defineProps<{
  label: string
  icon: string
  id?: string
  variant?: 'auth' | 'dialog'
  passwordToggle?: boolean
  reserveTrailingSpace?: boolean
}>(), {
  id: '',
  variant: 'auth',
  passwordToggle: false,
  reserveTrailingSpace: false
})

const { t } = useI18n()
const generatedId = useId()
const fieldId = computed(() => props.id || generatedId)
const passwordVisible = ref(false)
const hasTrailing = computed(() => props.passwordToggle || props.reserveTrailingSpace)
const inputType = computed(() => (passwordVisible.value ? 'text' : 'password'))
const shellClass = computed(() => {
  if (props.variant === 'dialog') {
    return [
      'ui-dialog-field ui-dialog-field--with-icon',
      hasTrailing.value && 'ui-dialog-field--with-trailing'
    ]
  }
  return [
    'auth-field-shell grid h-12 items-center rounded-[12px] border border-transparent bg-slate-50 text-slate-500 transition duration-200 focus-within:border-blue-200 focus-within:bg-white focus-within:ring-4 focus-within:ring-blue-500/10 dark:bg-slate-950 dark:text-slate-400 dark:focus-within:border-blue-800 dark:focus-within:bg-slate-900',
    hasTrailing.value ? 'grid-cols-[3rem_minmax(0,1fr)_2.5rem]' : 'grid-cols-[3rem_minmax(0,1fr)]'
  ]
})
</script>

<template>
  <div :class="shellClass">
    <label
      :for="fieldId"
      :class="variant === 'dialog' ? 'ui-dialog-field__icon' : 'grid place-items-center'"
    >
      <UIcon :name="icon" class="size-5" aria-hidden="true" />
      <span class="sr-only">{{ label }}</span>
    </label>
    <slot :id="fieldId" :input-type="inputType" :password-visible="passwordVisible" />
    <button
      v-if="passwordToggle"
      type="button"
      :aria-label="passwordVisible ? t('account.security.hidePassword') : t('account.security.showPassword')"
      :aria-pressed="passwordVisible"
      class="grid size-9 place-items-center rounded-[10px] text-slate-400 transition hover:bg-white hover:text-blue-600 dark:hover:bg-slate-900"
      @click="passwordVisible = !passwordVisible"
    >
      <UIcon :name="passwordVisible ? 'i-lucide-eye-off' : 'i-lucide-eye'" class="size-5" aria-hidden="true" />
    </button>
    <span v-else-if="reserveTrailingSpace" aria-hidden="true" />
  </div>
</template>
