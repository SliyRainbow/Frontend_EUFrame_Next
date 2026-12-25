<script setup lang="ts">
/**
 * 邮件设置页底部的「发送测试邮件」：用已保存的设置真的发一封，发不出去时说明卡在哪一步、附上服务器原话。
 * 表单有未保存的修改时不让测：测的会是旧设置，结果只会误导。
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { ApiError } from '../../../services/http'
import { sendAdminTestMail, type MailTestResult } from '../../../features/system/api/admin'

const PANEL = 'admin.system.mailTest'
const ADDRESS = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const props = withDefaults(defineProps<{
  /** 缺省收件地址：发件邮箱自己，收到就说明设置可用 */
  defaultRecipient?: string
  /** 表单里还有没保存的修改 */
  dirty?: boolean
}>(), { defaultRecipient: '', dirty: false })

const { t } = useI18n()
const feedback = useFeedback()
const recipient = ref(props.defaultRecipient)
const busy = ref(false)
const result = ref<(MailTestResult & { recipient: string }) | null>(null)
const { sessionKey } = useAuthSession()
const requests = useRequestScope(sessionKey)
watch(sessionKey, () => { recipient.value = ''; result.value = null; busy.value = false }, { flush: 'sync' })

watch(() => props.defaultRecipient, (next, previous) => {
  // 还没动过收件地址时跟着发件邮箱走
  if (!recipient.value || recipient.value === previous) recipient.value = next
})

const valid = computed(() => ADDRESS.test(recipient.value.trim()))

function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}

async function send() {
  const to = recipient.value.trim()
  if (!valid.value || busy.value || props.dirty) return
  const request = requests.begin()
  busy.value = true
  result.value = null
  try {
    const response = await sendAdminTestMail(to, { signal: request.signal })
    if (request.current()) result.value = { ...response, recipient: to }
  } catch (error) {
    if (!request.current()) return
    if (error instanceof ApiError) error.silent = true
    feedback.error(error instanceof Error ? error : t('admin.common.operationFailed'))
  } finally {
    if (request.current()) busy.value = false
    request.finish()
  }
}
</script>

<!-- Material Web components use native named slots; Vue's deprecated slot-attribute rule only targets Vue components. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <section data-testid="mail-test-panel" class="admin-surface-card space-y-3 p-5 sm:p-6">
    <div>
      <h3 class="m-0 flex items-center gap-2 text-base font-bold text-[var(--md-sys-color-on-surface)]">
        <UIcon name="i-lucide-send" class="size-5 text-[var(--md-sys-color-primary)]" />
        {{ t(`${PANEL}.title`) }}
      </h3>
      <p class="m-0 mt-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PANEL}.description`) }}</p>
    </div>
    <form class="flex flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:items-start" @submit.prevent="send">
      <md-outlined-text-field
        class="w-full sm:min-w-[16rem] sm:flex-1" data-testid="mail-test-recipient" type="email" :label="t(`${PANEL}.recipient`)"
        :value="recipient" @input="recipient = valueFromEvent($event)"
      />
      <md-filled-tonal-button type="submit" data-testid="mail-test-send" :disabled="busy || dirty || !valid || undefined">
        <UIcon slot="icon" :name="busy ? 'i-lucide-loader-2' : 'i-lucide-send'" :class="busy ? 'animate-spin' : ''" />
        {{ busy ? t(`${PANEL}.sending`) : t(`${PANEL}.send`) }}
      </md-filled-tonal-button>
    </form>
    <p v-if="dirty" data-testid="mail-test-dirty" class="m-0 text-xs font-medium text-[var(--md-custom-color-on-warning-container)]">{{ t(`${PANEL}.saveFirst`) }}</p>

    <div
      v-if="result" role="status" data-testid="mail-test-result" :data-delivered="String(result.delivered)"
      :class="[
        'rounded-xl px-4 py-3 text-sm',
        result.delivered
          ? 'bg-[var(--md-custom-color-success-container)] text-[var(--md-custom-color-on-success-container)]'
          : 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]'
      ]"
    >
      <p v-if="result.delivered" class="m-0 font-semibold">{{ t(`${PANEL}.delivered`, { recipient: result.recipient }) }}</p>
      <template v-else>
        <p class="m-0 font-semibold">{{ t(`${PANEL}.failure.${result.failure ?? 'OTHER'}`) }}</p>
        <p v-if="result.detail" class="m-0 mt-1 break-all font-mono text-xs">{{ t(`${PANEL}.detail`, { detail: result.detail }) }}</p>
      </template>
    </div>
  </section>
</template>
