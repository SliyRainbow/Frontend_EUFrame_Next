<script setup lang="ts">
/**
 * 用户治理中心（/account/moderation）：
 * - 我的举报：查看提交的举报处理进度、状态筛选、处置说明与时间戳。
 * - 处罚与申诉：查看生效及历史处罚记录、最新申诉状态，并在无待审申诉时发起申诉。
 */
import { defineAsyncComponent, onMounted, reactive, ref, watch } from 'vue'
import { definePageMeta, useI18n, useRoute } from '#imports'
import { useAccountModeration } from '../../composables/moderation/useAccountModeration'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useSeo } from '../../composables/ui/useSeo'
import { useTablist } from '../../composables/ui/useTablist'

const AccountModerationReportsPanel = defineAsyncComponent(() => import('../../components/moderation/AccountModerationReportsPanel.vue'))
const AccountModerationSanctionsPanel = defineAsyncComponent(() => import('../../components/moderation/AccountModerationSanctionsPanel.vue'))

definePageMeta({ middleware: 'auth' })

type ModerationTab = 'reports' | 'sanctions'

const { t } = useI18n()
const route = useRoute()
const feedback = useFeedback()
const moderation = useAccountModeration()

function resolveTab(value: unknown): ModerationTab {
  return value === 'sanctions' ? 'sanctions' : 'reports'
}

const activeTab = ref<ModerationTab>(resolveTab(route.query.tab))
const activatedTabs = reactive<Record<ModerationTab, boolean>>({
  reports: activeTab.value === 'reports',
  sanctions: activeTab.value === 'sanctions'
})

const tabs: ReadonlyArray<{ key: ModerationTab, icon: string, labelKey: string }> = [
  { key: 'reports', icon: 'i-lucide-flag', labelKey: 'account.moderation.tabs.reports' },
  { key: 'sanctions', icon: 'i-lucide-shield-alert', labelKey: 'account.moderation.tabs.sanctions' }
]

function selectTab(key: ModerationTab) {
  activatedTabs[key] = true
  activeTab.value = key
  if (key === 'reports' && !moderation.reportsLoaded.value && !moderation.reportsPending.value) {
    void moderation.loadReports(1)
  } else if (key === 'sanctions' && !moderation.sanctionsLoaded.value && !moderation.sanctionsPending.value) {
    void moderation.loadSanctions()
  }
}

const {
  tablistRef,
  tablistAttrs,
  tabAttrs,
  panelAttrs,
  onKeydown: onTabKeydown
} = useTablist<ModerationTab>({
  keys: tabs.map(tab => tab.key),
  activeKey: activeTab,
  onSelect: selectTab,
  idPrefix: 'moderation',
  isPanelMounted: key => activatedTabs[key]
})

watch(() => route.query.tab, (tab) => {
  if (tab === 'reports' || tab === 'sanctions') {
    selectTab(tab)
  }
})

async function handleSubmitAppeal(sanctionId: string, reason: string): Promise<boolean> {
  const appeal = await moderation.submitAppeal(sanctionId, reason)
  if (!appeal) return false
  feedback.success(t('account.moderation.appeal.submitted'))
  return true
}

onMounted(() => {
  if (activeTab.value === 'sanctions') {
    void moderation.loadSanctions()
  } else {
    void moderation.loadReports(1)
  }
})

useSeo({
  title: () => t('account.moderation.title'),
  description: () => t('account.moderation.description'),
  robots: 'noindex,nofollow'
})
</script>

<template>
  <section data-testid="account-moderation-page" class="ef-account-panel space-y-5 p-5 sm:p-6">
    <header class="space-y-1">
      <h1 class="sr-only">
        {{ t('account.moderation.title') }}
      </h1>
      <p class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('account.moderation.description') }}
      </p>
    </header>

    <div
      ref="tablistRef"
      v-bind="tablistAttrs"
      :aria-label="t('account.moderation.title')"
      class="flex flex-wrap gap-1.5 rounded-2xl bg-[var(--md-sys-color-surface-container)] p-1.5"
      @keydown="onTabKeydown"
    >
      <button
        v-for="tab in tabs"
        :key="tab.key"
        type="button"
        v-bind="tabAttrs(tab.key)"
        :data-testid="`moderation-tab-${tab.key}`"
        class="inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition sm:flex-initial"
        :class="activeTab === tab.key
          ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] shadow-xs'
          : 'text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-[var(--md-sys-color-on-surface)]'"
        @click="selectTab(tab.key)"
      >
        <UIcon :name="tab.icon" class="size-3.5 shrink-0" />
        <span>{{ t(tab.labelKey) }}</span>
      </button>
    </div>

    <div
      v-if="activatedTabs.reports"
      v-show="activeTab === 'reports'"
      v-bind="panelAttrs('reports')"
    >
      <AccountModerationReportsPanel
        :reports="moderation.reports.value"
        :status-filter="moderation.reportStatus.value"
        :page="moderation.reportPage.value"
        :total-pages="moderation.reportTotalPages.value"
        :total-elements="moderation.reportTotalElements.value"
        :loaded="moderation.reportsLoaded.value"
        :pending="moderation.reportsPending.value"
        :error="moderation.reportsError.value"
        @filter="moderation.setReportStatus($event)"
        @page="moderation.goToReportPage($event)"
        @retry="moderation.loadReports()"
      />
    </div>

    <div
      v-if="activatedTabs.sanctions"
      v-show="activeTab === 'sanctions'"
      v-bind="panelAttrs('sanctions')"
    >
      <AccountModerationSanctionsPanel
        :sanctions="moderation.sanctions.value"
        :loaded="moderation.sanctionsLoaded.value"
        :pending="moderation.sanctionsPending.value"
        :error="moderation.sanctionsError.value"
        :submitting-appeal="moderation.appealSubmitting.value"
        :submit-appeal-handler="handleSubmitAppeal"
        @retry="moderation.loadSanctions(true)"
      />
    </div>
  </section>
</template>
