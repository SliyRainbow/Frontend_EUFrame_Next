<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'
import MixedContentCard from '../content/cards/MixedContentCard.vue'
import UIcon from '../ui/UIcon.vue'
import UMdMenu, { type UMdMenuItem } from '../ui/UMdMenu.vue'
import type { UserContentItem } from '../../features/content/api/userContent'

const props = withDefaults(defineProps<{
  item: UserContentItem
  canManage?: boolean
  inSpecificFolder?: boolean
  busy?: boolean
}>(), {
  canManage: false,
  inSpecificFolder: false,
  busy: false
})

const emit = defineEmits<{
  remove: [item: UserContentItem]
  move: [item: UserContentItem]
}>()

const { t } = useI18n()

const articleId = computed(() => String(props.item.id))

const menuAriaLabel = computed(() => {
  const title = props.item.title?.trim()
  return title
    ? t('collections.cardActions.menuLabelWithTitle', { title })
    : t('collections.cardActions.menuLabel')
})

const menuItems = computed<UMdMenuItem[]>(() => [
  {
    key: 'move',
    label: t('collections.cardActions.moveToFolder'),
    icon: 'i-lucide-folder-input'
  },
  {
    key: 'remove',
    label: props.inSpecificFolder
      ? t('collections.cardActions.removeFromFolder')
      : t('collections.cardActions.removeFromAll'),
    icon: 'i-lucide-trash-2',
    danger: true
  }
])

function handleSelect(menuItem: UMdMenuItem) {
  if (props.busy) return
  if (menuItem.key === 'move') emit('move', props.item)
  else if (menuItem.key === 'remove') emit('remove', props.item)
}
</script>

<template>
  <div
    class="group/collection-card relative min-w-0"
    :data-testid="`collection-article-card-${articleId}`"
  >
    <MixedContentCard :item="item" />

    <div
      v-if="canManage"
      class="absolute right-2 top-2 z-30 opacity-0 transition-opacity focus-within:opacity-100 group-hover/collection-card:opacity-100 [@media(hover:none)]:opacity-100"
      @click.stop
    >
      <UMdMenu
        :items="menuItems"
        :disabled="busy"
        :aria-label="menuAriaLabel"
        :test-id="`collection-card-menu-${articleId}`"
        trigger-class="size-8 rounded-full bg-black/55 text-white backdrop-blur transition-colors hover:bg-black/75"
        @select="handleSelect"
      >
        <template #trigger>
          <UIcon name="i-lucide-more-horizontal" class="size-4" aria-hidden="true" />
        </template>
      </UMdMenu>
    </div>
  </div>
</template>
