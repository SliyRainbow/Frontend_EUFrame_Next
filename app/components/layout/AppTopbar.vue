<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n, useRouter } from '#imports'
import CheckInPopover from './CheckInPopover.vue'
import TopbarSearch from './TopbarSearch.vue'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useMessageCenter } from '../../composables/messaging/useMessageCenter'
import { useSiteSettings } from '../../composables/system/useSiteSettings'

const { t } = useI18n()
const router = useRouter()
const { isAuthenticated } = useAuthSession()
const { unreadTotal, hasUnread, refreshUnreadTotal } = useMessageCenter()
const siteSettings = useSiteSettings()

const props = defineProps<{
  /** 管理端顶栏：搜索切到设置项，并隐藏签到 / 上传。 */
  admin?: boolean
}>()

const emit = defineEmits<{
  toggleMobileSidebar: []
}>()

const searchRef = ref<InstanceType<typeof TopbarSearch> | null>(null)

function openMobileSearch() {
  searchRef.value?.open()
}

function goMessages() {
  void router.push('/messages')
}

// 兜底轮询：当 STOMP 暂时连不上 / 重连还在排队时，靠 REST 把角标拉回来。
// 用一个长间隔（60s）保证不会增加额外负担；socket 一接通就由推送驱动，轮询只是兜底。
let pollTimer: ReturnType<typeof setInterval> | null = null
function startPolling() {
  if (pollTimer || typeof window === 'undefined') return
  pollTimer = setInterval(() => {
    if (isAuthenticated.value) void refreshUnreadTotal()
  }, 60_000)
}
function stopPolling() {
  if (!pollTimer) return
  clearInterval(pollTimer)
  pollTimer = null
}

// 登录/登出启停统一由 user-business-lifecycle.client.ts 管理；顶栏只保留 REST 兜底轮询。
onMounted(startPolling)
onBeforeUnmount(stopPolling)
</script>

<template>
  <header
    data-testid="app-topbar"
    class="flex h-16 items-center gap-3 border-b border-slate-200 bg-white px-4 dark:border-slate-800 dark:bg-slate-900 sm:gap-4 sm:px-5"
  >
    <md-icon-button
      data-testid="topbar-mobile-menu"
      type="button"
      class="grid size-10 shrink-0 place-items-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
      :aria-label="t('common.menu')"
      @click="emit('toggleMobileSidebar')"
    >
      <UIcon name="i-lucide-menu" class="size-5" />
    </md-icon-button>
    <TopbarSearch v-if="props.admin || siteSettings.isModuleEnabled('search')" ref="searchRef" :admin="props.admin" />

    <div class="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
      <md-icon-button
        v-if="props.admin || siteSettings.isModuleEnabled('search')"
        data-testid="topbar-mobile-search"
        type="button"
        class="grid size-10 shrink-0 place-items-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800 sm:hidden"
        :aria-label="t('topbar.searchPlaceholder')"
        @click="openMobileSearch"
      >
        <UIcon name="i-lucide-search" class="size-5" />
      </md-icon-button>
      <CheckInPopover v-if="!props.admin" />
      <md-icon-button
        data-testid="notification-button"
        type="button"
        class="relative hidden size-10 place-items-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800 sm:grid"
        :aria-label="t('topbar.notifications')"
        @click="goMessages"
      >
        <UIcon name="i-lucide-bell" class="size-5" />
        <span
          v-if="hasUnread"
          data-testid="notification-badge"
          class="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white dark:ring-slate-900"
        >
          {{ unreadTotal > 99 ? '99+' : unreadTotal }}
        </span>
      </md-icon-button>
      <md-filled-button v-if="!props.admin" data-testid="upload-button" type="button" :aria-label="t('topbar.upload')" class="h-10 shrink-0 px-4 text-[0.9375rem] sm:px-5">
        <!-- eslint-disable-next-line vue/no-deprecated-slot-attribute -- the Material Web custom element reads the native slot. -->
        <UIcon slot="icon" name="i-lucide-upload" class="size-5" />
        <span data-testid="upload-button-label" class="hidden md:inline">{{ t('topbar.upload') }}</span>
      </md-filled-button>
    </div>
  </header>
</template>
