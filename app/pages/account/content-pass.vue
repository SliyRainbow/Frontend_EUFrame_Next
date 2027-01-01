<script setup lang="ts">
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
/** 内容权限：查看高级通行证与兑换套餐，生效期限由后端计算。 */
import { defineAsyncComponent, onMounted, ref } from 'vue'
import { definePageMeta, useI18n } from '#imports'
import EmptyState from '../../components/ui/EmptyState.vue'
import ContentPassPlanCard from '../../components/content-pass/ContentPassPlanCard.vue'
import ContentPassStatus from '../../components/content-pass/ContentPassStatus.vue'
import { useContentPassOverview } from '../../composables/content-pass/useContentPassOverview'
import { useSeo } from '../../composables/ui/useSeo'
import type { PassPlanOffer } from '../../features/content-pass/model/contentPass'

const ContentPassPurchaseDialog = defineAsyncComponent(() => import('../../components/content-pass/ContentPassPurchaseDialog.vue'))

definePageMeta({ middleware: 'auth' })

const { t } = useI18n()
const { overview, pending, failed, load } = useContentPassOverview()

useSeo({ title: () => t('contentPass.title'), robots: 'noindex,nofollow' })

const buying = ref<PassPlanOffer | null>(null)
const purchaseDialogMounted = ref(false)

function openPurchase(offer: PassPlanOffer) {
  purchaseDialogMounted.value = true
  buying.value = offer
}

function purchased() {
  void load()
}

onMounted(() => { void load() })
</script>

<template>
  <section data-testid="account-content-pass-page" class="ef-account-panel space-y-5 p-5 sm:p-6">
    <header class="flex flex-wrap items-start justify-between gap-3">
      <div class="space-y-1">
        <h1 class="text-lg font-bold text-[var(--md-sys-color-on-surface)]">
          {{ t('contentPass.title') }}
        </h1>
        <p class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('contentPass.description') }}
        </p>
      </div>
      <NuxtLink
        to="/account/orders"
        class="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--ef-content-card-surface)] px-3.5 text-xs font-semibold text-[var(--md-sys-color-primary)] transition hover:bg-[var(--md-sys-color-secondary-container)] hover:text-[var(--md-sys-color-on-secondary-container)]"
      >
        {{ t('contentPass.history.link') }}
        <UIcon name="i-lucide-arrow-right" class="size-3.5" />
      </NuxtLink>
    </header>

    <LoadErrorState v-if="failed && !overview" :pending="pending" :message="t('contentPass.loadFailed')" @retry="load()" />
    <div v-else-if="!overview" class="space-y-4" aria-hidden="true">
      <div class="ef-shimmer h-24 rounded-[var(--md-sys-shape-large)]" />
      <div class="grid gap-4 sm:grid-cols-2">
        <div v-for="index in 2" :key="index" class="ef-shimmer h-48 rounded-[var(--ef-card-radius-xl)]" />
      </div>
    </div>
    <template v-else>
      <ContentPassStatus :pass="overview.pass" />

      <section class="space-y-3">
        <h2 class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
          {{ t('contentPass.plansTitle') }}
        </h2>
        <EmptyState v-if="!overview.plans.length" plain data-testid="content-pass-no-plans" icon="i-lucide-badge-check" :message="t('contentPass.noPlans')" />
        <div v-else data-testid="content-pass-plans" class="grid gap-4 sm:grid-cols-2">
          <ContentPassPlanCard v-for="offer in overview.plans" :key="offer.id" :offer="offer" @buy="openPurchase" />
        </div>
      </section>
    </template>

    <ContentPassPurchaseDialog
      v-if="purchaseDialogMounted || buying !== null"
      :offer="buying"
      @close="buying = null"
      @purchased="purchased"
      @stale="load()"
    />
  </section>
</template>
