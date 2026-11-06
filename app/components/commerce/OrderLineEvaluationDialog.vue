<script setup lang="ts">
/**
 * 给一条订单行写评价：打分、写几句、晒图、选匿名。
 *
 * <p>一条订单行只能评一次、写下即定稿（后端同样如此）：没有草稿也没有修改，
 * 提交按钮旁明说"提交后不能修改"，免得买家以为还能回来改。</p>
 *
 * <p>星数必须亲手点，不预选五星：预选会把"懒得改"记成"非常满意"，
 * 评分就不再是买家的意见了。</p>
 *
 * <p>误点遮罩关掉对话框时，写了一半的内容留着——再打开同一行还在；
 * 换一行才清空。晒图走站内通用上传（与评论贴图同一个 useFileUpload），
 * 地址合法性由后端 EvaluationImages 把关。</p>
 */
import { computed, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import ModalDialog from '../ui/ModalDialog.vue'
import EvaluationStars from './EvaluationStars.vue'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useFileUpload } from '../../composables/ui/useFileUpload'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useRequestScope } from '../../composables/ui/useRequestScope'
import { safeImageUrl } from '../../composables/ui/useSafeUrl'
import { ApiError } from '../../services/http'
import { submitEvaluation } from '../../features/commerce/api/product-evaluation'
import {
  EVALUATION_CONTENT_MAX_LENGTH,
  EVALUATION_MAX_IMAGES,
  type MyEvaluation
} from '../../features/commerce/model/evaluation'
import type { OrderLine } from '../../features/commerce/model/order'

const props = defineProps<{
  orderId: string
  /** 正在评价的那一行；null 即对话框关闭。 */
  line: OrderLine | null
}>()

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
const fileInput = ref<HTMLInputElement | null>(null)
const { sessionKey } = useAuthSession()
const owner = computed(() => JSON.stringify([sessionKey.value, props.orderId]))
const identity = computed(() => JSON.stringify([owner.value, props.line?.id ?? null]))
const requests = useRequestScope(identity)
watch(identity, () => { submitting.value = false }, { flush: 'sync' })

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
const canSubmit = computed(() => props.line !== null && score.value >= 1 && !submitting.value && !uploading.value)

function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}

async function pickImages(event: Event) {
  const input = event.target as HTMLInputElement
  const picked = [...(input.files ?? [])]
  input.value = ''
  if (!props.line || uploading.value) return
  const request = requests.begin()
  const accepted = picked.slice(0, remainingSlots.value)
  if (accepted.length < picked.length) {
    feedback.warning(t('pages.orders.evaluation.photoLimit', { max: EVALUATION_MAX_IMAGES }))
  }
  // 逐张传：一张失败不影响其余几张，顺序也与选择顺序一致
  try {
    for (const file of accepted) {
      if (!request.current()) return
      try {
        const url = await upload(file)
        if (!request.current()) return
        if (imageUrls.value.length < EVALUATION_MAX_IMAGES) imageUrls.value = [...imageUrls.value, url]
      } catch (error) {
        if (!request.current() || (error instanceof DOMException && error.name === 'AbortError')) return
        // 接口错误全局钩子已提示；类型/大小这类本地校验不经过钩子，要自己说
        if (!(error instanceof ApiError)) feedback.error(error instanceof Error ? error : t('pages.orders.operationFailed'))
      }
    }
  } finally { request.finish() }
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
  <ModalDialog
    :open="line !== null"
    :title="t('pages.orders.evaluation.title')"
    icon="i-lucide-message-square-heart"
    max-width="34rem"
    data-testid="order-evaluation-dialog"
    @close="emit('close')"
  >
    <div v-if="line" class="space-y-5">
      <div class="rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container)] px-4 py-3 text-sm">
        <p class="break-words font-medium text-[var(--md-sys-color-on-surface)]">{{ line.productTitle }}</p>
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

      <md-outlined-text-field
        class="w-full"
        type="textarea"
        rows="4"
        data-testid="order-evaluation-content"
        :label="t('pages.orders.evaluation.content')"
        :placeholder="t('pages.orders.evaluation.contentPlaceholder')"
        :value="content"
        :maxlength="EVALUATION_CONTENT_MAX_LENGTH"
        @input="content = valueFromEvent($event)"
      />

      <section class="space-y-2">
        <div class="flex items-center justify-between gap-2">
          <h3 class="text-sm font-medium text-[var(--md-sys-color-on-surface)]">{{ t('pages.orders.evaluation.photos') }}</h3>
          <span class="text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">{{ imageUrls.length }} / {{ EVALUATION_MAX_IMAGES }}</span>
        </div>
        <div class="flex flex-wrap gap-2">
          <div
            v-for="(url, index) in imageUrls"
            :key="url"
            :data-testid="`order-evaluation-photo-${index}`"
            class="relative size-20 overflow-hidden rounded-[var(--md-sys-shape-small)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)]"
          >
            <img v-if="safeImageUrl(url)" :src="safeImageUrl(url)" alt="" class="absolute inset-0 size-full object-cover">
            <button
              type="button"
              :data-testid="`order-evaluation-photo-remove-${index}`"
              :aria-label="t('pages.orders.evaluation.removePhoto', { index: index + 1 })"
              class="absolute right-0.5 top-0.5 grid size-6 place-items-center rounded-full bg-black/55 text-white transition hover:bg-black/75"
              @click="removeImage(index)"
            >
              <UIcon name="i-lucide-x" class="size-3.5" />
            </button>
          </div>
          <button
            v-if="remainingSlots > 0"
            type="button"
            data-testid="order-evaluation-add-photo"
            :disabled="uploading || undefined"
            class="grid size-20 place-items-center rounded-[var(--md-sys-shape-small)] border border-dashed border-[var(--md-sys-color-outline)] text-[var(--md-sys-color-on-surface-variant)] transition hover:border-[var(--md-sys-color-primary)] hover:text-[var(--md-sys-color-primary)] disabled:opacity-60"
            :aria-label="t('pages.orders.evaluation.addPhoto')"
            @click="fileInput?.click()"
          >
            <UIcon :name="uploading ? 'i-lucide-loader-2' : 'i-lucide-image-plus'" :class="['size-6', uploading && 'animate-spin']" />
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
      <md-text-button @click="emit('close')">{{ t('common.cancel') }}</md-text-button>
      <md-filled-button
        data-testid="order-evaluation-submit"
        :disabled="!canSubmit || undefined"
        @click="submit"
      >
        {{ submitting ? t('pages.orders.evaluation.submitting') : t('pages.orders.evaluation.submit') }}
      </md-filled-button>
    </template>
  </ModalDialog>
</template>
