<script setup lang="ts">
/** 内容权限：查看高级通行证与兑换套餐，生效期限由后端计算。 */
import { onMounted, ref } from 'vue'
import { definePageMeta, useI18n } from '#imports'
import EmptyState from '../../components/content/common/EmptyState.vue'
import ContentPassPlanCard from '../../components/content-pass/ContentPassPlanCard.vue'
import ContentPassPurchaseDialog from '../../components/content-pass/ContentPassPurchaseDialog.vue'
import ContentPassStatus from '../../components/content-pass/ContentPassStatus.vue'
import { useContentPassOverview } from '../../composables/content-pass/useContentPassOverview'
import { useSeo } from '../../composables/ui/useSeo'
import type { PassPlanOffer } from '../../features/content-pass/model/content-pass'

definePageMeta({ middleware: 'auth' })

const { t } = useI18n()
const { overview, failed, load } = useContentPassOverview()

useSeo({ title: () => t('contentPass.title'), robots: 'noindex,nofollow' })

const buying = ref<PassPlanOffer | null>(null)

function purchased() {
  void load()
}

onMounted(() => { void load() })
</script>

<template>
  <section data-testid="account-content-pass-page" class="space-y-5">
    <header class="space-y-1.5">
      <h1 class="text-xl font-bold text-[var(--md-sys-color-on-surface)]">{{ t('contentPass.title') }}</h1>
      <p class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">{{ t('contentPass.description') }}</p>
    </header>

    <div v-if="failed && !overview" role="alert" class="flex flex-col items-center gap-3 py-12 text-sm text-[var(--md-sys-color-on-surface-variant)]">
      {{ t('contentPass.loadFailed') }}
      <md-text-button @click="load()">{{ t('common.retry') }}</md-text-button>
    </div>
    <div v-else-if="!overview" class="space-y-4" aria-hidden="true">
      <div class="ef-shimmer h-24 rounded-[var(--md-sys-shape-extra-large)]" />
      <div class="grid gap-4 sm:grid-cols-2">
        <div v-for="index in 2" :key="index" class="ef-shimmer h-48 rounded-[var(--ef-card-radius-xl)]" />
      </div>
    </div>
    <template v-else>
      <ContentPassStatus :pass="overview.pass" />

      <section class="space-y-3">
        <h2 class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">{{ t('contentPass.plansTitle') }}</h2>
        <EmptyState v-if="!overview.plans.length" data-testid="content-pass-no-plans" :message="t('contentPass.noPlans')" />
        <div v-else data-testid="content-pass-plans" class="grid gap-4 sm:grid-cols-2">
          <ContentPassPlanCard v-for="offer in overview.plans" :key="offer.id" :offer="offer" @buy="buying = $event" />
        </div>
      </section>
    </template>

    <NuxtLink to="/account/orders" class="inline-flex items-center gap-2 text-sm text-[var(--md-sys-color-primary)]">{{ t('contentPass.history.link') }}<UIcon name="i-lucide-arrow-right" class="size-4" /></NuxtLink>

    <ContentPassPurchaseDialog
      :offer="buying"
      :current="overview?.pass ?? null"
      @close="buying = null"
      @purchased="purchased"
      @stale="load()"
    />
  </section>
</template>
