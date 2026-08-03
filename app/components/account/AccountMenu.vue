<script setup lang="ts">
/**
 * 账户中心左栏菜单。
 * 高亮项由父组件按当前路由计算后传入；点击通过 emit 抛出，让父组件决定如何跳转。
 */
import { useI18n } from '#imports'

export type AccountTab = 'profile' | 'security' | 'growth' | 'wallet'

export interface AccountMenuItem {
  key: AccountTab
  to: string
  labelKey: string
  icon: string
}

const MENU_ITEMS: AccountMenuItem[] = [
  { key: 'wallet',   to: '/account/wallet',   labelKey: 'account.menu.wallet',   icon: 'i-lucide-shield' },
  { key: 'profile',  to: '/account/profile',  labelKey: 'account.menu.profile',  icon: 'i-lucide-user' },
  { key: 'security', to: '/account/security', labelKey: 'account.menu.security', icon: 'i-lucide-lock' },
  { key: 'growth',   to: '/account/growth',   labelKey: 'account.menu.growth',   icon: 'i-lucide-medal' }
]

defineProps<{
  active: AccountTab
}>()

const emit = defineEmits<{
  navigate: [item: AccountMenuItem]
}>()

const { t } = useI18n()
</script>

<template>
  <nav
    data-testid="account-menu"
    class="flex flex-col gap-2 rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
  >
    <button
      v-for="item in MENU_ITEMS"
      :key="item.key"
      type="button"
      :class="[
        'flex h-11 w-full items-center justify-between rounded-xl px-3 text-sm font-semibold transition',
        active === item.key
          ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-300'
          : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800'
      ]"
      @click="emit('navigate', item)"
    >
      <span class="flex items-center gap-3">
        <UIcon :name="item.icon" class="size-4" />
        <span>{{ t(item.labelKey) }}</span>
      </span>
      <UIcon name="i-lucide-chevron-right" class="size-3.5 text-slate-300 dark:text-slate-600" />
    </button>
  </nav>
</template>
