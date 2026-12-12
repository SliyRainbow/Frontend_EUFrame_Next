<script setup lang="ts">
/**
 * 表单有未保存的修改时拦住离开：站内跳转先弹确认，关闭或刷新标签页交给浏览器自带的提示（那条文案页面无法定制）。
 *
 * 只拦离开当前路由记录的跳转；同一页面只换参数（如 /creator/1 → /creator/2）不经过这里。
 */
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { onBeforeRouteLeave, useI18n } from '#imports'
import ModalDialog from './ModalDialog.vue'

const props = defineProps<{ dirty: boolean }>()

const { t } = useI18n()
const open = ref(false)
let settle: ((leave: boolean) => void) | null = null

function answer(leave: boolean) {
  open.value = false
  settle?.(leave)
  settle = null
}

onBeforeRouteLeave(() => {
  if (!props.dirty) return true
  // 上一次询问还没答又来了一次跳转：旧的那次按「留下」收掉，只保留最新的
  settle?.(false)
  open.value = true
  return new Promise<boolean>((resolve) => { settle = resolve })
})

function warnBeforeUnload(event: BeforeUnloadEvent) {
  if (props.dirty) event.preventDefault()
}

onMounted(() => window.addEventListener('beforeunload', warnBeforeUnload))
onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', warnBeforeUnload)
  answer(false)
})
</script>

<template>
  <ModalDialog :open="open" data-testid="unsaved-changes-dialog" icon="i-lucide-triangle-alert" :title="t('common.unsavedChanges.title')" @close="answer(false)">
    <p class="ui-dialog-lead">{{ t('common.unsavedChanges.message') }}</p>
    <template #actions>
      <button type="button" data-testid="unsaved-changes-leave" class="ui-dialog-btn ui-dialog-btn--text" @click="answer(true)">{{ t('common.unsavedChanges.leave') }}</button>
      <button type="button" data-testid="unsaved-changes-stay" class="ui-dialog-btn ui-dialog-btn--primary" @click="answer(false)">{{ t('common.unsavedChanges.stay') }}</button>
    </template>
  </ModalDialog>
</template>
