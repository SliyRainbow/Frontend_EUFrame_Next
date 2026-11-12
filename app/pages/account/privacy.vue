<script setup lang="ts">
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
import { computed } from 'vue'
import { useI18n } from '#imports'
import { useAccountPrivacy, type PrivacySwitchKey } from '../../composables/account/useAccountPrivacy'
import { useSeo } from '../../composables/ui/useSeo'
import type { ProfileVisibility } from '../../features/account/api/user-privacy'

const { t } = useI18n()
const privacy = useAccountPrivacy()
const keys: PrivacySwitchKey[] = ['collectionPublic', 'followingListPublic', 'followerListPublic', 'birthdayPublic']
const profileOptions = computed(() => ['PUBLIC', 'FRIENDS', 'PRIVATE'].map(value => ({
  value, label: t(`account.profile.privacy.${value === 'PUBLIC' ? 'public' : value === 'FRIENDS' ? 'friends' : 'private'}`)
})))
useSeo({ title: () => t('account.tabs.privacy'), robots: 'noindex,follow' })

function toggle(key: PrivacySwitchKey, event: Event) {
  void privacy.save(key, Boolean((event.target as HTMLElement & { selected?: boolean }).selected))
}
</script>

<template>
  <section data-testid="account-privacy" class="@container rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
    <h2 class="text-base font-bold text-[var(--md-sys-color-on-surface)]">{{ t('account.tabs.privacy') }}</h2>
    <p class="mt-1 text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ t('account.privacy.description') }}</p>

    <div v-if="privacy.pending.value" data-testid="privacy-skeleton" class="mt-6 grid gap-x-10 gap-y-6 @min-[600px]:grid-cols-2" aria-hidden="true">
      <div v-for="key in keys" :key="key" class="flex h-14 items-center justify-between gap-4">
        <div class="ef-shimmer h-4 w-2/3 rounded" /><div class="ef-shimmer h-8 w-12 rounded-full" />
      </div>
    </div>
    <div v-else class="mt-6 grid gap-x-10 gap-y-6 @min-[600px]:grid-cols-2">
      <label v-for="key in keys" :key="key" class="flex min-w-0 items-start justify-between gap-4">
        <span class="min-w-0">
          <span class="block text-sm font-medium text-[var(--md-sys-color-on-surface)]">{{ t(`account.privacy.${key}`) }}</span>
          <span class="mt-1 block text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">{{ t(`account.privacy.${key}Hint`) }}</span>
        </span>
        <md-switch :data-testid="`privacy-${key}`" class="shrink-0" :aria-label="t(`account.privacy.${key}`)" :selected="privacy.values.value[key]" :disabled="privacy.disabled(key) || undefined" @change="toggle(key, $event)" />
      </label>
    </div>

    <div v-if="!privacy.pending.value" class="mt-8 max-w-md">
      <UMdSelect :model-value="privacy.profile.value?.profileVisibility ?? ''" :options="profileOptions" :label="t('account.privacy.profileVisibility')" :disabled="privacy.disabled('profileVisibility')" test-id="privacy-profile-visibility" @update:model-value="privacy.save('profileVisibility', $event as ProfileVisibility)" />
    </div>
    <LoadErrorState v-if="privacy.error.value" compact :message="privacy.error.value" :pending="privacy.saving.value !== null || undefined" @retry="privacy.load" />
    <p v-else-if="privacy.saving.value || privacy.saved.value" class="mt-4 text-xs text-[var(--md-sys-color-on-surface-variant)]" role="status">{{ privacy.saving.value ? t('common.saving') : t('account.privacy.saved') }}</p>
  </section>
</template>
