<script setup lang="ts">
/**
 * 我的装扮：拥有的头像框、头衔、主题，按种类分组；穿上、卸下，限时的去商城续费。
 * 装扮商城是旁边的标签（同在用户中心「个性装扮」里），这里不再放一个去商城的按钮。
 *
 * 穿上之后立刻生效：头像框与头衔出现在主页和评论里，主题换掉整站配色（只有自己看得到）。
 * 过期的仍列着——它可能还占着槽位，续费之后自动恢复显示。
 */
import { computed, onMounted } from 'vue'
import { definePageMeta, useI18n, useRouter } from '#imports'
import EmptyState from '../../components/ui/EmptyState.vue'
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
import DecorationCard, { type DecorationCardBadgeTone } from '../../components/decoration/DecorationCard.vue'
import { useWardrobe } from '../../composables/decoration/useWardrobe'
import { useCurrentUserProfile } from '../../composables/user/useCurrentUserProfile'
import { useSeo } from '../../composables/ui/useSeo'
import { DECORATION_KINDS, wardrobeByKind, type WardrobeItem } from '../../features/decoration/model/decoration'
import { kindLabel } from '../../features/decoration/presentation/decoration'
import { expiryLabel } from '../../features/wallet-pay/presentation/walletPrice'
import { resolveErrorMessage } from '../../utils/errorMessage'

definePageMeta({ middleware: 'auth' })

const { t, locale } = useI18n()
const router = useRouter()
const { profile } = useCurrentUserProfile()
const wardrobe = useWardrobe()

useSeo({ title: () => t('decoration.wardrobe.title'), robots: 'noindex,nofollow' })

const groups = computed(() => wardrobeByKind(wardrobe.items.value))

function badgeOf(entry: WardrobeItem): { text: string, tone: DecorationCardBadgeTone } | null {
  if (!entry.active) return { text: t('decoration.wardrobe.expired'), tone: 'warning' }
  if (entry.equipped) return { text: t('decoration.wardrobe.wearing'), tone: 'primary' }
  return null
}

function renew(entry: WardrobeItem) {
  void router.push({ path: '/account/decoration-shop', query: { kind: entry.item.kind } })
}

onMounted(() => { void wardrobe.load() })
</script>

<template>
  <section data-testid="account-decorations-page" class="ef-account-panel flex flex-col gap-5 p-5 sm:p-6">
    <h1 class="sr-only">
      {{ t('decoration.wardrobe.title') }}
    </h1>

    <LoadErrorState
      v-if="wardrobe.failed.value"
      data-testid="account-decorations-error"
      retry-test-id="account-decorations-retry"
      :compact="wardrobe.loaded.value"
      :pending="wardrobe.pending.value"
      :message="resolveErrorMessage(wardrobe.error.value, t, 'decoration.wardrobe.loadFailed')"
      @retry="wardrobe.load()"
    />
    <div v-if="!wardrobe.loaded.value && !wardrobe.failed.value" class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
      <div v-for="index in 3" :key="index" class="ef-shimmer h-56 rounded-[var(--ef-card-radius-xl)]" />
    </div>
    <EmptyState
      v-else-if="wardrobe.loaded.value && !wardrobe.items.value.length"
      plain
      icon="i-lucide-sparkles"
      data-testid="account-decorations-empty"
      :message="t('decoration.wardrobe.empty')"
    />
    <template v-else-if="wardrobe.loaded.value">
      <section
        v-for="kind in DECORATION_KINDS"
        v-show="groups[kind].length"
        :key="kind"
        :data-testid="`account-decorations-${kind.toLowerCase()}`"
        class="space-y-3"
      >
        <h2 class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
          {{ kindLabel(kind, t) }}
        </h2>
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <DecorationCard
            v-for="entry in groups[kind]"
            :key="entry.item.id"
            :item="entry.item"
            :meta="expiryLabel(entry.expiresAt, entry.active, locale, t)"
            :badge="badgeOf(entry)"
            :avatar-url="profile?.avatar"
            :nickname="profile?.nickname"
          >
            <md-filled-tonal-button
              v-if="entry.active && !entry.equipped"
              :data-testid="`account-decorations-equip-${entry.item.id}`"
              :disabled="wardrobe.busyKey.value !== null || undefined"
              @click="wardrobe.equip(entry)"
            >
              {{ t('decoration.wardrobe.equip') }}
            </md-filled-tonal-button>
            <md-text-button
              v-if="entry.active && entry.equipped"
              :data-testid="`account-decorations-unequip-${entry.item.id}`"
              :disabled="wardrobe.busyKey.value !== null || undefined"
              @click="wardrobe.unequip(entry.item.kind)"
            >
              {{ t('decoration.wardrobe.unequip') }}
            </md-text-button>
            <md-text-button
              v-if="entry.expiresAt !== null"
              :data-testid="`account-decorations-renew-${entry.item.id}`"
              @click="renew(entry)"
            >
              {{ t('decoration.wardrobe.renew') }}
            </md-text-button>
          </DecorationCard>
        </div>
      </section>
    </template>
  </section>
</template>
