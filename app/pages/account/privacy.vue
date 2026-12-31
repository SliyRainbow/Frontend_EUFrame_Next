<script setup lang="ts">
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
import { computed, onMounted, ref } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import { useAccountPrivacy, type PrivacySwitchKey } from '../../composables/account/useAccountPrivacy'
import { useSeo } from '../../composables/ui/useSeo'
import type { DirectMessagePolicy, ProfileVisibility } from '../../features/user/api/userPrivacy'
import { fetchBlockedUsers, unblockUser, type BlockedUserItem } from '../../features/user/api/userBlocks'
import {
  fetchNotificationPreferences,
  updateNotificationPreferences,
  type NotificationPreferences
} from '../../features/message/api/notifications'
import { resolveErrorMessage } from '../../utils/errorMessage'
import { safeImageUrl } from '../../utils/safeUrl'

type NotificationPreferenceKey = keyof NotificationPreferences

const { t } = useI18n()
const apiBase = useRuntimeConfig().public.apiBase as string | undefined
const privacy = useAccountPrivacy()
const keys: PrivacySwitchKey[] = ['collectionPublic', 'followingListPublic', 'followerListPublic', 'birthdayPublic']
const profileOptions = computed(() => ['PUBLIC', 'FRIENDS', 'PRIVATE'].map(value => ({
  value, label: t(`account.profile.privacy.${value === 'PUBLIC' ? 'public' : value === 'FRIENDS' ? 'friends' : 'private'}`)
})))
const dmOptions = computed(() => (['ALL', 'FOLLOWING_ONLY', 'MUTUAL_FOLLOW', 'NONE'] as const).map(value => ({
  value, label: t(`account.privacy.directMessageOptions.${value}`)
})))

const blockedUsers = ref<BlockedUserItem[]>([])
const blocksPending = ref(false)
const blocksLoadError = ref<string | null>(null)
const unblockingId = ref<string | null>(null)

async function loadBlocks() {
  if (blocksPending.value) return
  blocksPending.value = true
  try {
    blockedUsers.value = await fetchBlockedUsers({ apiBase })
    blocksLoadError.value = null
  } catch (err) {
    blockedUsers.value = []
    blocksLoadError.value = resolveErrorMessage(err, t, 'api.account.fetchBlockedUsers')
  } finally {
    blocksPending.value = false
  }
}

async function handleUnblock(userId: string) {
  if (unblockingId.value) return
  unblockingId.value = userId
  try {
    await unblockUser(userId, { apiBase })
    blockedUsers.value = blockedUsers.value.filter(item => item.userId !== userId)
  } catch {
    // Global error feedback handles network failure if any.
  } finally {
    unblockingId.value = null
  }
}

const notificationPreferenceKeys: NotificationPreferenceKey[] = [
  'muteReplies',
  'muteMentions',
  'muteLikes',
  'muteSystem'
]
const notificationPrefs = ref<NotificationPreferences | null>(null)
const notifPrefsPending = ref(false)
const notifPrefsLoadError = ref<string | null>(null)
const notifPrefsSaving = ref<NotificationPreferenceKey | null>(null)
const notifPrefsSaveError = ref<string | null>(null)
const notifPrefsSaved = ref(false)

async function loadNotificationPreferences() {
  if (notifPrefsPending.value) return
  notifPrefsPending.value = true
  notifPrefsLoadError.value = null
  try {
    notificationPrefs.value = await fetchNotificationPreferences({ apiBase })
  } catch (err) {
    notificationPrefs.value = null
    notifPrefsLoadError.value = resolveErrorMessage(err, t, 'account.privacy.notificationPreferencesLoadFailed')
  } finally {
    notifPrefsPending.value = false
  }
}

async function saveNotificationPreference(key: NotificationPreferenceKey, nextValue: boolean) {
  if (notifPrefsPending.value || notifPrefsSaving.value !== null || !notificationPrefs.value) return
  if (notificationPrefs.value[key] === nextValue) return
  const previous = { ...notificationPrefs.value }
  notifPrefsSaving.value = key
  notifPrefsSaved.value = false
  notifPrefsSaveError.value = null
  notificationPrefs.value = { ...previous, [key]: nextValue }
  try {
    notificationPrefs.value = await updateNotificationPreferences({ [key]: nextValue }, { apiBase })
    notifPrefsSaved.value = true
  } catch {
    notificationPrefs.value = previous
    notifPrefsSaveError.value = t('account.privacy.notificationPreferencesSaveFailed')
  } finally {
    notifPrefsSaving.value = null
  }
}

