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
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import RecommendationPrivacySwitch from '../../components/recommendation/RecommendationPrivacySwitch.vue'
import ViewHistoryList from '../../components/recommendation/ViewHistoryList.vue'
import ModalDialog from '../../components/ui/ModalDialog.vue'
import { useRecommendationPrivacy } from '../../composables/recommendation/useRecommendationPrivacy'
import { useViewHistory } from '../../composables/recommendation/useViewHistory'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useSeo } from '../../composables/ui/useSeo'
import { resolveErrorMessage } from '../../utils/errorMessage'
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
  <section data-testid="account-history-page" class="ef-account-panel space-y-5 p-5 sm:p-6">
    <header class="flex flex-wrap items-center justify-between gap-3">
      <h1 class="sr-only">{{ t('account.history.title') }}</h1>
      <p class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('account.history.description') }}
      </p>
      <md-outlined-button
        data-testid="account-history-clear"
        :disabled="!history.canClear.value || navigationDisabled || undefined"
        @click="confirmingClear = true"
      >
        {{ t('account.history.clear') }}
      </md-outlined-button>
    </header>

    <div class="ef-account-subcard px-4 py-3.5 sm:px-5">
      <RecommendationPrivacySwitch
        privacy-key="historyEnabled"
        :setting="privacy.setting.value"
        :saving="privacy.saving.value"
        @change="privacy.update"
      />
    </div>

    <div ref="listStart" />
    <LoadErrorState
      v-if="loadFailed"
      data-testid="account-history-error"
      :compact="history.loaded.value"
      :message="resolveErrorMessage(history.error.value, t, 'account.history.loadFailed')"
      :retry-label="t('account.history.retry')"
      retry-test-id="account-history-retry"
      :pending="history.pending.value"
      @retry="history.retry()"
    />
    <div v-if="!history.loaded.value && !loadFailed" data-testid="account-history-skeleton" class="space-y-3" aria-hidden="true">
      <div v-for="placeholder in 4" :key="placeholder" class="ef-shimmer h-20 w-full rounded-[var(--md-sys-shape-large)]" />
    </div>
    <EmptyState
      v-else-if="history.loaded.value && history.entries.value.length === 0"
      plain
      icon="i-lucide-history"
      data-testid="account-history-empty"
      :message="t('account.history.empty')"
    />
    <template v-else-if="history.loaded.value">
      <ViewHistoryList
        :entries="history.entries.value"
        :removing="history.removing.value"
        @remove="history.remove"
      />
    </template>
    <nav
      v-if="history.loaded.value && (history.page.value > 1 || history.hasMore.value)"
      data-testid="account-history-pagination"
      :aria-label="t('account.history.pagination')"
      class="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-sm text-[var(--md-sys-color-on-surface-variant)] dark:border-slate-800"
    >
      <span class="text-xs font-medium sm:text-sm">{{ t('account.history.page', { page: history.page.value }) }}</span>
      <div class="flex gap-2">
        <md-outlined-button data-testid="account-history-previous" :disabled="navigationDisabled || history.page.value <= 1 || undefined" @click="changePage(history.page.value - 1)">{{ t('common.pagination.prev') }}</md-outlined-button>
        <md-outlined-button data-testid="account-history-next" :disabled="navigationDisabled || !history.hasMore.value || undefined" @click="changePage(history.page.value + 1)">{{ t('common.pagination.next') }}</md-outlined-button>
      </div>
    </nav>

    <ModalDialog
      :open="confirmingClear"
      data-testid="account-history-clear-dialog"
      icon="i-lucide-trash-2"
      :title="t('account.history.clearTitle')"
      max-width="24rem"
      @close="confirmingClear = false"
    >
      <p class="m-0 text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('account.history.clearHint') }}
      </p>
      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="confirmingClear = false">
          {{ t('common.cancel') }}
        </button>
        <button
          type="button"
          data-testid="account-history-clear-confirm"
          :disabled="history.clearing.value"
          class="ui-dialog-btn ui-dialog-btn--danger"
          @click="confirmClear"
        >
          {{ t('account.history.clear') }}
        </button>
      </template>
    </ModalDialog>
  </section>
</template>
