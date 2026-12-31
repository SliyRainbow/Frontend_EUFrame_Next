<script setup lang="ts">
/**
 * 账户中心整体外壳——只负责"装配"。
 *
 * 由 [AccountHero](./AccountHero.vue)（顶部 hero + 上传/裁剪交互）、
 * [AccountStatsCard](./AccountStatsCard.vue)、[AccountWalletCard](./AccountWalletCard.vue)、
 * [AccountMenu](./AccountMenu.vue) 组合而成；并成一项的几页（浏览与推荐、账号设置）在主区顶上
 * 由 [AccountSectionTabs](./AccountSectionTabs.vue) 切换；
 * profile 加载副作用下沉到 [useCurrentUserProfile](../../composables/user/useCurrentUserProfile.ts)
 * 的 autoLoad 选项里，本组件不再写 onMounted/watch。
 */
import { computed } from 'vue'
import { useI18n, useRoute, useRouter } from '#imports'
import AccountHero from './AccountHero.vue'
import AccountMenu from './AccountMenu.vue'
import AccountSectionTabs from './AccountSectionTabs.vue'
import AccountStatsCard from './AccountStatsCard.vue'
import AccountWalletCard from './AccountWalletCard.vue'
import {
  ACCOUNT_WALLET_ITEM,
  accountRouteSegment,
  isOnAccountMenuItem,
  resolveAccountMenuItem,
  resolveVisibleAccountMenuItems,
  type AccountMenuItem
} from '../../config/accountNavigation'
import { useSiteSettings } from '../../composables/system/useSiteSettings'
import { useCurrentUserProfile } from '../../composables/user/useCurrentUserProfile'
import { useWalletNavigation } from '../../composables/user/useWalletNavigation'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const siteSettings = useSiteSettings()
const { profile } = useCurrentUserProfile({ autoLoad: true })
const { openWallet } = useWalletNavigation()

const visibleMenuItems = computed(() => resolveVisibleAccountMenuItems(siteSettings.modules.value))
const activeItem = computed(() => resolveAccountMenuItem(route.path, visibleMenuItems.value))
const activeSegment = computed(() => accountRouteSegment(route.path))

/** 移动端 hub 路由判定：路径正好是 /account（结尾可带 /） */
const isAccountHub = computed(() => {
  const p = route.path.replace(/\/$/, '')
  return p === '/account'
})

/** 进入子页向左滑入，回 hub 向右滑入 */
const transitionName = computed(() => isAccountHub.value ? 'page-slide-back' : 'page-slide-forward')

function navigate(item: AccountMenuItem) {
  if (isOnAccountMenuItem(item, router.currentRoute.value.path)) return
  void router.push(item.to)
}

function backToHub() {
  void router.push('/account')
}
</script>

<template>
  <section data-testid="account-shell" class="mx-auto w-full max-w-[88rem] space-y-4">
    <!-- hero：移动端在子页时隐藏，桌面端始终显示 -->
    <div :class="[isAccountHub ? 'block' : 'hidden lg:block']">
      <AccountHero :profile="profile" />
    </div>

    <div class="grid gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <aside
        :aria-label="t('account.sidebarLabel')"
        :class="[
          'space-y-4',
          isAccountHub ? 'block' : 'hidden lg:block'
        ]"
      >
        <AccountStatsCard :profile="profile" />
        <AccountWalletCard
          :profile="profile"
          :active="activeItem.key === 'wallet'"
          @open="openWallet"
          @navigate="navigate(ACCOUNT_WALLET_ITEM)"
        />
        <AccountMenu :active="activeItem.key" :items="visibleMenuItems" @navigate="navigate" />
      </aside>

      <div
        data-testid="account-shell-content"
        :class="[
          'min-w-0 overflow-hidden',
          isAccountHub ? 'hidden lg:block' : 'block'
        ]"
      >
        <div class="mb-3 flex items-center gap-2 lg:hidden">
          <button
            type="button"
            class="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            @click="backToHub"
          >
            <UIcon name="i-lucide-chevron-left" class="size-4" />
            <span>{{ t('account.title') }}</span>
          </button>
          <h2 class="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
            {{ t(activeItem.labelKey) }}
          </h2>
        </div>

        <AccountSectionTabs
          v-if="activeItem.pages"
          :pages="activeItem.pages"
          :active="activeSegment"
          :label="t(activeItem.labelKey)"
        />

        <Transition :name="transitionName" mode="out-in">
          <div :key="route.path">
            <slot />
          </div>
        </Transition>
      </div>
    </div>
  </section>
</template>
