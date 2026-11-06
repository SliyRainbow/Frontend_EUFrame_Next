<script setup lang="ts">
/**
 * 商户平台 · 评价：看本店收到的评价，逐条回复。
 *
 * 商户对评价只有回复权——不能删、不能改、不能屏蔽，页面上也就没有这些按钮。
 * 回复写下即定稿（后端同样只允许一次），所以回复框旁明说"发出后不能修改"。
 *
 * 匿名评价在这里同样看不到作者：匿名是对所有人匿名，包括卖家
 * （服务端对商户视图不下发作者，这里没有"藏"的动作）。
 *
 * 系统默认好评没有「回复」：买家什么也没说，服务端也不收（它们本就不在「待回复」里）。
 * 店铺被平台停用时也没有「回复」：停用的店只读，后端同样拒绝。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { definePageMeta, useI18n } from '#imports'
import EmptyState from '../../components/content/common/EmptyState.vue'
import PaginationBar from '../../components/shared/PaginationBar.vue'
import EvaluationItem from '../../components/commerce/EvaluationItem.vue'
import MerchantSuspendedNotice from '../../components/merchant/MerchantSuspendedNotice.vue'
import { useMerchantEvaluations } from '../../composables/commerce/useMerchantEvaluations'
import { useMerchantWorkspace } from '../../composables/commerce/useMerchantWorkspace'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useSeo } from '../../composables/ui/useSeo'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import {
  EVALUATION_REPLY_MAX_LENGTH,
  type EvaluationReplyFilter
} from '../../features/commerce/model/evaluation'

definePageMeta({ layout: 'merchant', middleware: ['merchant'] })

const { t } = useI18n()
const feedback = useFeedback()
const evaluations = useMerchantEvaluations()
const merchant = useMerchantWorkspace()

/** 「待回复」排在「全部」后面第一个：它是店主来这一页要处理的事。 */
const REPLY_FILTERS: EvaluationReplyFilter[] = ['all', 'unreplied', 'replied']

/** 同一时间只展开一个回复框：写到一半点开另一条，前一条的草稿会被丢掉，不如不让它发生。 */
const replyingId = ref<string | null>(null)
const replyDraft = ref('')
const replyReady = computed(() => replyDraft.value.trim().length > 0)
const { sessionKey } = useAuthSession()
watch([sessionKey, evaluations.replied, evaluations.page], () => {
  replyingId.value = null
  replyDraft.value = ''
}, { flush: 'sync' })

function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}

function startReply(evaluationId: string) {
  replyingId.value = evaluationId
  replyDraft.value = ''
}

async function submitReply() {
  const evaluationId = replyingId.value
  if (!evaluationId || !replyReady.value) return
  try {
    if (await evaluations.replyTo(evaluationId, replyDraft.value.trim())) {
      replyingId.value = null
      feedback.success(t('merchant.evaluations.replied'))
    }
  } catch {
    // 重复回复（409）、店铺被停用等由全局错误钩子提示；草稿留着
  }
}

onMounted(() => {
  void evaluations.refresh()
})

useSeo({ title: () => t('merchant.evaluations.title'), robots: 'noindex,nofollow' })
</script>

<template>
  <section data-testid="merchant-evaluations-page" class="space-y-5">
    <header class="space-y-1.5">
      <h1 class="text-xl font-bold text-[var(--md-sys-color-on-surface)]">{{ t('merchant.evaluations.title') }}</h1>
      <p class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('merchant.evaluations.description') }}
      </p>
    </header>

    <MerchantSuspendedNotice />

    <div data-testid="merchant-evaluations-filters" class="flex flex-wrap gap-2">
      <md-filter-chip
        v-for="filter in REPLY_FILTERS"
        :key="filter"
        :data-testid="`merchant-evaluations-filter-${filter}`"
        :label="t(`merchant.evaluations.filters.${filter}`)"
        :selected="evaluations.replied.value === filter || undefined"
        @click="evaluations.filterBy(filter)"
      />
    </div>

    <div v-if="evaluations.failed.value" role="alert" class="space-y-3 text-sm">
      <p>{{ t('common.loadFailed') }}</p>
      <md-text-button data-testid="merchant-evaluations-retry" @click="evaluations.refresh">{{ t('common.retry') }}</md-text-button>
    </div>
    <div v-else-if="!evaluations.loaded.value" data-testid="merchant-evaluations-skeleton" class="space-y-3" aria-hidden="true">
      <div v-for="placeholder in 3" :key="placeholder" class="ef-shimmer h-28 rounded-[var(--md-sys-shape-large)]" />
    </div>

    <EmptyState
      v-else-if="evaluations.evaluations.value.length === 0"
      data-testid="merchant-evaluations-empty"
      :message="t(`merchant.evaluations.empty.${evaluations.replied.value}`)"
    />

    <div v-else class="space-y-3">
      <div class="divide-y divide-[var(--md-sys-color-outline-variant)] rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)] px-4">
        <EvaluationItem
          v-for="evaluation in evaluations.evaluations.value"
          :key="evaluation.id"
          :evaluation="evaluation"
          show-product
        >
          <template v-if="!merchant.suspended.value && !evaluation.reply && !evaluation.systemDefault" #footer>
            <form
              v-if="replyingId === evaluation.id"
              :data-testid="`merchant-evaluation-reply-form-${evaluation.id}`"
              class="space-y-2"
              @submit.prevent="submitReply"
            >
              <md-outlined-text-field
                class="w-full"
                type="textarea"
                rows="3"
                data-testid="merchant-evaluation-reply-content"
                :label="t('merchant.evaluations.replyLabel')"
                :value="replyDraft"
                :maxlength="EVALUATION_REPLY_MAX_LENGTH"
                @input="replyDraft = valueFromEvent($event)"
              />
              <div class="flex flex-wrap items-center justify-end gap-2">
                <span class="mr-auto text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('merchant.evaluations.finalHint') }}</span>
                <md-text-button type="button" @click="replyingId = null">{{ t('common.cancel') }}</md-text-button>
                <md-filled-button
                  type="submit"
                  data-testid="merchant-evaluation-reply-submit"
                  :disabled="!replyReady || evaluations.busyId.value !== null || undefined"
                >
                  {{ t('merchant.evaluations.submitReply') }}
                </md-filled-button>
              </div>
            </form>
            <div v-else class="flex justify-end">
              <md-text-button :data-testid="`merchant-evaluation-reply-${evaluation.id}`" @click="startReply(evaluation.id)">
                <!-- eslint-disable-next-line vue/no-deprecated-slot-attribute -- the Material Web custom element reads the native slot. -->
                <UIcon slot="icon" name="i-lucide-reply" class="size-4" />
                {{ t('merchant.evaluations.reply') }}
              </md-text-button>
            </div>
          </template>
        </EvaluationItem>
      </div>

      <PaginationBar
        v-if="evaluations.totalPages.value > 1"
        data-testid="merchant-evaluations-pagination"
        :current="evaluations.page.value"
        :total-pages="evaluations.totalPages.value"
        :total-elements="evaluations.totalElements.value"
        :disabled="evaluations.pending.value"
        @change="evaluations.goToPage"
      />
    </div>
  </section>
</template>
