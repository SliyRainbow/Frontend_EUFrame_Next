<script setup lang="ts">
/**
 * 创作中心游戏宣传素材单项卡片：以 16:9 舞台比例预览实机截图或演示视频，支持排序、预览、一键设为封面及简短说明编辑。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { useMediaAssetAccess } from '../../../composables/media/useMediaAssetAccess'
import type { GameShowcaseMediaDraft } from '../../../features/content/model/draft'
import { mediaAssetContentUrl } from '../../../utils/mediaAssetUrl'

const props = defineProps<{
  item: GameShowcaseMediaDraft
  index: number
  count: number
  localPreviewUrl?: string
  cover: boolean
  invalid: boolean
}>()

const emit = defineEmits<{
  'move': [direction: -1 | 1]
  'preview': [resolvedUrl: string]
  'set-cover': []
  'remove': []
  'update:label': [label: string]
}>()

const { t } = useI18n()
const access = useMediaAssetAccess()
const mediaFailed = ref(false)
const mounted = ref(false)

const resolvedUrl = computed(() => {
  if (props.localPreviewUrl) return props.localPreviewUrl
  if (access.url.value) return access.url.value
  return access.error.value ? mediaAssetContentUrl(props.item.assetId) : ''
})

function requestAccess() {
  if (!mounted.value || props.localPreviewUrl || !props.item.assetId || access.url.value || access.pending.value) return
  void access.resolve(props.item.assetId).catch(() => undefined)
}

watch(() => [props.item.assetId, props.localPreviewUrl] as const, () => {
  access.clear()
  mediaFailed.value = false
  requestAccess()
})

onMounted(() => {
  mounted.value = true
  requestAccess()
})

function onLabelInput(event: Event) {
  emit('update:label', (event.target as HTMLInputElement).value)
}

function openPreview(event: Event) {
  const trigger = event.currentTarget instanceof HTMLElement ? event.currentTarget : null
  if (trigger && document.activeElement !== trigger) trigger.focus({ preventScroll: true })
  const url = resolvedUrl.value || mediaAssetContentUrl(props.item.assetId)
  emit('preview', url)
}
</script>

<template>
  <article
    :data-testid="`game-showcase-item-${index}`"
    class="game-showcase-card flex flex-col overflow-hidden rounded-xl bg-[var(--md-sys-color-surface-container)]"
    :class="{ 'game-showcase-card--invalid': invalid }"
  >
    <div class="game-showcase-card__stage group relative aspect-video w-full overflow-hidden bg-[var(--md-sys-color-surface-container-highest)]">
      <button
        type="button"
        :data-testid="`game-showcase-open-preview-${index}`"
        class="block size-full cursor-pointer text-left"
        :aria-label="t('creator.game.showcase.previewItem', { number: index + 1 })"
        @click="openPreview($event)"
      >
        <video
          v-if="item.kind === 'VIDEO' && resolvedUrl && !mediaFailed"
          :src="resolvedUrl"
          muted
          playsinline
          preload="metadata"
          class="size-full object-cover"
          @error="mediaFailed = true"
        />
        <img
          v-else-if="item.kind === 'IMAGE' && resolvedUrl && !mediaFailed"
          :src="resolvedUrl"
          :alt="item.label || t('creator.game.showcase.itemNumber', { number: index + 1 })"
          loading="lazy"
          decoding="async"
          referrerpolicy="no-referrer"
          draggable="false"
          class="size-full object-cover"
          @error="mediaFailed = true"
        >
        <span v-else class="grid size-full place-items-center text-[var(--md-sys-color-on-surface-variant)]">
          <UIcon :name="item.kind === 'VIDEO' ? 'i-lucide-film' : 'i-lucide-image'" class="size-7 opacity-70" />
        </span>

        <span
          v-if="item.kind === 'VIDEO'"
          class="pointer-events-none absolute inset-0 grid place-items-center bg-black/20"
          aria-hidden="true"
        >
          <span class="grid size-10 place-items-center rounded-full bg-black/65 text-white backdrop-blur-sm">
            <UIcon name="i-lucide-play" class="ml-0.5 size-4 fill-current" />
          </span>
        </span>
      </button>

      <span class="game-showcase-card__badge left-2">{{ index + 1 }}</span>
      <span
        v-if="item.kind === 'VIDEO'"
        data-testid="game-showcase-video-badge"
        class="game-showcase-card__badge right-2 gap-1"
      >
        <UIcon name="i-lucide-film" class="size-3" />
        {{ t('creator.game.showcase.videoBadge') }}
      </span>
      <span
        v-else-if="cover"
        data-testid="game-showcase-cover-badge"
        class="game-showcase-card__badge right-2"
      >
        {{ t('creator.game.showcase.coverBadge') }}
      </span>

      <div class="game-showcase-card__actions">
        <button
          type="button"
          class="game-showcase-card__action"
          :disabled="index === 0"
          :title="t('creator.game.showcase.moveBefore')"
          :aria-label="t('creator.game.showcase.moveBefore')"
          @click="emit('move', -1)"
        >
          <UIcon name="i-lucide-arrow-left" class="size-4" />
        </button>
        <button
          type="button"
          class="game-showcase-card__action"
          :disabled="index === count - 1"
          :title="t('creator.game.showcase.moveAfter')"
          :aria-label="t('creator.game.showcase.moveAfter')"
          @click="emit('move', 1)"
        >
          <UIcon name="i-lucide-arrow-right" class="size-4" />
        </button>
        <button
          v-if="item.kind === 'IMAGE'"
          :data-testid="`game-showcase-set-cover-${index}`"
          type="button"
          class="game-showcase-card__action"
          :disabled="cover"
          :title="t('creator.game.showcase.setCover')"
          :aria-label="t('creator.game.showcase.setCover')"
          @click="emit('set-cover')"
        >
          <UIcon name="i-lucide-star" class="size-4" />
        </button>
        <button
          :data-testid="`game-showcase-remove-${index}`"
          type="button"
          class="game-showcase-card__action text-[var(--md-sys-color-error)]"
          :title="t('creator.game.showcase.remove')"
          :aria-label="t('creator.game.showcase.remove')"
          @click="emit('remove')"
        >
          <UIcon name="i-lucide-trash-2" class="size-4" />
        </button>
      </div>
    </div>

    <div class="p-2">
      <input
        :data-testid="`game-showcase-label-${index}`"
        :value="item.label"
        maxlength="100"
        :aria-label="t('creator.game.showcase.captionLabel', { number: index + 1 })"
        :placeholder="t('creator.game.showcase.captionPlaceholder')"
        class="h-8 w-full rounded-md bg-[var(--md-sys-color-surface-container-high)] px-2.5 text-xs text-[var(--md-sys-color-on-surface)] outline-none placeholder:text-[var(--md-sys-color-on-surface-variant)] focus:ring-2 focus:ring-[var(--md-sys-color-primary)]"
        @input="onLabelInput"
      >
    </div>
  </article>
</template>

<style scoped>
.game-showcase-card {
  outline: 2px solid transparent;
  outline-offset: 2px;
  transition: outline-color 150ms ease;
}

.game-showcase-card--invalid {
  outline-color: var(--md-sys-color-error);
}

.game-showcase-card__badge {
  position: absolute;
  top: 8px;
  display: inline-flex;
  min-width: 24px;
  height: 24px;
  align-items: center;
  justify-content: center;
  border-radius: 9999px;
  padding: 0 8px;
  color: var(--md-sys-color-on-secondary-container);
  background: color-mix(in srgb, var(--md-sys-color-secondary-container) 90%, transparent);
  font-size: 0.75rem;
  font-weight: 600;
  pointer-events: none;
}

.game-showcase-card__actions {
  position: absolute;
  inset: auto 0 0;
  display: flex;
  justify-content: center;
  gap: 2px;
  padding: 4px;
  background: color-mix(in srgb, var(--md-sys-color-surface-container-highest) 92%, transparent);
  opacity: 0;
  transition: opacity 150ms ease;
}

.game-showcase-card__stage:hover .game-showcase-card__actions,
.game-showcase-card__stage:focus-within .game-showcase-card__actions {
  opacity: 1;
}

@media (hover: none) {
  .game-showcase-card__actions {
    opacity: 1;
  }
}

.game-showcase-card__action {
  display: grid;
  width: 30px;
  height: 30px;
  place-items: center;
  border-radius: 9999px;
  color: var(--md-sys-color-on-surface);
}

.game-showcase-card__action:hover:not(:disabled) {
  background: var(--md-sys-color-surface-container-low);
}

.game-showcase-card__action:disabled {
  opacity: 0.38;
}
</style>
