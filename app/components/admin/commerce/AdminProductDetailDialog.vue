<script setup lang="ts">
import RichTextContent from '../../shared/RichTextContent.vue'
/**
 * 商品审核详情，展示主图视频、图册、规格、参数及正文。
 *
 * 图片可打开原图检查；处置按钮发出事件，由页面统一执行操作和刷新。
 */
import { computed, defineAsyncComponent, ref, useId, watch } from 'vue'
import { useI18n } from '#imports'
import ModalDialog from '../../ui/ModalDialog.vue'
import { safeImageUrl, safeMediaUrl } from '../../../utils/safeUrl'
import { formatOrderTime, priceOptionsLabel } from '../../../features/commerce/presentation/order'
import type { AdminProduct, ProductSku } from '../../../features/commerce/model/product'

const ShowcaseVideoPlayer = defineAsyncComponent(() => import('../../media/ShowcaseVideoPlayer.vue'))

const props = defineProps<{
  /** 正在查看的商品；null 即关闭。 */
  product: AdminProduct | null
  busy?: boolean
}>()

const emit = defineEmits<{
  close: []
  approve: [product: AdminProduct]
  reject: [product: AdminProduct]
}>()

const { t, locale } = useI18n()
const skuHeadingId = `admin-product-detail-skus-heading-${useId()}`

/** 加载失败的图按 URL 记下剔掉（与商品详情页同一做法），不改写接口数据。 */
const failedImages = ref<ReadonlySet<string>>(new Set())

/** 图册为空（老数据）时退回封面，保证审核员至少看到买家会看到的那一张。 */
const images = computed<string[]>(() => {
  const product = props.product
  if (!product) return []
  const gallery = product.imageUrls
    .map(url => safeImageUrl(url))
    .filter(url => url && !failedImages.value.has(url))
  if (gallery.length > 0) return gallery
  const cover = safeImageUrl(product.coverUrl)
  return cover && !failedImages.value.has(cover) ? [cover] : []
})
const mainImage = computed(() => images.value[0] ?? '')
const otherImages = computed(() => images.value.slice(1))
const videoSrc = computed(() => safeMediaUrl(props.product?.videoUrl))

watch(() => props.product?.id, () => {
  failedImages.value = new Set()
})

function markFailed(url: string) {
  failedImages.value = new Set([...failedImages.value, url])
}

function skuImage(sku: ProductSku): string {
  return sku.imageUrl ? safeImageUrl(sku.imageUrl) : ''
}

/** 处置交给页面：弹层只把当前商品带上发出去。 */
function decide(action: 'approve' | 'reject') {
  const product = props.product
  if (!product) return
  if (action === 'approve') emit('approve', product)
  else emit('reject', product)
}

function stockLabel(sku: ProductSku): string {
  return sku.stockQuantity === null ? t('admin.products.detail.unlimited') : String(sku.stockQuantity)
}
</script>

