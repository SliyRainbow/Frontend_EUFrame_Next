<script setup lang="ts">
/**
 * 资料设置页：编辑昵称 / 签名 / 生日 / QQ / 隐私 / 性别 / 种族 / 属地。
 *
 * 横幅 / 头像的编辑入口在 AccountShell 的 hero 区。这里只负责文字字段的草稿编辑表单。
 * 提交策略：所有字段共用 dirty 草稿，"保存"才落库。
 */
import { computed, reactive, ref, watch } from 'vue'
import { definePageMeta, useI18n } from '#imports'
import { useCurrentUserProfile } from '../../composables/user/useCurrentUserProfile'
import { useSiteSettings } from '../../composables/system/useSiteSettings'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useSeo } from '../../composables/ui/useSeo'
import type { UserUpdatePayload } from '../../features/user/api/profile'
import { validateUsername } from '../../features/user/model/accountValidation'
import { resolveErrorMessage } from '../../utils/errorMessage'

definePageMeta({})

const { t } = useI18n()
const { profile, pending, update, refresh } = useCurrentUserProfile()
const siteSettings = useSiteSettings()
const feedback = useFeedback()

const allowChangeUsername = computed(() => siteSettings.settings.value.registration.allowChangeUsername)
const usernameMinLength = computed(() => siteSettings.settings.value.registration.usernameMinLength)

useSeo({
  title: () => t('seo.account.profile'),
  robots: 'noindex,follow'
})

interface Draft {
  username: string
  nickname: string
  bio: string
  birthday: string
  qqId: string
  gender: string
  race: string
  location: string
}

const emptyDraft = (): Draft => ({
  username: '', nickname: '', bio: '', birthday: '', qqId: '',
  gender: 'SECRET', race: '', location: ''
})

const draft = reactive<Draft>(emptyDraft())
const saving = ref(false)
const saveError = ref<string | null>(null)
const saveSuccess = ref(false)

watch(profile, (p) => {
  if (!p) return
  draft.username = p.username ?? ''
  draft.nickname = p.nickname ?? ''
  draft.bio = p.bio ?? ''
  draft.birthday = (p.birthday ?? '').slice(0, 10)
  draft.qqId = p.qqId ?? ''
  draft.gender = p.gender ?? 'SECRET'
  draft.race = p.race ?? ''
  draft.location = p.location ?? ''
}, { immediate: true })

const usernameChanged = computed(() => {
  const p = profile.value
  if (!p || !allowChangeUsername.value) return false
  return draft.username.trim() !== (p.username ?? '')
})

const dirty = computed(() => {
  const p = profile.value
  if (!p) return false
  return usernameChanged.value
    || draft.nickname !== (p.nickname ?? '')
    || draft.bio !== (p.bio ?? '')
    || draft.birthday !== ((p.birthday ?? '').slice(0, 10))
    || draft.qqId !== (p.qqId ?? '')
    || draft.gender !== (p.gender ?? 'SECRET')
    || draft.race !== (p.race ?? '')
    || draft.location !== (p.location ?? '')
})

const usernameError = computed(() => {
  if (!usernameChanged.value) return ''
  return validateUsername(draft.username, t, { usernameMinLength: usernameMinLength.value }) ?? ''
})

const nicknameError = computed(() => {
  if (!draft.nickname.trim()) return t('account.profile.errors.nicknameRequired')
  if (draft.nickname.trim().length > 32) return t('account.profile.errors.nicknameTooLong')
  return ''
})

const bioError = computed(() => {
  if (draft.bio.length > 200) return t('account.profile.errors.bioTooLong')
  return ''
})

const canSave = computed(() =>
  dirty.value && !saving.value && !usernameError.value && !nicknameError.value && !bioError.value
)

const genderOptions = computed(() => [
  { value: 'MALE',   label: t('account.profile.gender.male') },
  { value: 'FEMALE', label: t('account.profile.gender.female') },
  { value: 'SECRET', label: t('account.profile.gender.secret') }
])

