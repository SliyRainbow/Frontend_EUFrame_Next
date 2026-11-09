<script setup lang="ts">
/**
 * 浏览历史，以及记不记浏览历史的开关。
 *
 * AccountShell 由父路由 /account 提供，本页只渲染右侧主区。
 * 开关放在历史上面：暂停记录、清空历史，都在看得见这些记录的地方做；个性化推荐的开关在推荐设置里。
 * 两份数据都是私人的，只在浏览器里取（见 useViewHistory）。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { definePageMeta, useI18n } from '#imports'
import EmptyState from '../../components/content/common/EmptyState.vue'
import RecommendationPrivacySwitch from '../../components/recommendation/RecommendationPrivacySwitch.vue'
import ViewHistoryList from '../../components/recommendation/ViewHistoryList.vue'
import ModalDialog from '../../components/ui/ModalDialog.vue'
import { useRecommendationPrivacy } from '../../composables/recommendation/useRecommendationPrivacy'
import { useViewHistory } from '../../composables/recommendation/useViewHistory'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useSeo } from '../../composables/ui/useSeo'
import { resolveErrorMessage } from '../../utils/error-message'
import { useAuthSession } from '../../composables/auth/useAuthSession'

definePageMeta({ middleware: 'auth' })

const { t } = useI18n()
const feedback = useFeedback()
const history = useViewHistory()
const privacy = useRecommendationPrivacy()
const confirmingClear = ref(false)
const { sessionKey } = useAuthSession()
watch(sessionKey, () => { confirmingClear.value = false }, { flush: 'sync' })

const loadFailed = computed(() => history.error.value !== null)
const navigationDisabled = computed(() => history.pending.value || history.clearing.value || history.removing.value.length > 0)
const listStart = ref<HTMLElement | null>(null)
async function changePage(page: number) {
  await history.goToPage(page)
  if (!history.error.value) listStart.value?.scrollIntoView({ block: 'start' })
}

async function confirmClear() {
  const removed = await history.clear()
  if (removed === null) return
  confirmingClear.value = false
  feedback.success({ title: t('account.history.cleared', { count: removed }) })
}

onMounted(() => {
  void history.load()
  void privacy.load()
})

useSeo({
  title: () => t('account.history.title'),
  description: () => t('account.history.description'),
  robots: 'noindex,nofollow'
})
</script>

<template>
  <section data-testid="account-history-page" class="space-y-5">
    <header class="flex flex-wrap items-start justify-between gap-3">
      <div class="space-y-1.5">
        <h1 class="text-xl font-bold text-[var(--md-sys-color-on-surface)]">{{ t('account.history.title') }}</h1>
        <p class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('account.history.description') }}
        </p>
      </div>
      <md-outlined-button
        data-testid="account-history-clear"
        :disabled="history.entries.value.length === 0 || history.clearing.value || undefined"
        @click="confirmingClear = true"
      >
        {{ t('account.history.clear') }}
      </md-outlined-button>
    </header>

    <div class="rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)] px-4 py-3.5 sm:px-5">
      <RecommendationPrivacySwitch
        privacy-key="historyEnabled"
        :setting="privacy.setting.value"
        :saving="privacy.saving.value"
        @change="privacy.update"
      />
    </div>

    <div ref="listStart" />
    <div
      v-if="loadFailed"
      data-testid="account-history-error"
      class="flex flex-col items-center gap-3 py-12 text-sm text-[var(--md-sys-color-on-surface-variant)]"
    >
      <p>{{ resolveErrorMessage(history.error.value, t, 'account.history.loadFailed') }}</p>
      <md-outlined-button :disabled="history.pending.value || undefined" @click="history.retry()">
        {{ t('account.history.retry') }}
      </md-outlined-button>
    </div>
    <div v-else-if="history.pending.value || !history.loaded.value" data-testid="account-history-skeleton" class="space-y-3" aria-hidden="true">
      <div v-for="placeholder in 4" :key="placeholder" class="ef-shimmer h-20 w-full rounded-[var(--md-sys-shape-large)]" />
    </div>
    <EmptyState
      v-else-if="history.entries.value.length === 0"
      data-testid="account-history-empty"
      :message="t('account.history.empty')"
    />
    <template v-else>
      <ViewHistoryList
        :entries="history.entries.value"
        :removing="history.removing.value"
        @remove="history.remove"
      />
    </template>
    <nav v-if="history.loaded.value && (history.page.value > 1 || history.hasMore.value)" data-testid="account-history-pagination" :aria-label="t('account.history.pagination')" class="flex flex-wrap items-center justify-between gap-3 text-sm">
      <span>{{ t('account.history.page', { page: history.page.value }) }}</span>
      <div class="flex gap-2">
        <md-outlined-button data-testid="account-history-previous" :disabled="navigationDisabled || history.page.value <= 1 || undefined" @click="changePage(history.page.value - 1)">{{ t('common.pagination.prev') }}</md-outlined-button>
        <md-outlined-button data-testid="account-history-next" :disabled="navigationDisabled || !history.hasMore.value || undefined" @click="changePage(history.page.value + 1)">{{ t('common.pagination.next') }}</md-outlined-button>
      </div>
    </nav>

    <ModalDialog
      :open="confirmingClear"
      data-testid="account-history-clear-dialog"
      :title="t('account.history.clearTitle')"
      @close="confirmingClear = false"
    >
      <div class="space-y-4">
        <p class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('account.history.clearHint') }}
        </p>
        <div class="flex justify-end gap-2">
          <md-outlined-button type="button" @click="confirmingClear = false">{{ t('common.cancel') }}</md-outlined-button>
          <md-filled-button
            data-testid="account-history-clear-confirm"
            :disabled="history.clearing.value || undefined"
            @click="confirmClear"
          >
            {{ t('account.history.clear') }}
          </md-filled-button>
        </div>
      </div>
    </ModalDialog>
  </section>
</template>