<template>
  <ModalDialog
    :open="product !== null"
    :title="product?.title ?? ''"
    icon="i-lucide-package-search"
    max-width="60rem"
    data-testid="admin-product-detail"
    @close="emit('close')"
  >
    <div v-if="product" class="space-y-6">
      <div class="flex flex-wrap items-center gap-2 text-xs">
        <span class="rounded-full bg-[var(--md-sys-color-secondary-container)] px-2.5 py-0.5 font-medium text-[var(--md-sys-color-on-secondary-container)]">
          {{ t(`admin.products.status.${product.status.toLowerCase()}`) }}
        </span>
        <span class="text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('admin.products.merchantId', { id: product.merchantId }) }}
        </span>
      </div>

      <div class="grid gap-6 md:grid-cols-[18rem_minmax(0,1fr)]">
        <div class="space-y-2">
          <div
            v-if="videoSrc"
            data-testid="admin-product-detail-video-box"
            class="relative aspect-video w-full overflow-hidden rounded-[var(--md-sys-shape-large)] bg-black"
          >
            <ShowcaseVideoPlayer
              :src="videoSrc"
              :poster="mainImage || undefined"
              :title="product.title"
              :active="false"
              test-id-prefix="admin-product-detail-video"
            />
            <span class="pointer-events-none absolute top-2 left-2 rounded-full bg-black/60 px-2 py-0.5 text-xs text-white">
              {{ t('admin.products.detail.showcaseVideo') }}
            </span>
          </div>

          <div class="relative aspect-square w-full overflow-hidden rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container)]">
            <a
              v-if="mainImage"
              data-testid="admin-product-detail-main-image"
              :href="mainImage"
              target="_blank"
              rel="noopener noreferrer"
              :aria-label="t('admin.products.detail.openImage', { index: 1 })"
              class="absolute inset-0"
            >
              <img loading="lazy" decoding="async" :src="mainImage" :alt="product.title" class="size-full object-cover" @error="markFailed(mainImage)">
              <span class="absolute left-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-xs text-white">{{ t('admin.products.detail.mainImage') }}</span>
            </a>
            <div v-else data-testid="admin-product-detail-no-image" class="absolute inset-0 grid place-items-center text-xs text-[var(--md-sys-color-on-surface-variant)]">
              <span class="grid place-items-center gap-1">
                <UIcon name="i-lucide-image-off" class="size-8" />
                {{ t('admin.products.detail.noImage') }}
              </span>
            </div>
          </div>
          <div v-if="otherImages.length" data-testid="admin-product-detail-gallery" class="grid grid-cols-4 gap-1.5">
            <a
              v-for="(image, index) in otherImages"
              :key="image"
              :href="image"
              target="_blank"
              rel="noopener noreferrer"
              :data-testid="`admin-product-detail-image-${index + 1}`"
              :aria-label="t('admin.products.detail.openImage', { index: index + 2 })"
              class="relative aspect-square overflow-hidden rounded-[var(--md-sys-shape-small)] bg-[var(--md-sys-color-surface-container)] ring-2 ring-transparent transition-shadow hover:ring-[var(--md-sys-color-primary)]"
            >
              <img decoding="async" :src="image" alt="" class="absolute inset-0 size-full object-cover" loading="lazy" @error="markFailed(image)">
            </a>
          </div>
        </div>

        <div class="min-w-0 space-y-4 text-sm">
          <p v-if="product.subtitle" class="text-[var(--md-sys-color-on-surface-variant)]">
            {{ product.subtitle }}
          </p>
          <p
            v-if="product.reviewNote"
            data-testid="admin-product-detail-review-note"
            class="rounded-[var(--md-sys-shape-small)] bg-[var(--md-sys-color-surface-container)] px-3 py-2 text-[var(--md-sys-color-on-surface-variant)]"
          >
            {{ t('admin.products.detail.reviewNote', { note: product.reviewNote }) }}
          </p>

          <section class="space-y-2">
            <h3 :id="skuHeadingId" class="font-medium text-[var(--md-sys-color-on-surface)]">
              {{ t('admin.products.detail.skus', { count: product.skus.length }) }}
            </h3>
            <p v-if="product.skus.length === 0" class="text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('admin.products.noSku') }}
            </p>
            <div v-else class="overflow-x-auto rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container-low)]">
              <table data-testid="admin-product-detail-skus" :aria-labelledby="skuHeadingId" class="w-full text-xs">
                <thead class="bg-[var(--md-sys-color-surface-container)] text-left text-[var(--md-sys-color-on-surface-variant)]">
                  <tr>
                    <th scope="col" class="w-12 px-3 py-2 font-medium">
                      {{ t('admin.products.detail.skuImage') }}
                    </th>
                    <th scope="col" class="px-3 py-2 font-medium">
                      {{ t('admin.products.detail.skuName') }}
                    </th>
                    <th scope="col" class="px-3 py-2 font-medium">
                      {{ t('admin.products.detail.price') }}
                    </th>
                    <th scope="col" class="px-3 py-2 font-medium">
                      {{ t('admin.products.detail.originalPrice') }}
                    </th>
                    <th scope="col" class="px-3 py-2 font-medium">
                      {{ t('admin.products.detail.stock') }}
                    </th>
                    <th scope="col" class="px-3 py-2 font-medium">
                      {{ t('admin.products.detail.state') }}
                    </th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-[var(--md-sys-color-surface-container-high)]">
                  <tr v-for="sku in product.skus" :key="sku.id" :data-testid="`admin-product-detail-sku-${sku.id}`" :class="sku.active ? '' : 'opacity-60'">
                    <td class="px-3 py-2">
                      <span class="relative block size-9 overflow-hidden rounded-[var(--md-sys-shape-small)] bg-[var(--md-sys-color-surface-container)]">
                        <img v-if="skuImage(sku)" loading="lazy" decoding="async" :src="skuImage(sku)" alt="" class="absolute inset-0 size-full object-cover">
                      </span>
                    </td>
                    <td class="px-3 py-2 text-[var(--md-sys-color-on-surface)]">
                      {{ sku.displayName }}
                      <span v-if="sku.skuCode" class="block text-[var(--md-sys-color-on-surface-variant)]">{{ sku.skuCode }}</span>
                    </td>
                    <td class="px-3 py-2 tabular-nums text-[var(--md-sys-color-on-surface)]">
                      {{ priceOptionsLabel(sku.priceAmount, sku.pricePoints, t) }}
                    </td>
                    <td class="px-3 py-2 tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
                      {{ sku.originalAmount ? t('pages.market.card.money', { amount: sku.originalAmount }) : '—' }}
                    </td>
                    <td class="px-3 py-2 tabular-nums text-[var(--md-sys-color-on-surface)]">
                      {{ stockLabel(sku) }}
                    </td>
                    <td class="px-3 py-2 text-[var(--md-sys-color-on-surface-variant)]">
                      {{ sku.active ? t('admin.products.detail.active') : t('admin.products.detail.inactive') }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section v-if="product.attributes.length" class="space-y-2">
            <h3 class="font-medium text-[var(--md-sys-color-on-surface)]">
              {{ t('pages.market.detail.attributes') }}
            </h3>
            <dl data-testid="admin-product-detail-attributes" class="grid gap-2 sm:grid-cols-2">
              <div
                v-for="attribute in product.attributes"
                :key="attribute.name"
                class="flex gap-3 rounded-lg bg-[var(--md-sys-color-surface-container-low)] px-3 py-2"
              >
                <dt class="w-20 shrink-0 text-[var(--md-sys-color-on-surface-variant)]">
                  {{ attribute.name }}
                </dt>
                <dd class="min-w-0 flex-1 break-words text-[var(--md-sys-color-on-surface)]">
                  {{ attribute.value }}
                </dd>
              </div>
            </dl>
          </section>

          <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            <template v-if="product.listedAt">
              {{ t('admin.products.detail.listedAt', { time: formatOrderTime(product.listedAt, locale) }) }}
            </template>
            <template v-if="product.reviewedAt">
              · {{ t('admin.products.detail.reviewedAt', { time: formatOrderTime(product.reviewedAt, locale) }) }}
            </template>
          </p>
        </div>
      </div>

      <section class="space-y-2 text-sm">
        <h3 class="font-medium text-[var(--md-sys-color-on-surface)]">
          {{ t('pages.market.detail.description') }}
        </h3>
        <RichTextContent
          v-if="product.description"
          data-testid="admin-product-detail-description"
          :html="product.description"
          class="rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container-low)] p-3 text-[var(--md-sys-color-on-surface)]"
        />
        <p v-else class="text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('admin.products.detail.noDescription') }}
        </p>
      </section>
    </div>

    <template #actions>
      <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="emit('close')">
        {{ t('admin.products.detail.close') }}
      </button>
      <template v-if="product?.status === 'IN_REVIEW'">
        <button
          type="button"
          data-testid="admin-product-detail-reject"
          :disabled="busy"
          class="ui-dialog-btn ui-dialog-btn--danger"
          @click="decide('reject')"
        >
          {{ t('admin.products.reject') }}
        </button>
        <button
          type="button"
          data-testid="admin-product-detail-approve"
          :disabled="busy"
          class="ui-dialog-btn ui-dialog-btn--primary"
          @click="decide('approve')"
        >
          {{ t('admin.products.approve') }}
        </button>
      </template>
    </template>
  </ModalDialog>
</template>
