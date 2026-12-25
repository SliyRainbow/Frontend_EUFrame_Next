<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'

const props = defineProps<{
  heading: string
  hasCover: boolean
  previewUrl?: string | null
  filename?: string | null
  emptyHint?: string
  disabled?: boolean
  uploading?: boolean
  library?: boolean
  testPrefix: string
}>()

const emit = defineEmits<{
  pick: []
  upload: []
  clear: []
}>()

const { t } = useI18n()
const failed = ref(false)
const uploadLabel = computed(() => {
  if (props.uploading) return t('admin.moderation.cover.uploading')
  return t(props.hasCover ? 'admin.moderation.cover.replaceUpload' : 'admin.moderation.cover.uploadCover')
})
watch(() => props.previewUrl, () => { failed.value = false })
</script>

<!-- Material Web components use native named slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <header class="cover-head">
    <div class="flex min-w-0 items-center gap-2">
      <span class="cover-icon"><UIcon name="i-lucide-image" class="size-4" /></span>
      <h3 class="cover-title">{{ heading }}</h3>
    </div>
    <md-text-button
      v-if="hasCover"
      type="button"
      class="compact-text-btn"
      :data-testid="`${testPrefix}-cover-clear`"
      :disabled="disabled || uploading || undefined"
      @click="emit('clear')"
    >
      {{ t('admin.moderation.cover.clearCover') }}
    </md-text-button>
  </header>

  <div class="cover-stage" :data-testid="`${testPrefix}-editor-cover-stage`">
    <template v-if="hasCover && previewUrl && !failed">
      <img
        :key="previewUrl"
        decoding="async"
        :src="previewUrl"
        :alt="heading"
        @error="failed = true"
      >
      <span v-if="filename" class="cover-stage__caption" :title="filename">
        {{ filename }}
      </span>
    </template>
    <div v-else class="cover-stage__empty">
      <UIcon :name="hasCover ? 'i-lucide-image-off' : 'i-lucide-image-plus'" class="size-6 opacity-75" />
      <strong>{{ t(hasCover ? 'admin.moderation.cover.unavailable' : 'admin.moderation.cover.empty') }}</strong>
      <span v-if="!hasCover && emptyHint">{{ emptyHint }}</span>
    </div>
  </div>

  <div class="cover-actions">
    <md-filled-tonal-button
      v-if="library"
      type="button"
      class="flex-1"
      :data-testid="`${testPrefix}-cover-pick-library`"
      :disabled="disabled || uploading || undefined"
      @click="emit('pick')"
    >
      <UIcon slot="icon" name="i-lucide-library" class="size-4" />
      {{ t('admin.moderation.cover.pickLibrary') }}
    </md-filled-tonal-button>

    <md-outlined-button
      type="button"
      class="flex-1"
      :data-testid="`${testPrefix}-cover-upload`"
      :disabled="disabled || uploading || undefined"
      @click="emit('upload')"
    >
      <UIcon slot="icon" name="i-lucide-upload" class="size-4" />
      {{ uploadLabel }}
    </md-outlined-button>
  </div>
</template>

<style scoped>
.cover-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.cover-icon {
  display: inline-flex;
  width: 30px;
  height: 30px;
  flex: none;
  align-items: center;
  justify-content: center;
  border-radius: 9px;
  color: var(--md-sys-color-on-secondary-container);
  background: var(--md-sys-color-secondary-container);
}

.cover-title {
  margin: 0;
  font-size: 14.5px;
  font-weight: 700;
}

.cover-stage {
  position: relative;
  display: grid;
  width: 100%;
  min-width: 0;
  aspect-ratio: 16 / 9;
  place-items: center;
  overflow: hidden;
  border-radius: 16px;
  background: var(--md-sys-color-surface-container);
}

.cover-stage > img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.cover-stage__caption {
  position: absolute;
  right: 8px;
  bottom: 8px;
  left: 8px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding: 4px 10px;
  border-radius: 9999px;
  background: rgb(0 0 0 / 62%);
  color: #fff;
  font-size: 11.5px;
  font-weight: 500;
}

.cover-stage__empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 16px;
  text-align: center;
  color: var(--md-sys-color-on-surface-variant);
}

.cover-stage__empty strong {
  font-size: 13px;
  font-weight: 600;
  color: var(--md-sys-color-on-surface);
}

.cover-stage__empty span {
  font-size: 11.5px;
  line-height: 1.4;
}

.cover-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.compact-text-btn {
  --md-text-button-container-height: 30px;
  --md-text-button-leading-space: 10px;
  --md-text-button-trailing-space: 10px;
  --md-text-button-label-text-size: 12px;
}
</style>
