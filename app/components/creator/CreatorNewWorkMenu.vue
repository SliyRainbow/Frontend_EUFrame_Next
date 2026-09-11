<script setup lang="ts">
import { computed } from 'vue'
import { useI18n, useRouter } from '#imports'
import UMdMenu, { type UMdMenuItem } from '../UMdMenu.vue'
import { CREATOR_PUBLISH_ACTIONS } from '../../config/creator-publish-actions'

withDefaults(defineProps<{
  testId?: string
  triggerClass?: string
  labelClass?: string
}>(), {
  testId: 'creator-new-work',
  triggerClass: '',
  labelClass: ''
})

const { t } = useI18n()
const router = useRouter()
const items = computed<UMdMenuItem[]>(() => CREATOR_PUBLISH_ACTIONS.map(action => ({
  key: action.type,
  label: t(action.labelKey),
  icon: action.icon
})))

function select(item: UMdMenuItem) {
  const action = CREATOR_PUBLISH_ACTIONS.find(candidate => candidate.type === item.key)
  if (action) void router.push(action.route)
}
</script>

<template>
  <UMdMenu
    :items="items"
    :aria-label="t('creator.actions.new')"
    :test-id="testId"
    :trigger-class="triggerClass"
    @select="select"
  >
    <template #trigger="{ open }">
      <UIcon name="i-lucide-plus" class="size-5 shrink-0" aria-hidden="true" />
      <span :class="labelClass">{{ t('creator.actions.new') }}</span>
      <UIcon name="i-lucide-chevron-down" class="size-4 shrink-0 transition-transform motion-reduce:transition-none" :class="open ? 'rotate-180' : ''" aria-hidden="true" />
    </template>
  </UMdMenu>
</template>