async function onSave() {
  if (!canSave.value || !profile.value) return
  saveError.value = null
  saveSuccess.value = false
  saving.value = true
  const p = profile.value
  const payload: UserUpdatePayload = {}
  if (usernameChanged.value) payload.username = draft.username.trim()
  if (draft.nickname !== (p.nickname ?? '')) payload.nickname = draft.nickname.trim()
  if (draft.bio !== (p.bio ?? '')) payload.bio = draft.bio
  if (draft.birthday !== ((p.birthday ?? '').slice(0, 10))) payload.birthday = draft.birthday || null
  if (draft.qqId !== (p.qqId ?? '')) payload.qqId = draft.qqId
  if (draft.gender !== (p.gender ?? 'SECRET')) payload.gender = draft.gender
  if (draft.race !== (p.race ?? '')) payload.race = draft.race
  if (draft.location !== (p.location ?? '')) payload.location = draft.location
  try {
    await update(payload)
    saveSuccess.value = true
    feedback.success(t('feedback.actions.profileSaved'))
  } catch (err) {
    // 表单顶部已用 <p> 展示 saveError；标 silent 让全局钩子跳过 toast，避免重复。
    if (err && typeof err === 'object' && 'silent' in err) {
      ;(err as { silent: boolean }).silent = true
    }
    saveError.value = resolveErrorMessage(err, t, 'account.profile.errors.saveFailed')
  } finally {
    saving.value = false
  }
}

async function onReset() {
  await refresh()
}

const fieldRowClass = 'grid grid-cols-[5rem_minmax(0,1fr)] items-center gap-4 sm:grid-cols-[6rem_minmax(0,1fr)]'
const labelClass = 'text-sm text-slate-500 dark:text-slate-400'
const inputClass = 'block h-11 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition focus:border-blue-300 focus:ring-2 focus:ring-blue-200 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-blue-700 dark:focus:ring-blue-900'
const selectClass = inputClass + ' appearance-none pr-10'
</script>

