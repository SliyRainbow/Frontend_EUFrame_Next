<script setup lang="ts">
/**
 * 装扮商城（系统商城）：平台上架的头像框与头衔，用钱包里的积分或余额购买。
 * 在用户中心「个性装扮」里，与「我的装扮」「主题」是相邻的标签，不进站点侧栏。
 *
 * 按钮按自己的衣柜写「购买 / 续费」，永久拥有的写「已拥有」不能再买。
 */
import { computed, onMounted, ref } from 'vue'
import { definePageMeta, useI18n, useRoute, useRouter } from '#imports'
import EmptyState from '../../components/ui/EmptyState.vue'
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
import DecorationCard, { type DecorationCardBadgeTone } from '../../components/decoration/DecorationCard.vue'
import DecorationPurchaseDialog from '../../components/decoration/DecorationPurchaseDialog.vue'
import { useDecorationShop } from '../../composables/decoration/useDecorationShop'
import { useWardrobe } from '../../composables/decoration/useWardrobe'
import { useCurrentUserProfile } from '../../composables/user/useCurrentUserProfile'
import { useSeo } from '../../composables/ui/useSeo'
import {
  DECORATION_KINDS,
  ownershipOf,
  type DecorationItem,
  type DecorationKind,
  type Ownership
} from '../../features/decoration/model/decoration'
import { kindLabel } from '../../features/decoration/presentation/decoration'
import { durationLabel, priceSummary } from '../../features/wallet-pay/presentation/walletPrice'
import { resolveErrorMessage } from '../../utils/errorMessage'

definePageMeta({ middleware: 'auth' })

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const { profile } = useCurrentUserProfile()

useSeo({ title: () => t('decoration.shop.title'), robots: 'noindex,nofollow' })

function isKind(value: unknown): value is DecorationKind {
  return typeof value === 'string' && (DECORATION_KINDS as readonly string[]).includes(value)
}

const kind = computed<DecorationKind>(() => (isKind(route.query.kind) ? route.query.kind : 'AVATAR_FRAME'))
const shop = useDecorationShop(kind)
const wardrobe = useWardrobe()

const buying = ref<DecorationItem | null>(null)
const buyingOwnership = computed<Ownership>(() => (buying.value ? ownershipOf(buying.value.id, wardrobe.items.value) : 'none'))

function chooseKind(next: DecorationKind) {
  void router.replace({ query: { ...route.query, kind: next } })
}

function ownership(item: DecorationItem): Ownership {
  return ownershipOf(item.id, wardrobe.items.value)
}

function badgeOf(item: DecorationItem): { text: string, tone: DecorationCardBadgeTone } | null {
  const owned = ownership(item)
  if (owned === 'permanent') return { text: t('decoration.shop.owned'), tone: 'muted' }
  if (owned === 'timed') return { text: t('decoration.shop.ownedTimed'), tone: 'primary' }
  return null
}

function metaOf(item: DecorationItem): string {
  return `${priceSummary(item, t)} · ${durationLabel(item.durationDays, t)}`
}

onMounted(() => { void wardrobe.load() })
</script>

<template>
  <section data-testid="decoration-shop-page" class="ef-account-panel space-y-5 p-5 sm:p-6">
    <header class="flex flex-wrap items-center gap-3">
      <h1 class="sr-only">
        {{ t('decoration.shop.title') }}
      </h1>
      <div data-testid="decoration-shop-kinds" class="flex flex-wrap gap-2">
        <md-filter-chip
          v-for="value in DECORATION_KINDS"
          :key="value"
          :data-testid="`decoration-shop-kind-${value.toLowerCase()}`"
          :label="kindLabel(value, t)"
          :selected="kind === value || undefined"
          @click="chooseKind(value)"
        />
      </div>
    </header>

    <LoadErrorState
      v-if="shop.failed.value && !shop.items.value.length"
      data-testid="decoration-shop-error"
      retry-test-id="decoration-shop-retry"
      :pending="shop.pending.value"
      :message="resolveErrorMessage(shop.error.value, t, 'decoration.shop.loadFailed')"
      @retry="shop.reload()"
    />
    <div v-else-if="shop.pending.value && !shop.items.value.length" class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
      <div v-for="index in 6" :key="index" class="ef-shimmer h-56 rounded-[var(--ef-card-radius-xl)]" />
    </div>
    <EmptyState v-else-if="!shop.items.value.length" plain icon="i-lucide-shopping-bag" :message="t('decoration.shop.empty')" />
    <template v-else>
      <LoadErrorState
        v-if="shop.failed.value"
        compact
        data-testid="decoration-shop-error"
        retry-test-id="decoration-shop-retry"
        :pending="shop.pending.value"
        :message="resolveErrorMessage(shop.error.value, t, 'decoration.shop.loadFailed')"
        @retry="shop.reload()"
      />
      <div data-testid="decoration-shop-grid" class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <DecorationCard
          v-for="item in shop.items.value"
          :key="item.id"
          :item="item"
          :meta="metaOf(item)"
          :badge="badgeOf(item)"
          :avatar-url="profile?.avatar"
          :nickname="profile?.nickname"
        >
          <md-filled-tonal-button
            v-if="ownership(item) !== 'permanent'"
            :data-testid="`decoration-buy-${item.id}`"
            @click="buying = item"
          >
            {{ ownership(item) === 'timed' ? t('decoration.shop.renew') : t('decoration.shop.buy') }}
          </md-filled-tonal-button>
        </DecorationCard>
      </div>
      <LoadErrorState
        v-if="shop.loadMoreError.value !== null"
        compact
        data-testid="decoration-shop-more-error"
        retry-test-id="decoration-shop-more-retry"
        :pending="shop.loadingMore.value"
        :message="resolveErrorMessage(shop.loadMoreError.value, t, 'decoration.shop.loadFailed')"
        @retry="shop.loadMore()"
      />
      <div v-else-if="shop.hasMore.value" class="flex justify-center">
        <md-outlined-button data-testid="decoration-shop-more" :disabled="shop.loadingMore.value || undefined" @click="shop.loadMore()">
          {{ t('decoration.shop.more') }}
        </md-outlined-button>
      </div>
    </template>

    <DecorationPurchaseDialog
      :item="buying"
      :ownership="buyingOwnership"
      @close="buying = null"
      @purchased="wardrobe.load()"
      @price-changed="shop.reload()"
    />
  </section>
</template>
