<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { safeImageUrl } from '../../../utils/safeUrl'

const props = withDefaults(defineProps<{ src?: string | null, loading?: 'eager' | 'lazy' }>(), { src: null, loading: 'lazy' })
const avatarUrl = computed(() => safeImageUrl(props.src))
const failedUrl = ref('')
const avatarImage = ref<HTMLImageElement | null>(null)
watch(avatarUrl, () => { failedUrl.value = '' })
watch(avatarImage, (element) => {
  if (element?.complete && !element.naturalWidth) failedUrl.value = element.getAttribute('src') ?? ''
}, { flush: 'post' })

function onError(event: Event) {
  failedUrl.value = (event.target as HTMLImageElement).getAttribute('src') ?? ''
}
</script>

<template>
  <span data-testid="content-publisher-avatar" class="content-publisher-avatar" aria-hidden="true">
    <img
      v-if="avatarUrl && avatarUrl !== failedUrl" :key="avatarUrl" ref="avatarImage" data-testid="content-publisher-avatar-image"
      :src="avatarUrl" alt="" :loading="loading" decoding="async" @error="onError"
    >
    <UIcon v-else data-testid="content-publisher-avatar-fallback" name="i-lucide-user-round" class="size-4" />
  </span>
</template>

<style scoped>
.content-publisher-avatar {
  display: inline-grid;
  width: 1.5rem;
  height: 1.5rem;
  flex-shrink: 0;
  place-items: center;
  overflow: hidden;
  border-radius: var(--md-sys-shape-full);
  background: var(--md-sys-color-surface-container-high);
  color: var(--md-sys-color-on-surface-variant);
}
.content-publisher-avatar img { display: block; width: 100%; height: 100%; object-fit: cover; }
</style>
