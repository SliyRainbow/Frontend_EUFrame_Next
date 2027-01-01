<script setup lang="ts">
/**
 * 订单行评价输入，包含评分、正文、图片和匿名选项。
 *
 * 评分由买家主动选择，提交后不可修改；同一订单行关闭后保留输入，切换订单行时重置。
 */
import { computed, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import IconButton from '../ui/IconButton.vue'
import ModalDialog from '../ui/ModalDialog.vue'
import EvaluationStars from './EvaluationStars.vue'
import OrderLineThumbnail from './OrderLineThumbnail.vue'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useFileUpload } from '../../composables/ui/useFileUpload'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useRequestScope } from '../../composables/ui/useRequestScope'
import { isAbortError } from '../../utils/abortError'
import { safeImageUrl } from '../../utils/safeUrl'
import { ApiError } from '../../services/http'
import { submitEvaluation } from '../../features/commerce/api/productEvaluation'
import {
  EVALUATION_CONTENT_MAX_LENGTH,
  EVALUATION_MAX_IMAGES,
  type MyEvaluation
} from '../../features/commerce/model/evaluation'
import type { OrderLine } from '../../features/commerce/model/order'
import { textOf } from '../../utils/controlValue'
import { batchUploadSlots } from '../../runtime/mediaUploadSlots.client'

const props = withDefaults(defineProps<{
  orderId: string
  /** 正在评价的那一行；null 即对话框关闭。 */
  line: OrderLine | null
  /** 内嵌于订单详情弹窗中切换显示，不额外叠加第二层弹窗。 */
  embedded?: boolean
}>(), {
  embedded: false
})

const emit = defineEmits<{
  close: []
  submitted: [evaluation: MyEvaluation]
}>()

const { t } = useI18n()
const feedback = useFeedback()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
const { uploading, upload, accept: imageAccept } = useFileUpload()

const score = ref(0)
const content = ref('')
const imageUrls = ref<string[]>([])
const anonymous = ref(false)
const submitting = ref(false)
const batchUploading = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)
const { sessionKey } = useAuthSession()
const owner = computed(() => JSON.stringify([sessionKey.value, props.orderId]))
const identity = computed(() => JSON.stringify([owner.value, props.line?.id ?? null]))
const requests = useRequestScope(identity)
watch(identity, () => {
  submitting.value = false
  batchUploading.value = false
}, { flush: 'sync' })

/** 草稿属于哪一行：重开同一行保留，换一行才清空。 */
let draftLineId: string | null = null
function clearDraft() {
  draftLineId = null
  score.value = 0
  content.value = ''
  imageUrls.value = []
  anonymous.value = false
}
watch(owner, clearDraft, { flush: 'sync' })
watch(() => props.line?.id, (id) => {
  if (!id || id === draftLineId) return
  clearDraft()
  draftLineId = id
}, { immediate: true, flush: 'sync' })

const remainingSlots = computed(() => EVALUATION_MAX_IMAGES - imageUrls.value.length)
const isUploading = computed(() => uploading.value || batchUploading.value)
const canSubmit = computed(() => props.line !== null && score.value >= 1 && !submitting.value && !isUploading.value)

async function pickImages(event: Event) {
  const input = event.target as HTMLInputElement
  const picked = [...(input.files ?? [])]
  input.value = ''
  if (!props.line || isUploading.value) return
  const accepted = picked.slice(0, remainingSlots.value)
  if (accepted.length < picked.length) {
    feedback.warning(t('pages.orders.evaluation.photoLimit', { max: EVALUATION_MAX_IMAGES }))
  }
  if (!accepted.length) return
  const request = requests.begin()
  const results = Array.from<string | null>({ length: accepted.length }).fill(null)
  batchUploading.value = true
  // 限流并发传：一张失败不影响其余几张，落盘顺序与选择顺序一致
  try {
    await Promise.all(accepted.map((file, index) =>
      batchUploadSlots.run(async () => {
        if (!request.current()) return
        try {
          const url = await upload(file)
          if (!request.current()) return
          results[index] = url
        } catch (error) {
          if (!request.current() || isAbortError(error)) return
          // 接口错误全局钩子已提示；类型/大小这类本地校验不经过钩子，要自己说
          if (!(error instanceof ApiError)) feedback.error(error instanceof Error ? error : t('pages.orders.operationFailed'))
        }
      })
    ))
    if (!request.current()) return
    const uploaded = results.filter((url): url is string => url !== null)
    if (uploaded.length) {
      imageUrls.value = [...imageUrls.value, ...uploaded].slice(0, EVALUATION_MAX_IMAGES)
    }
  } finally {
    if (request.current()) batchUploading.value = false
    request.finish()
  }
}

