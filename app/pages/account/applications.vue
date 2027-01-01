<script setup lang="ts">
/**
 * 开发者与访问凭证中心：统一承载 OAuth 2.0 接入应用、个人脚本访问令牌（PAT）与已授权外部应用管理。
 *
 * 采用首次激活挂载 + `v-show` 保活切换，确保用户在页签间核对参数时不会丢失一次性签发的
 * `clientSecret` / `PAT` 明文，同时避免切回已访问页签时重复触发列表请求。
 */
import { defineAsyncComponent, reactive, ref } from 'vue'
import { useI18n } from '#imports'
import { documentationRoutes } from '../../config/documentation'
import { useSeo } from '../../composables/ui/useSeo'
import { useTablist } from '../../composables/ui/useTablist'
import DeveloperOAuthAppsPanel from '../../components/account/developer/DeveloperOAuthAppsPanel.vue'

const DeveloperAuthorizedAppsPanel = defineAsyncComponent(() => import('../../components/account/developer/DeveloperAuthorizedAppsPanel.vue'))
const DeveloperPersonalTokensPanel = defineAsyncComponent(() => import('../../components/account/developer/DeveloperPersonalTokensPanel.vue'))

type CredentialTab = 'applications' | 'tokens' | 'authorized'

const { t } = useI18n()
const activeTab = ref<CredentialTab>('applications')
const activatedTabs = reactive<Record<CredentialTab, boolean>>({
  applications: true,
  tokens: false,
  authorized: false
})

const tabs: ReadonlyArray<{ key: CredentialTab, icon: string, labelKey: string }> = [
  { key: 'applications', icon: 'i-lucide-terminal', labelKey: 'developer.tabs.applications' },
  { key: 'tokens', icon: 'i-lucide-key-round', labelKey: 'developer.tabs.tokens' },
  { key: 'authorized', icon: 'i-lucide-shield-check', labelKey: 'developer.tabs.authorized' }
]

function selectTab(key: CredentialTab) {
  activatedTabs[key] = true
  activeTab.value = key
}

const {
  tablistRef,
  tablistAttrs,
  tabAttrs,
  panelAttrs,
  onKeydown: onTabKeydown
} = useTablist<CredentialTab>({
  keys: tabs.map(tab => tab.key),
  activeKey: activeTab,
  onSelect: selectTab,
  idPrefix: 'developer',
  isPanelMounted: key => activatedTabs[key]
})

useSeo({ title: () => t('developer.title'), robots: 'noindex,nofollow' })
</script>

<template>
  <section data-testid="account-applications-page" class="ef-account-panel space-y-5 p-5 sm:p-6">
    <header class="flex flex-wrap items-start justify-between gap-3">
      <div class="max-w-2xl space-y-1">
        <h1 class="sr-only">
          {{ t('developer.title') }}
        </h1>
        <p class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('developer.description') }}
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <NuxtLink
          :to="documentationRoutes.openApi"
          class="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-[var(--ef-content-card-surface)] px-3.5 text-xs font-semibold text-[var(--md-sys-color-primary)] transition hover:bg-[var(--md-sys-color-secondary-container)] hover:text-[var(--md-sys-color-on-secondary-container)]"
        >
          <UIcon name="i-lucide-book-open" class="size-3.5" />
          <span>{{ t('developer.docs') }}</span>
        </NuxtLink>

        <a
          href="/api/v1/openapi.json"
          class="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-[var(--ef-content-card-surface)] px-3.5 text-xs font-semibold text-[var(--md-sys-color-primary)] transition hover:bg-[var(--md-sys-color-secondary-container)] hover:text-[var(--md-sys-color-on-secondary-container)]"
        >
          <UIcon name="i-lucide-file-json" class="size-3.5" />
          <span>{{ t('developer.spec') }}</span>
        </a>
      </div>
    </header>

    <div
      ref="tablistRef"
      v-bind="tablistAttrs"
      :aria-label="t('developer.title')"
      class="flex flex-wrap gap-1.5 rounded-2xl bg-[var(--md-sys-color-surface-container)] p-1.5"
      @keydown="onTabKeydown"
    >
      <button
        v-for="tab in tabs"
        :key="tab.key"
        type="button"
        v-bind="tabAttrs(tab.key)"
        :data-testid="`developer-tab-${tab.key}`"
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
      v-if="activatedTabs.applications"
      v-show="activeTab === 'applications'"
      v-bind="panelAttrs('applications')"
    >
      <DeveloperOAuthAppsPanel />
    </div>

    <div
      v-if="activatedTabs.tokens"
      v-show="activeTab === 'tokens'"
      v-bind="panelAttrs('tokens')"
    >
      <DeveloperPersonalTokensPanel />
    </div>

    <div
      v-if="activatedTabs.authorized"
      v-show="activeTab === 'authorized'"
      v-bind="panelAttrs('authorized')"
    >
      <DeveloperAuthorizedAppsPanel />
    </div>
  </section>
</template>
