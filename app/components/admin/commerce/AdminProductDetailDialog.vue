<script setup lang="ts">
/**
 * 商品处置台的详情弹层：审核员在这里看全商品——图册、规格（价格/库存/规格图）、参数与详情。
 *
 * <p>审核看的是买家将要看到的东西，只看标题就点"通过"等于没审。所以图册按商品页的顺序排
 * （首图是买家进页看到的主图），规格图单独一列（规格图同样会展示给买家）。</p>
 *
 * <p>每张图都是指向原图的链接、在新标签页打开：审核要看清细节（水印、违规内容），
 * 缩略图看不出来；也不做"点缩略图换主图"，全部图一眼铺开比逐张点开更适合审核。</p>
 *
 * <p>弹层只负责看；通过/驳回仍由页面执行——页面持有忙碌状态与重拉逻辑，
 * 弹层里的按钮只是把"看完就处置"的动作就近放置，发出事件交给页面。</p>
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import ModalDialog from '../../ui/ModalDialog.vue'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'
import { formatOrderTime, priceOptionsLabel } from '../../../features/commerce/presentation/order'
import type { AdminProduct, ProductSku } from '../../../features/commerce/model/product'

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

/** 加载失败的图按 URL 记下剔掉（与商品详情页同一做法），不改写接口数据。 */
const failedImages = ref<ReadonlySet<string>>(new Set())