<template>
  <section data-testid="account-profile" class="space-y-4">
    <form
      class="space-y-5 rounded-[var(--md-sys-shape-extra-large)] bg-white p-5 dark:bg-slate-900 sm:p-6"
      @submit.prevent="onSave"
    >
      <header>
        <h2 class="text-base font-bold text-slate-900 dark:text-slate-100">{{ t('account.profile.editable.title') }}</h2>
        <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">{{ t('account.profile.editable.subtitle') }}</p>
      </header>

      <div v-if="!profile && pending" data-testid="account-profile-skeleton" class="space-y-4" aria-hidden="true">
        <div v-for="row in 6" :key="row" :class="fieldRowClass">
          <div class="ef-shimmer h-4 w-14 rounded" />
          <div class="ef-shimmer h-11 w-full rounded-xl" />
        </div>
      </div>

      <template v-else>
      <div class="space-y-4">
        <!-- 用户名 -->
        <div v-if="profile?.username !== undefined" :class="fieldRowClass">
          <label :class="labelClass" for="acc-username">{{ t('account.profile.fields.username') }}</label>
          <div>
            <input
              id="acc-username"
              v-model="draft.username"
              data-testid="account-profile-username"
              type="text"
              maxlength="30"
              autocomplete="username"
              :disabled="!allowChangeUsername"
              :class="[inputClass, !allowChangeUsername ? 'cursor-not-allowed bg-slate-50 text-slate-400 dark:bg-slate-900 dark:text-slate-500' : '']"
            >
            <p v-if="usernameError" class="mt-1 text-xs text-red-500">{{ usernameError }}</p>
            <p v-else class="mt-1 text-xs text-slate-400">
              {{ allowChangeUsername
                ? t('account.profile.fields.usernameHint', { min: usernameMinLength })
                : t('account.profile.fields.usernameLocked') }}
            </p>
          </div>
        </div>

        <!-- 昵称 -->
        <div :class="fieldRowClass">
          <label :class="labelClass" for="acc-nickname">{{ t('account.profile.fields.nickname') }}</label>
          <div>
            <input
              id="acc-nickname"
              v-model="draft.nickname"
              type="text"
              maxlength="32"
              :class="inputClass"
            >
            <p v-if="nicknameError" class="mt-1 text-xs text-red-500">{{ nicknameError }}</p>
          </div>
        </div>

        <!-- 签名 -->
        <div :class="fieldRowClass">
          <label :class="labelClass" for="acc-bio">{{ t('account.profile.fields.bio') }}</label>
          <div>
            <input
              id="acc-bio"
              v-model="draft.bio"
              type="text"
              maxlength="200"
              :class="inputClass"
              :placeholder="t('account.profile.fields.bioPlaceholder')"
            >
            <div class="mt-1 flex items-center justify-between text-xs">
              <p :class="bioError ? 'text-red-500' : 'text-slate-400'">
                {{ bioError || t('account.profile.fields.bioHint') }}
              </p>
              <span class="text-slate-400">{{ draft.bio.length }} / 200</span>
            </div>
          </div>
        </div>

        <!-- 生日 -->
        <div :class="fieldRowClass">
          <label :class="labelClass" for="acc-birthday">{{ t('account.profile.fields.birthday') }}</label>
          <input
            id="acc-birthday"
            v-model="draft.birthday"
            type="date"
            :class="inputClass"
          >
        </div>

        <!-- QQ -->
        <div :class="fieldRowClass">
          <label :class="labelClass" for="acc-qq">{{ t('account.profile.fields.qq') }}</label>
          <input
            id="acc-qq"
            v-model="draft.qqId"
            type="text"
            maxlength="20"
            :class="inputClass"
            :placeholder="t('account.profile.fields.qqPlaceholder')"
          >
        </div>

        <!-- 性别 -->
        <div :class="fieldRowClass">
          <label :class="labelClass" for="acc-gender">{{ t('account.profile.fields.gender') }}</label>
          <div class="relative">
            <select id="acc-gender" v-model="draft.gender" :class="selectClass">
              <option v-for="opt in genderOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
            </select>
            <UIcon name="i-lucide-chevron-down" class="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
          </div>
        </div>

        <!-- 种族 -->
        <div :class="fieldRowClass">
          <label :class="labelClass" for="acc-race">{{ t('account.profile.fields.race') }}</label>
          <input
            id="acc-race"
            v-model="draft.race"
            type="text"
            maxlength="20"
            :class="inputClass"
            :placeholder="t('account.profile.fields.racePlaceholder')"
          >
        </div>

        <!-- 属地 -->
        <div :class="fieldRowClass">
          <label :class="labelClass" for="acc-location">{{ t('account.profile.fields.location') }}</label>
          <input
            id="acc-location"
            v-model="draft.location"
            type="text"
            maxlength="40"
            :class="inputClass"
            :placeholder="t('account.profile.fields.locationPlaceholder')"
          >
        </div>
      </div>

      <p v-if="saveError" class="rounded-md bg-red-50 px-3 py-2 text-sm text-red-600 dark:bg-red-950/40 dark:text-red-300">
        {{ saveError }}
      </p>
      <p v-else-if="saveSuccess" class="rounded-md bg-green-50 px-3 py-2 text-sm text-green-600 dark:bg-green-950/40 dark:text-green-300">
        {{ t('account.profile.saveSuccess') }}
      </p>

      <div class="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4 dark:border-slate-800">
        <button
          type="button"
          :disabled="!dirty || saving"
          class="h-10 rounded-md border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          @click="onReset"
        >
          {{ t('common.reset') }}
        </button>
        <button
          type="submit"
          :disabled="!canSave"
          class="h-10 rounded-md bg-blue-600 px-5 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {{ saving ? t('common.saving') : t('common.save') }}
        </button>
      </div>
      </template>
    </form>
  </section>
</template>
