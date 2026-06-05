<script setup lang="ts">
/**
 * 账户中心整体外壳——只负责"装配"。
 *
 * 由 [AccountHero](./AccountHero.vue)（顶部 hero + 上传/裁剪交互）、
 * [AccountStatsCard](./AccountStatsCard.vue)、[AccountWalletCard](./AccountWalletCard.vue)、
 * [AccountMenu](./AccountMenu.vue) 组合而成；
 * profile 加载副作用下沉到 [useCurrentUserProfile](../../composables/user/useCurrentUserProfile.ts)
 * 的 autoLoad 选项里，本组件不再写 onMounted/watch。
 *
 * 仍保留在这里的两件事：
 * - 移动端 hub 切换：路径正好是 /account 时显示左栏，进入子路由时切换到右栏 + 返回栏
 * - 路由 → 高亮菜单项 / 子页过渡方向 的小计算
 */
import { computed } from 'vue'
import { useI18n, useRoute, useRouter } from '#imports'
import AccountHero from './AccountHero.vue'
import AccountMenu, { type AccountMenuItem, type AccountTab } from './AccountMenu.vue'
import AccountStatsCard from './AccountStatsCard.vue'
import AccountWalletCard from './AccountWalletCard.vue'
import { useCurrentUserProfile } from '../../composables/user/useCurrentUserProfile'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const { profile } = useCurrentUserProfile({ autoLoad: true })

const activeKey = computed<AccountTab>(() => {
  const seg = route.path.split('/')[2] ?? ''
  if (seg === 'profile' || seg === 'security' || seg === 'growth' || seg === 'wallet') {
    return seg
  }
  return 'wallet'
})

/** 移动端 hub 路由判定：路径正好是 /account（结尾可带 /） */
const isAccountHub = computed(() => {
  const p = route.path.replace(/\/$/, '')
  return p === '/account'
})

/** 进入子页向左滑入，回 hub 向右滑入 */
const transitionName = computed(() => isAccountHub.value ? 'page-slide-back' : 'page-slide-forward')

const activeMenuLabelKey = computed(() => {
  switch (activeKey.value) {
    case 'profile':  return 'account.menu.profile'
    case 'security': return 'account.menu.security'
    case 'growth':   return 'account.menu.growth'
    case 'wallet':   return 'account.menu.wallet'
    default:         return 'account.title'
  }
})

function navigate(item: AccountMenuItem) {
  if (router.currentRoute.value.path === item.to) return
  void router.push(item.to)
}

function openWallet() {
  if (router.currentRoute.value.path === '/account/wallet') return
  void router.push('/account/wallet')
}

function backToHub() {
  void router.push('/account')
}
</script>

<template>
  <section data-testid="account-shell" class="mx-auto w-full max-w-6xl space-y-4">
    <!-- hero：移动端在子页时隐藏，桌面端始终显示 -->
    <div :class="[isAccountHub ? 'block' : 'hidden lg:block']">
      <AccountHero :profile="profile" />
    </div>

    <div class="grid gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <aside
        :class="[
          'space-y-4',
          isAccountHub ? 'block' : 'hidden lg:block'
        ]"
      >
        <AccountStatsCard :profile="profile" />
        <AccountWalletCard :profile="profile" @open="openWallet" />
        <AccountMenu :active="activeKey" @navigate="navigate" />
      </aside>

      <main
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
            {{ t(activeMenuLabelKey) }}
          </h2>
        </div>

        <Transition :name="transitionName" mode="out-in">
          <div :key="route.path">
            <slot />
          </div>
        </Transition>
      </main>
    </div>
  </section>
</template>
