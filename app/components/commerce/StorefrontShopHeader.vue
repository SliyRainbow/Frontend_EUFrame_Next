<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'
import MerchantAvatar from './MerchantAvatar.vue'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useAuthNavigation } from '../../composables/auth/useAuthNavigation'

const props = withDefaults(defineProps<{
  merchantId: string
  name: string | null
  avatarUrl: string | null
  summary?: string | null
  productId?: string
  showVisit?: boolean
}>(), { summary: null, productId: undefined, showVisit: true })
const { t } = useI18n()
const { isAuthenticated } = useAuthSession()
const { goToAuthPage } = useAuthNavigation()
const shopPath = computed(() => `/market/shops/${encodeURIComponent(props.merchantId)}`)
const contactPath = computed(() => {
  const query = new URLSearchParams({ shop: props.merchantId })
  if (props.productId) query.set('product', props.productId)
  return `/messages?${query}`
})

function contact(event: MouseEvent, navigate: (event: MouseEvent) => unknown) {
  if (isAuthenticated.value) return navigate(event)
  event.preventDefault()
  void goToAuthPage('login', { redirect: contactPath.value })
}
</script>

<template>
  <header class="flex min-w-0 flex-wrap items-center justify-between gap-3" data-testid="storefront-shop-header">
    <div class="flex min-w-0 grow basis-44 items-center gap-3">
      <MerchantAvatar :src="avatarUrl" :name="name" size="md" />
      <div class="min-w-0">
        <NuxtLink v-if="showVisit" :to="shopPath" class="inline-flex max-w-full items-center gap-1 text-sm font-semibold text-[var(--md-sys-color-on-surface)] hover:text-[var(--md-sys-color-primary)]" data-testid="shop-name-link">
          <span class="truncate">{{ name ?? t('pages.market.card.unknownSeller') }}</span>
          <UIcon name="i-lucide-chevron-right" class="size-4 shrink-0" aria-hidden="true" />
        </NuxtLink>
        <h1 v-else class="break-words text-xl font-bold text-[var(--md-sys-color-on-surface)]">{{ name }}</h1>
        <p v-if="summary" class="mt-1 whitespace-pre-line break-words text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ summary }}</p>
      </div>
    </div>
    <div class="ml-auto flex shrink-0 items-center gap-2">
      <NuxtLink v-slot="{ href, navigate }" :to="contactPath" custom>
        <md-outlined-button :href="href" data-testid="shop-contact" @click="contact($event, navigate)">
          <!-- eslint-disable-next-line vue/no-deprecated-slot-attribute -- Material Web uses a native icon slot. -->
          <UIcon slot="icon" name="i-lucide-headset" class="size-4" />
          {{ t('pages.market.shop.contact') }}
        </md-outlined-button>
      </NuxtLink>
      <NuxtLink v-if="showVisit" v-slot="{ href, navigate }" :to="shopPath" custom>
        <md-outlined-button :href="href" data-testid="shop-visit" @click="navigate">
          <!-- eslint-disable-next-line vue/no-deprecated-slot-attribute -- Material Web uses a native icon slot. -->
          <UIcon slot="icon" name="i-lucide-store" class="size-4" />
          {{ t('pages.market.shop.visit') }}
        </md-outlined-button>
      </NuxtLink>
    </div>
  </header>
</template>
