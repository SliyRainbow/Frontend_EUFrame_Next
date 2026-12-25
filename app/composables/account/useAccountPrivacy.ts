import { computed, onMounted, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig, useState } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'
import {
  fetchUserPrivacy,
  updateUserPrivacy,
  type DirectMessagePolicy,
  type ProfileVisibility,
  type UserPrivacySettings
} from '../../features/user/api/userPrivacy'
import { fetchDefaultCollectionSettings, updateDefaultCollectionSettings, type DefaultCollectionSettings } from '../../features/content/api/defaultCollection'

export type PrivacySwitchKey = 'collectionPublic' | 'followingListPublic' | 'followerListPublic' | 'birthdayPublic'
type PrivacyKey = PrivacySwitchKey | 'profileVisibility' | 'directMessagePolicy'

/** Each domain retains its own persistence; the page coordinates loading and one-field saves. */
export function useAccountPrivacy() {
  const { t } = useI18n()
  const { sessionKey, isAuthenticated } = useAuthSession()
  const scope = useRequestScope(sessionKey)
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const revision = useState('user-privacy-revision', () => 0)
  const profile = ref<UserPrivacySettings | null>(null)
  const collection = ref<DefaultCollectionSettings | null>(null)
  const pending = ref(true)
  const saving = ref<PrivacyKey | null>(null)
  const error = ref('')
  const saved = ref(false)
  const values = computed(() => ({
    collectionPublic: collection.value?.visibility === 'PUBLIC',
    followingListPublic: profile.value?.followingListPublic ?? false,
    followerListPublic: profile.value?.followerListPublic ?? false,
    birthdayPublic: profile.value?.birthdayPublic ?? false
  }))

  async function load() {
    if (!isAuthenticated.value) { pending.value = false; return }
    const request = scope.begin(true)
    pending.value = true
    error.value = ''
    saved.value = false
    const results = await Promise.allSettled([
      fetchUserPrivacy({ apiBase, signal: request.signal }),
      fetchDefaultCollectionSettings({ apiBase, signal: request.signal })
    ])
    if (request.current()) {
      profile.value = results[0].status === 'fulfilled' ? results[0].value : null
      collection.value = results[1].status === 'fulfilled' ? results[1].value : null
      if (results.some(result => result.status === 'rejected')) error.value = t('account.privacy.loadFailed')
      pending.value = false
    }
    request.finish()
  }

  function disabled(key: PrivacyKey) {
    return pending.value || saving.value !== null || !isAuthenticated.value
      || (key === 'collectionPublic' ? !collection.value : !profile.value)
  }

  async function save(key: PrivacyKey, value: boolean | ProfileVisibility | DirectMessagePolicy) {
    if (disabled(key)) return
    if (key === 'profileVisibility') {
      if (typeof value !== 'string' || !['PUBLIC', 'FRIENDS', 'PRIVATE'].includes(value) || profile.value?.profileVisibility === value) return
    } else if (key === 'directMessagePolicy') {
      const currentDm = profile.value?.directMessagePolicy ?? 'ALL'
      if (typeof value !== 'string' || !['ALL', 'FOLLOWING_ONLY', 'MUTUAL_FOLLOW', 'NONE'].includes(value) || currentDm === value) return
    } else if (typeof value !== 'boolean' || values.value[key] === value) return
    const beforeProfile = profile.value
    const beforeCollection = collection.value
    const request = scope.begin(true)
    saving.value = key
    saved.value = false
    error.value = ''
    if (key === 'collectionPublic') collection.value = { visibility: value ? 'PUBLIC' : 'PRIVATE' }
    else profile.value = { ...profile.value!, [key]: value }
    try {
      if (key === 'collectionPublic') {
        const updated = await updateDefaultCollectionSettings(value ? 'PUBLIC' : 'PRIVATE', { apiBase, signal: request.signal })
        if (request.current()) collection.value = updated
      } else {
        const updated = await updateUserPrivacy({ [key]: value }, { apiBase, signal: request.signal })
        if (request.current()) profile.value = updated
      }
      if (request.current()) { revision.value++; saved.value = true }
    } catch {
      if (request.current()) {
        profile.value = beforeProfile
        collection.value = beforeCollection
        error.value = t('account.privacy.saveFailed')
      }
    } finally {
      if (request.current()) saving.value = null
      request.finish()
    }
  }

  onMounted(load)
  watch(sessionKey, () => {
    profile.value = null
    collection.value = null
    saving.value = null
    error.value = ''
    saved.value = false
    void load()
  }, { flush: 'sync' })

  return { profile, collection, values, pending, saving, error, saved, disabled, load, save }
}