/** 图册为空（老数据）时退回封面，保证审核员至少看到买家会看到的那一张。 */
const images = computed<string[]>(() => {
  const product = props.product
  if (!product) return []
  const gallery = product.imageUrls
    .map((url) => safeImageUrl(url))
    .filter((url) => url && !failedImages.value.has(url))
  if (gallery.length > 0) return gallery
  const cover = safeImageUrl(product.coverUrl)
  return cover && !failedImages.value.has(cover) ? [cover] : []
})
const mainImage = computed(() => images.value[0] ?? '')
const otherImages = computed(() => images.value.slice(1))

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
          <div class="relative aspect-square w-full overflow-hidden rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)]">
            <a
              v-if="mainImage"
              data-testid="admin-product-detail-main-image"
              :href="mainImage"
              target="_blank"
              rel="noopener noreferrer"
              :aria-label="t('admin.products.detail.openImage', { index: 1 })"
              class="absolute inset-0"
            >
              <img :src="mainImage" :alt="product.title" class="size-full object-cover" @error="markFailed(mainImage)">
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
              class="relative aspect-square overflow-hidden rounded-[var(--md-sys-shape-small)] border border-[var(--md-sys-color-outline-variant)] transition hover:border-[var(--md-sys-color-primary)]"
            >
              <img :src="image" alt="" class="absolute inset-0 size-full object-cover" loading="lazy" @error="markFailed(image)">
            </a>
          </div>
        </div>

        <div class="min-w-0 space-y-4 text-sm">
          <p v-if="product.subtitle" class="text-[var(--md-sys-color-on-surface-variant)]">{{ product.subtitle }}</p>
          <p
            v-if="product.reviewNote"
            data-testid="admin-product-detail-review-note"
            class="rounded-[var(--md-sys-shape-small)] bg-[var(--md-sys-color-surface-container)] px-3 py-2 text-[var(--md-sys-color-on-surface-variant)]"
          >
            {{ t('admin.products.detail.reviewNote', { note: product.reviewNote }) }}
          </p>

          <section class="space-y-2">
            <h3 class="font-medium text-[var(--md-sys-color-on-surface)]">
              {{ t('admin.products.detail.skus', { count: product.skus.length }) }}
            </h3>
            <p v-if="product.skus.length === 0" class="text-[var(--md-sys-color-on-surface-variant)]">{{ t('admin.products.noSku') }}</p>
            <div v-else class="overflow-x-auto rounded-[var(--md-sys-shape-medium)] border border-[var(--md-sys-color-outline-variant)]">
              <table data-testid="admin-product-detail-skus" class="w-full text-xs">
                <thead class="bg-[var(--md-sys-color-surface-container-low)] text-left text-[var(--md-sys-color-on-surface-variant)]">
                  <tr>
                    <th class="w-12 px-3 py-2 font-medium">{{ t('admin.products.detail.skuImage') }}</th>
                    <th class="px-3 py-2 font-medium">{{ t('admin.products.detail.skuName') }}</th>
                    <th class="px-3 py-2 font-medium">{{ t('admin.products.detail.price') }}</th>
                    <th class="px-3 py-2 font-medium">{{ t('admin.products.detail.originalPrice') }}</th>
                    <th class="px-3 py-2 font-medium">{{ t('admin.products.detail.stock') }}</th>
                    <th class="px-3 py-2 font-medium">{{ t('admin.products.detail.state') }}</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-[var(--md-sys-color-outline-variant)]">
                  <tr v-for="sku in product.skus" :key="sku.id" :data-testid="`admin-product-detail-sku-${sku.id}`" :class="sku.active ? '' : 'opacity-60'">
                    <td class="px-3 py-2">
                      <span class="relative block size-9 overflow-hidden rounded-[var(--md-sys-shape-small)] bg-[var(--md-sys-color-surface-container)]">
                        <img v-if="skuImage(sku)" :src="skuImage(sku)" alt="" class="absolute inset-0 size-full object-cover">
                      </span>
                    </td>
                    <td class="px-3 py-2 text-[var(--md-sys-color-on-surface)]">
                      {{ sku.displayName }}
                      <span v-if="sku.skuCode" class="block text-[var(--md-sys-color-on-surface-variant)]">{{ sku.skuCode }}</span>
                    </td>
                    <td class="px-3 py-2 tabular-nums text-[var(--md-sys-color-on-surface)]">{{ priceOptionsLabel(sku.priceAmount, sku.pricePoints, t) }}</td>
                    <td class="px-3 py-2 tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
                      {{ sku.originalAmount ? t('pages.market.card.money', { amount: sku.originalAmount }) : '—' }}
                    </td>
                    <td class="px-3 py-2 tabular-nums text-[var(--md-sys-color-on-surface)]">{{ stockLabel(sku) }}</td>
                    <td class="px-3 py-2 text-[var(--md-sys-color-on-surface-variant)]">
                      {{ sku.active ? t('admin.products.detail.active') : t('admin.products.detail.inactive') }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section v-if="product.attributes.length" class="space-y-2">
            <h3 class="font-medium text-[var(--md-sys-color-on-surface)]">{{ t('pages.market.detail.attributes') }}</h3>
            <dl data-testid="admin-product-detail-attributes" class="grid gap-x-6 sm:grid-cols-2">
              <div
                v-for="attribute in product.attributes"
                :key="attribute.name"
                class="flex gap-3 border-b border-[var(--md-sys-color-outline-variant)] py-1.5"
              >
                <dt class="w-20 shrink-0 text-[var(--md-sys-color-on-surface-variant)]">{{ attribute.name }}</dt>
                <dd class="min-w-0 flex-1 break-words text-[var(--md-sys-color-on-surface)]">{{ attribute.value }}</dd>
              </div>
            </dl>
          </section>

          <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            <template v-if="product.listedAt">{{ t('admin.products.detail.listedAt', { time: formatOrderTime(product.listedAt, locale) }) }}</template>
            <template v-if="product.reviewedAt"> · {{ t('admin.products.detail.reviewedAt', { time: formatOrderTime(product.reviewedAt, locale) }) }}</template>
          </p>
        </div>
      </div>

      <section class="space-y-2 text-sm">
        <h3 class="font-medium text-[var(--md-sys-color-on-surface)]">{{ t('pages.market.detail.description') }}</h3>
        <p
          v-if="product.description"
          data-testid="admin-product-detail-description"
          class="max-h-64 overflow-y-auto whitespace-pre-line break-words rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container-low)] p-3 leading-relaxed text-[var(--md-sys-color-on-surface-variant)]"
        >{{ product.description }}</p>
        <p v-else class="text-[var(--md-sys-color-on-surface-variant)]">{{ t('admin.products.detail.noDescription') }}</p>
      </section>
    </div>

    <template #actions>
      <md-text-button @click="emit('close')">{{ t('admin.products.detail.close') }}</md-text-button>
      <template v-if="product?.status === 'IN_REVIEW'">
        <md-outlined-button
          data-testid="admin-product-detail-reject"
          :disabled="busy || undefined"
          @click="decide('reject')"
        >
          {{ t('admin.products.reject') }}
        </md-outlined-button>
        <md-filled-button
          data-testid="admin-product-detail-approve"
          :disabled="busy || undefined"
          @click="decide('approve')"
        >
          {{ t('admin.products.approve') }}
        </md-filled-button>
      </template>
    </template>
  </ModalDialog>
</template>
