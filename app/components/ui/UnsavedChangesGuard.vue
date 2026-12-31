<script setup lang="ts">
/**
 * 表单有未保存修改时的路由离开与参数切换守卫：
 * - 站内离开当前路由（`onBeforeRouteLeave`）或切换动态段参数（`onBeforeRouteUpdate`，如 `/admin/system/site` -> `/admin/system/mail`）先弹确认；
 * - 关闭或刷新浏览器标签页交由原生 `beforeunload` 提示。
 */
import { onBeforeUnmount, ref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useI18n } from '#imports'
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

function confirmNavigation() {
  if (!props.dirty) return true
  settle?.(false)
  open.value = true
  return new Promise<boolean>((resolve) => { settle = resolve })
}

onBeforeRouteLeave(confirmNavigation)
onBeforeRouteUpdate((to, from) => {
  if (to.path === from.path && to.query.type === from.query.type) return true
  return confirmNavigation()
})

function warnBeforeUnload(event: BeforeUnloadEvent) {
  if (props.dirty) event.preventDefault()
}

let unloadBound = false
function syncUnloadGuard(dirty: boolean) {
  if (typeof window === 'undefined') return
  if (dirty && !unloadBound) {
    window.addEventListener('beforeunload', warnBeforeUnload)
    unloadBound = true
  } else if (!dirty && unloadBound) {
    window.removeEventListener('beforeunload', warnBeforeUnload)
    unloadBound = false
  }
}

watch(() => props.dirty, syncUnloadGuard, { immediate: true })
onBeforeUnmount(() => {
  syncUnloadGuard(false)
  answer(false)
})
</script>

<template>
  <ModalDialog :open="open" data-testid="unsaved-changes-dialog" icon="i-lucide-triangle-alert" :title="t('common.unsavedChanges.title')" @close="answer(false)">
    <p class="ui-dialog-lead">
      {{ t('common.unsavedChanges.message') }}
    </p>
    <template #actions>
      <button type="button" data-testid="unsaved-changes-leave" class="ui-dialog-btn ui-dialog-btn--text" @click="answer(true)">
        {{ t('common.unsavedChanges.leave') }}
      </button>
      <button type="button" data-testid="unsaved-changes-stay" class="ui-dialog-btn ui-dialog-btn--primary" @click="answer(false)">
        {{ t('common.unsavedChanges.stay') }}
      </button>
    </template>
  </ModalDialog>
</template>
