<script setup lang="ts">
/**
 * 账户中心左栏双层导航：
 * - 上卡（1×4 MD3 图标宫格）：高频个人权益与交易（我的等级、内容权限、个性装扮、订单售后）
 * - 下卡（3 行列表）：偏好与账号管理（浏览与推荐、账号设置、商户入驻）
 *
 * 唯一事实源来自 [accountNavigation](../../config/accountNavigation.ts)；
 * 「我的资产」已收敛至上方 [AccountWalletCard](./AccountWalletCard.vue) 标题入口，避免左栏重复出现。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import {
  ACCOUNT_MENU_ITEMS,
  type AccountMenuItem,
  type AccountSection
} from '../../config/accountNavigation'

const props = withDefaults(defineProps<{
  active: AccountSection
  items?: readonly AccountMenuItem[]
}>(), {
  items: () => ACCOUNT_MENU_ITEMS
})

const emit = defineEmits<{
  navigate: [item: AccountMenuItem]
}>()

const { t } = useI18n()
const gridItems = computed(() => props.items.filter(item => item.group === 'grid'))
const listItems = computed(() => props.items.filter(item => item.group === 'list'))
const gridColsClass = computed(() => {
  switch (gridItems.value.length) {
    case 1: return 'grid-cols-1'
    case 2: return 'grid-cols-2'
    case 3: return 'grid-cols-3'
    default: return 'grid-cols-4'
  }
})
</script>

<template>
  <nav
    data-testid="account-menu"
    :aria-label="t('account.title')"
    class="space-y-4"
  >
    <div
      v-if="gridItems.length > 0"
      data-testid="account-menu-grid"
      class="ef-account-panel px-2.5 py-3.5"
    >
      <div :class="['grid gap-1', gridColsClass]">
        <button
          v-for="item in gridItems"
          :key="item.key"
          type="button"
          :data-testid="`account-menu-item-${item.key}`"
          :aria-label="t(item.labelKey)"
          :aria-current="active === item.key ? 'page' : undefined"
          class="group flex min-w-0 flex-col items-center gap-1.5 rounded-2xl px-1 py-1.5 text-center transition focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)]"
          @click="emit('navigate', item)"
        >
          <span
            :class="[
              'grid size-10 place-items-center rounded-2xl transition',
              active === item.key
                ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                : 'bg-[var(--ef-content-card-surface)] text-[var(--md-sys-color-on-surface-variant)] group-hover:bg-[var(--md-sys-color-secondary-container)] group-hover:text-[var(--md-sys-color-on-secondary-container)]'
            ]"
          >
            <UIcon :name="item.icon" class="size-5" />
          </span>
          <span
            :class="[
              'max-w-full truncate text-xs leading-tight transition',
              active === item.key
                ? 'font-bold text-[var(--md-sys-color-primary)]'
                : 'font-medium text-[var(--md-sys-color-on-surface)] group-hover:text-[var(--md-sys-color-primary)]'
            ]"
          >
            {{ t(item.shortLabelKey ?? item.labelKey) }}
          </span>
        </button>
      </div>
    </div>

    <div
      v-if="listItems.length > 0"
      data-testid="account-menu-list"
      class="ef-account-panel flex flex-col gap-1 p-3"
    >
      <button
        v-for="item in listItems"
        :key="item.key"
        type="button"
        :data-testid="`account-menu-item-${item.key}`"
        :aria-current="active === item.key ? 'page' : undefined"
        :class="[
          'flex h-11 w-full items-center justify-between rounded-xl px-3 text-sm transition focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)]',
          active === item.key
            ? 'bg-[var(--md-sys-color-secondary-container)] font-semibold text-[var(--md-sys-color-on-secondary-container)]'
            : 'font-medium text-[var(--md-sys-color-on-surface)] hover:bg-[var(--ef-content-card-surface)]'
        ]"
        @click="emit('navigate', item)"
      >
        <span class="flex min-w-0 items-center gap-3">
          <UIcon :name="item.icon" class="size-4 shrink-0" />
          <span class="truncate">{{ t(item.labelKey) }}</span>
        </span>
        <UIcon name="i-lucide-chevron-right" class="size-4 shrink-0 opacity-50" />
      </button>
    </div>
  </nav>
</template>
