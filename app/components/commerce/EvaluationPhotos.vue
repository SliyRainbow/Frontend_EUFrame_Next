<script setup lang="ts">
/**
 * 评价晒图：一排缩略图，点开是大图查看（可前后翻）。
 *
 * <p>大图用站内通用的 ModalDialog 而不是复用图库详情页的灯箱：那个灯箱内嵌在
 * 四百多行的图库组件里、绑着图库的版式参数，抽出来要改动内容域的代码。
 * 晒图最多九张，一个能翻页的对话框就够了。</p>
 *
 * <p>地址一律过 safeImageUrl；加载失败的图从缩略图条里剔掉（按 URL 记，
 * 剔掉一张不会让后面的图下标错位），与商品详情页的图册同一处理。</p>
 *
 * <p>打开时把焦点移进大图区：方向键翻页、Esc 关闭都要焦点在对话框里才收得到；
 * 关闭后焦点回到点开它的那张缩略图，键盘用户不会被甩回页首。</p>
 */
import { computed, nextTick, ref } from 'vue'
import { useI18n } from '#imports'
import ModalDialog from '../ui/ModalDialog.vue'
import { safeImageUrl } from '../../composables/ui/useSafeUrl'

const props = defineProps<{ urls: string[] }>()

const { t } = useI18n()

const failed = ref<ReadonlySet<string>>(new Set())
const photos = computed(() => props.urls
  .map((url) => safeImageUrl(url))
  .filter((url) => url && !failed.value.has(url)))

const viewing = ref<number | null>(null)
const current = computed(() => (viewing.value === null ? null : photos.value[viewing.value] ?? null))
const viewerBody = ref<HTMLElement | null>(null)
let opener: HTMLElement | null = null

function openViewer(index: number, event: Event) {
  opener = event.currentTarget as HTMLElement | null
  viewing.value = index
  void nextTick(() => viewerBody.value?.focus())
}

function closeViewer() {
  viewing.value = null
  opener?.focus()
  opener = null
}

function markFailed(url: string) {
  failed.value = new Set([...failed.value, url])
}

function step(delta: number) {
  if (viewing.value === null || photos.value.length === 0) return
  viewing.value = (viewing.value + delta + photos.value.length) % photos.value.length
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowRight') step(1)
  else if (event.key === 'ArrowLeft') step(-1)
}
</script>

<template>
  <div v-if="photos.length" data-testid="evaluation-photos" class="flex flex-wrap gap-2">
    <button
      v-for="(url, index) in photos"
      :key="url"
      type="button"
      :data-testid="`evaluation-photo-${index}`"
      :aria-label="t('pages.market.evaluations.photoOf', { index: index + 1, total: photos.length })"
      class="relative size-20 overflow-hidden rounded-[var(--md-sys-shape-small)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] transition hover:border-[var(--md-sys-color-primary)]"
      @click="openViewer(index, $event)"
    >
      <img :src="url" alt="" loading="lazy" class="absolute inset-0 size-full object-cover" @error="markFailed(url)">
    </button>

    <ModalDialog
      :open="current !== null"
      max-width="48rem"
      :title="t('pages.market.evaluations.photoOf', { index: (viewing ?? 0) + 1, total: photos.length })"
      data-testid="evaluation-photo-viewer"
      @close="closeViewer"
    >
      <div ref="viewerBody" class="flex items-center gap-2 focus:outline-none" tabindex="-1" @keydown="onKeydown">
        <md-icon-button
          v-if="photos.length > 1"
          data-testid="evaluation-photo-previous"
          :aria-label="t('pages.market.evaluations.previousPhoto')"
          @click="step(-1)"
        >
          <UIcon name="i-lucide-chevron-left" />
        </md-icon-button>
        <img
          v-if="current"
          :src="current"
          alt=""
          data-testid="evaluation-photo-large"
          class="mx-auto max-h-[70vh] min-w-0 flex-1 object-contain"
        >
        <md-icon-button
          v-if="photos.length > 1"
          data-testid="evaluation-photo-next"
          :aria-label="t('pages.market.evaluations.nextPhoto')"
          @click="step(1)"
        >
          <UIcon name="i-lucide-chevron-right" />
        </md-icon-button>
      </div>
    </ModalDialog>
  </div>
</template>