function toggleNotificationPreference(key: NotificationPreferenceKey, event: Event) {
  void saveNotificationPreference(key, Boolean((event.target as HTMLElement & { selected?: boolean }).selected))
}

onMounted(() => {
  void loadBlocks()
  void loadNotificationPreferences()
})

useSeo({ title: () => t('account.tabs.privacy'), robots: 'noindex,follow' })

function toggle(key: PrivacySwitchKey, event: Event) {
  void privacy.save(key, Boolean((event.target as HTMLElement & { selected?: boolean }).selected))
}
</script>

<template>
  <section data-testid="account-privacy" class="ef-account-panel @container p-5 sm:p-6">
    <h1 class="sr-only">
      {{ t('account.tabs.privacy') }}
    </h1>

    <div v-if="privacy.pending.value" data-testid="privacy-skeleton" class="grid gap-x-10 gap-y-6 @min-[600px]:grid-cols-2" aria-hidden="true">
      <div v-for="key in keys" :key="key" class="flex h-14 items-center justify-between gap-4">
        <div class="ef-shimmer h-4 w-2/3 rounded" /><div class="ef-shimmer h-8 w-12 rounded-full" />
      </div>
    </div>
    <div v-else class="grid gap-x-10 gap-y-6 @min-[600px]:grid-cols-2">
      <label v-for="key in keys" :key="key" class="flex min-w-0 items-start justify-between gap-4">
        <span class="min-w-0">
          <span class="block text-sm font-medium text-[var(--md-sys-color-on-surface)]">{{ t(`account.privacy.${key}`) }}</span>
          <span class="mt-1 block text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">{{ t(`account.privacy.${key}Hint`) }}</span>
        </span>
        <md-switch :data-testid="`privacy-${key}`" class="shrink-0" :aria-label="t(`account.privacy.${key}`)" :selected="privacy.values.value[key]" :disabled="privacy.disabled(key) || undefined" @change="toggle(key, $event)" />
      </label>
    </div>

    <div v-if="!privacy.pending.value" class="mt-8 grid max-w-2xl gap-5 @min-[600px]:grid-cols-2">
      <UMdSelect :model-value="privacy.profile.value?.profileVisibility ?? ''" :options="profileOptions" :label="t('account.privacy.profileVisibility')" :disabled="privacy.disabled('profileVisibility')" test-id="privacy-profile-visibility" @update:model-value="privacy.save('profileVisibility', $event as ProfileVisibility)" />
      <UMdSelect :model-value="privacy.profile.value?.directMessagePolicy ?? 'ALL'" :options="dmOptions" :label="t('account.privacy.directMessagePolicy')" :disabled="privacy.disabled('directMessagePolicy')" test-id="privacy-direct-message-policy" @update:model-value="privacy.save('directMessagePolicy', $event as DirectMessagePolicy)" />
    </div>

    <div
      v-if="!privacy.pending.value"
      data-testid="privacy-notification-preferences"
      class="mt-8 border-t border-[var(--md-sys-color-outline-variant)] pt-6"
    >
      <h2 class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
        {{ t('account.privacy.notificationPreferencesTitle') }}
      </h2>
      <p class="mt-1 text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('account.privacy.notificationPreferencesHint') }}
      </p>
      <div
        v-if="notifPrefsPending && !notificationPrefs"
        data-testid="privacy-notification-preferences-skeleton"
        class="mt-4 grid gap-x-10 gap-y-5 @min-[600px]:grid-cols-2"
        aria-hidden="true"
      >
        <div v-for="key in notificationPreferenceKeys" :key="key" class="flex h-14 items-center justify-between gap-4">
          <div class="ef-shimmer h-4 w-2/3 rounded" /><div class="ef-shimmer h-8 w-12 rounded-full" />
        </div>
      </div>
      <LoadErrorState
        v-else-if="notifPrefsLoadError"
        compact
        class="mt-3"
        :message="notifPrefsLoadError"
        :pending="notifPrefsPending"
        retry-test-id="privacy-notification-preferences-retry"
        @retry="loadNotificationPreferences"
      />
      <div v-else-if="notificationPrefs" class="mt-4 grid gap-x-10 gap-y-5 @min-[600px]:grid-cols-2">
        <label v-for="key in notificationPreferenceKeys" :key="key" class="flex min-w-0 items-start justify-between gap-4">
          <span class="min-w-0">
            <span class="block text-sm font-medium text-[var(--md-sys-color-on-surface)]">{{ t(`account.privacy.${key}`) }}</span>
            <span class="mt-1 block text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">{{ t(`account.privacy.${key}Hint`) }}</span>
          </span>
          <md-switch
            :data-testid="`privacy-notif-${key}`"
            class="shrink-0"
            :aria-label="t(`account.privacy.${key}`)"
            :selected="notificationPrefs[key]"
            :disabled="notifPrefsSaving !== null || undefined"
            @change="toggleNotificationPreference(key, $event)"
          />
        </label>
      </div>
      <p
        v-if="notifPrefsSaveError"
        data-testid="privacy-notification-preferences-save-error"
        class="mt-3 text-xs text-[var(--md-sys-color-error)]"
        role="alert"
      >
        {{ notifPrefsSaveError }}
      </p>
      <p
        v-else-if="notifPrefsSaving || notifPrefsSaved"
        data-testid="privacy-notification-preferences-status"
        class="mt-3 text-xs text-[var(--md-sys-color-on-surface-variant)]"
        role="status"
      >
        {{ notifPrefsSaving ? t('common.saving') : t('account.privacy.notificationPreferencesSaved') }}
      </p>
    </div>

    <div v-if="!privacy.pending.value && (blockedUsers.length > 0 || blocksLoadError)" data-testid="privacy-blocked-users" class="mt-8 border-t border-[var(--md-sys-color-outline-variant)] pt-6">
      <h2 class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
        {{ t('account.privacy.blockedUsersTitle') }}
      </h2>
      <p class="mt-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('account.privacy.blockedUsersHint') }}
      </p>
      <LoadErrorState
        v-if="blocksLoadError"
        compact
        class="mt-3"
        :message="blocksLoadError"
        :pending="blocksPending"
        retry-test-id="privacy-blocked-users-retry"
        @retry="loadBlocks"
      />
      <ul v-else class="mt-3 divide-y divide-[var(--md-sys-color-outline-variant)]">
        <li v-for="item in blockedUsers" :key="item.userId" class="flex items-center justify-between gap-3 py-2.5">
          <div class="flex min-w-0 items-center gap-2.5">
            <img v-if="safeImageUrl(item.avatar)" :src="safeImageUrl(item.avatar)" :alt="item.nickname || item.username" class="size-8 shrink-0 rounded-full object-cover">
            <span v-else class="grid size-8 shrink-0 place-items-center rounded-full bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)]">
              <UIcon name="i-lucide-user" class="size-4" />
            </span>
            <span class="truncate text-sm font-medium text-[var(--md-sys-color-on-surface)]">{{ item.nickname || item.username }}</span>
          </div>
          <button type="button" :disabled="unblockingId === item.userId" class="shrink-0 rounded-full border border-[var(--md-sys-color-outline)] px-3 py-1 text-xs font-medium text-[var(--md-sys-color-on-surface)] transition hover:bg-[var(--md-sys-color-surface-container)] disabled:opacity-50" @click="handleUnblock(item.userId)">
            {{ t('account.privacy.unblock') }}
          </button>
        </li>
      </ul>
    </div>

    <LoadErrorState v-if="privacy.error.value" compact :message="privacy.error.value" :pending="privacy.saving.value !== null || undefined" @retry="privacy.load" />
    <p v-else-if="privacy.saving.value || privacy.saved.value" class="mt-4 text-xs text-[var(--md-sys-color-on-surface-variant)]" role="status">
      {{ privacy.saving.value ? t('common.saving') : t('account.privacy.saved') }}
    </p>
  </section>
</template>