function removeImage(index: number) {
  imageUrls.value = imageUrls.value.filter((_, i) => i !== index)
}

async function submit() {
  const line = props.line
  if (!line || !canSubmit.value) return
  const request = requests.begin()
  submitting.value = true
  try {
    const text = content.value.trim()
    const evaluation = await submitEvaluation(props.orderId, line.id, {
      score: score.value,
      content: text || null,
      imageUrls: imageUrls.value,
      anonymous: anonymous.value
    }, { apiBase, signal: request.signal })
    if (!request.current()) return
    draftLineId = null
    feedback.success(t('pages.orders.evaluation.submitted'))
    emit('submitted', evaluation)
  } catch {
    // 已评过、订单未完成、内容不合规……后端的具体说法由全局错误钩子提示；草稿留着好改
  } finally {
    if (request.current()) submitting.value = false
    request.finish()
  }
}
</script>

<template>
  <div v-if="embedded && line" data-testid="order-evaluation-dialog" class="flex flex-col">
    <div class="flex items-center gap-3.5 border-b border-slate-100 bg-[var(--ef-content-card-surface)]/45 px-5 py-3.5 dark:border-slate-800">
      <OrderLineThumbnail :src="line.imageUrl" :alt="line.productTitle" size="md" fallback-icon="i-lucide-package" />
      <div class="min-w-0 flex-1">
        <p class="truncate text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
          {{ line.productTitle }}
        </p>
        <p v-if="line.skuName" class="mt-0.5 truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('pages.orders.lineSku') }}：{{ line.skuName }}
        </p>
      </div>
    </div>

    <div class="space-y-4 p-5">
      <div class="flex flex-wrap items-center gap-3">
        <span class="text-sm font-medium text-[var(--md-sys-color-on-surface)]">{{ t('pages.orders.evaluation.score') }}</span>
        <EvaluationStars v-model:score="score" editable size="lg" />
        <span data-testid="order-evaluation-score-name" class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
          {{ score ? t(`pages.market.evaluations.scoreNames.${score}`) : t('pages.orders.evaluation.scoreRequired') }}
        </span>
      </div>

      <div class="ui-dialog-field-group">
        <label class="ui-dialog-field-label" for="order-eval-content-embedded">{{ t('pages.orders.evaluation.content') }}</label>
        <div class="ui-dialog-field ui-dialog-field--textarea">
          <textarea
            id="order-eval-content-embedded"
            rows="3"
            data-testid="order-evaluation-content"
            :placeholder="t('pages.orders.evaluation.contentPlaceholder')"
            :value="content"
            :maxlength="EVALUATION_CONTENT_MAX_LENGTH"
            class="ui-dialog-field__input"
            @input="content = textOf($event)"
          />
        </div>
      </div>

      <section class="space-y-2">
        <div class="flex items-center justify-between gap-2">
          <h3 class="text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('pages.orders.evaluation.photos') }}
          </h3>
          <span class="text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">{{ imageUrls.length }} / {{ EVALUATION_MAX_IMAGES }}</span>
        </div>
        <div class="flex flex-wrap gap-2">
          <div
            v-for="(url, index) in imageUrls"
            :key="url"
            :data-testid="`order-evaluation-photo-${index}`"
            class="relative size-20 overflow-hidden rounded-xl bg-[var(--ef-content-card-surface)]"
          >
            <img v-if="safeImageUrl(url)" loading="lazy" decoding="async" :src="safeImageUrl(url)" alt="" class="absolute inset-0 size-full object-cover">
            <IconButton
              :data-testid="`order-evaluation-photo-remove-${index}`"
              size="compact"
              variant="overlay"
              :label="t('pages.orders.evaluation.removePhoto', { index: index + 1 })"
              class="absolute right-1 top-1"
              @click="removeImage(index)"
            >
              <UIcon name="i-lucide-x" class="size-3" aria-hidden="true" />
            </IconButton>
          </div>
          <button
            v-if="remainingSlots > 0"
            type="button"
            data-testid="order-evaluation-add-photo"
            :disabled="isUploading || undefined"
            class="grid size-20 place-items-center rounded-xl border border-dashed border-slate-300 text-[var(--md-sys-color-on-surface-variant)] transition hover:border-[var(--md-sys-color-primary)] hover:text-[var(--md-sys-color-primary)] disabled:opacity-60 dark:border-slate-700"
            :aria-label="t('pages.orders.evaluation.addPhoto')"
            @click="fileInput?.click()"
          >
            <UIcon :name="isUploading ? 'i-lucide-loader-2' : 'i-lucide-image-plus'" :class="['size-5', isUploading && 'animate-spin']" />
          </button>
          <input
            ref="fileInput"
            type="file"
            :accept="imageAccept"
            multiple
            class="hidden"
            data-testid="order-evaluation-file"
            @change="pickImages"
          >
        </div>
      </section>

      <label class="flex items-start gap-2.5 rounded-2xl bg-[var(--ef-content-card-surface)]/55 px-3.5 py-2.5 text-sm text-[var(--md-sys-color-on-surface)]">
        <md-checkbox
          data-testid="order-evaluation-anonymous"
          :checked="anonymous || undefined"
          @change="anonymous = ($event.target as HTMLInputElement).checked"
        />
        <span>
          {{ t('pages.orders.evaluation.anonymous') }}
          <span class="block text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.orders.evaluation.anonymousHint') }}</span>
        </span>
      </label>
    </div>

    <footer class="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-[var(--ef-content-card-surface)]/35 px-5 py-3.5 dark:border-slate-800">
      <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.orders.evaluation.finalHint') }}</span>
      <div class="ml-auto flex items-center gap-2">
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="emit('close')">
          {{ t('common.cancel') }}
        </button>
        <button
          type="button"
          data-testid="order-evaluation-submit"
          :disabled="!canSubmit"
          class="ui-dialog-btn ui-dialog-btn--primary"
          @click="submit"
        >
          {{ submitting ? t('pages.orders.evaluation.submitting') : t('pages.orders.evaluation.submit') }}
        </button>
      </div>
    </footer>
  </div>

  <ModalDialog
    v-else-if="!embedded"
    :open="line !== null"
    :title="t('pages.orders.evaluation.title')"
    icon="i-lucide-message-square-heart"
    max-width="34rem"
    data-testid="order-evaluation-dialog"
    @close="emit('close')"
  >
    <div v-if="line" class="space-y-5">
      <div class="rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container)] px-4 py-3 text-sm">
        <p class="break-words font-medium text-[var(--md-sys-color-on-surface)]">
          {{ line.productTitle }}
        </p>
        <p class="mt-0.5 break-words text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('pages.orders.lineSku') }}：{{ line.skuName }}
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-3">
        <span class="text-sm font-medium text-[var(--md-sys-color-on-surface)]">{{ t('pages.orders.evaluation.score') }}</span>
        <EvaluationStars v-model:score="score" editable size="lg" />
        <span data-testid="order-evaluation-score-name" class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
          {{ score ? t(`pages.market.evaluations.scoreNames.${score}`) : t('pages.orders.evaluation.scoreRequired') }}
        </span>
      </div>

      <div class="ui-dialog-field-group">
        <label class="ui-dialog-field-label" for="order-eval-content-modal">{{ t('pages.orders.evaluation.content') }}</label>
        <div class="ui-dialog-field ui-dialog-field--textarea">
          <textarea
            id="order-eval-content-modal"
            rows="4"
            data-testid="order-evaluation-content"
            :placeholder="t('pages.orders.evaluation.contentPlaceholder')"
            :value="content"
            :maxlength="EVALUATION_CONTENT_MAX_LENGTH"
            class="ui-dialog-field__input"
            @input="content = textOf($event)"
          />
        </div>
      </div>

      <section class="space-y-2">
        <div class="flex items-center justify-between gap-2">
          <h3 class="text-sm font-medium text-[var(--md-sys-color-on-surface)]">
            {{ t('pages.orders.evaluation.photos') }}
          </h3>
          <span class="text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">{{ imageUrls.length }} / {{ EVALUATION_MAX_IMAGES }}</span>
        </div>
        <div class="flex flex-wrap gap-2">
          <div
            v-for="(url, index) in imageUrls"
            :key="url"
            :data-testid="`order-evaluation-photo-${index}`"
            class="relative size-20 overflow-hidden rounded-[var(--md-sys-shape-small)] bg-[var(--md-sys-color-surface-container)]"
          >
            <img v-if="safeImageUrl(url)" loading="lazy" decoding="async" :src="safeImageUrl(url)" alt="" class="absolute inset-0 size-full object-cover">
            <IconButton
              :data-testid="`order-evaluation-photo-remove-${index}`"
              size="compact"
              variant="overlay"
              icon="i-lucide-x"
              :label="t('pages.orders.evaluation.removePhoto', { index: index + 1 })"
              class="absolute right-0.5 top-0.5"
              @click="removeImage(index)"
            />
          </div>
          <button
            v-if="remainingSlots > 0"
            type="button"
            data-testid="order-evaluation-add-photo"
            :disabled="isUploading || undefined"
            class="grid size-20 place-items-center rounded-[var(--md-sys-shape-small)] border border-dashed border-[var(--md-sys-color-outline)] text-[var(--md-sys-color-on-surface-variant)] transition hover:text-[var(--md-sys-color-primary)] disabled:opacity-60"
            :aria-label="t('pages.orders.evaluation.addPhoto')"
            @click="fileInput?.click()"
          >
            <UIcon :name="isUploading ? 'i-lucide-loader-2' : 'i-lucide-image-plus'" :class="['size-6', isUploading && 'animate-spin']" />
          </button>
          <input
            ref="fileInput"
            type="file"
            :accept="imageAccept"
            multiple
            class="hidden"
            data-testid="order-evaluation-file"
            @change="pickImages"
          >
        </div>
      </section>

      <label class="flex items-start gap-2 text-sm text-[var(--md-sys-color-on-surface)]">
        <md-checkbox
          data-testid="order-evaluation-anonymous"
          :checked="anonymous || undefined"
          @change="anonymous = ($event.target as HTMLInputElement).checked"
        />
        <span>
          {{ t('pages.orders.evaluation.anonymous') }}
          <span class="block text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.orders.evaluation.anonymousHint') }}</span>
        </span>
      </label>
    </div>

    <template #actions>
      <span class="mr-auto self-center text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.orders.evaluation.finalHint') }}</span>
      <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="emit('close')">
        {{ t('common.cancel') }}
      </button>
      <button
        type="button"
        data-testid="order-evaluation-submit"
        :disabled="!canSubmit"
        class="ui-dialog-btn ui-dialog-btn--primary"
        @click="submit"
      >
        {{ submitting ? t('pages.orders.evaluation.submitting') : t('pages.orders.evaluation.submit') }}
      </button>
    </template>
  </ModalDialog>
</template>
