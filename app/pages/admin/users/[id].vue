<script setup lang="ts">
/**
 * 用户详情：账号信息编辑 + 资金调整 + 成长干预。
 *
 * 三个表单各自独立提交，互不影响——任何一个保存成功都会触发详情重拉，
 * 让所有字段同步到最新值（避免余额改了但角色仍是旧值这种半状态展示）。
 *
 * 详情读取通过路由参数 id；composable 不内置 watch route，因此在 onMounted 显式调一次。
 */
import { computed, onMounted, reactive, ref } from 'vue'
import { definePageMeta, useI18n, useRoute } from '#imports'
import PageHeader from '../../../components/content/common/PageHeader.vue'
import { useAdminUserDetail } from '../../../composables/admin/useAdminUsers'
import { useAdminGrowth } from '../../../composables/admin/useAdminGrowth'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useSeo } from '../../../composables/ui/useSeo'
import { ApiError } from '../../../services/http'
import type { AdminUserUpdatePayload, AdminWalletUpdatePayload } from '../../../services/admin/users'
import type { AdminGrowthAdjustPayload, AdminGrowthAdjustType } from '../../../services/admin/growth'

definePageMeta({
  layout: 'admin',
  middleware: ['admin']
})

const { t } = useI18n()
const route = useRoute()
const detail = useAdminUserDetail()
const growth = useAdminGrowth()
const feedback = useFeedback()

const userId = computed(() => Number(route.params.id))

useSeo({
  title: () => t('admin.users.detail.title'),
  robots: 'noindex,nofollow'
})

interface ProfileForm {
  username: string
  password: string
  role: AdminUserUpdatePayload['role']
  status: AdminUserUpdatePayload['status']
}

const profileForm = reactive<ProfileForm>({
  username: '',
  password: '',
  role: 'USER',
  status: 'ACTIVE'
})

interface WalletForm {
  balance: string
  points: string
  reason: string
}
const walletForm = reactive<WalletForm>({
  balance: '',
  points: '',
  reason: ''
})

interface GrowthForm {
  amount: string
  type: AdminGrowthAdjustType
  reason: string
}
const growthForm = reactive<GrowthForm>({
  amount: '',
  type: 'POINTS',
  reason: ''
})

const profileSaving = ref(false)
const walletSaving = ref(false)
const growthSaving = ref(false)

const roleOptions: NonNullable<AdminUserUpdatePayload['role']>[] = [
  'USER', 'EDITOR', 'MERCHANT', 'VIP', 'ADMIN', 'SUPER_ADMIN'
]

function syncProfileForm() {
  const u = detail.user.value
  if (!u) return
  profileForm.username = u.username ?? ''
  profileForm.password = ''
  profileForm.role = (u.role as AdminUserUpdatePayload['role']) || 'USER'
  profileForm.status = u.status === 1 ? 'ACTIVE' : 'BANNED'
}

async function reload() {
  if (!Number.isFinite(userId.value) || userId.value <= 0) return
  try {
    await detail.load(userId.value)
    syncProfileForm()
  } catch (err) {
    if (err instanceof ApiError) err.silent = true
    feedback.error(err instanceof Error ? err : t('admin.common.operationFailed'))
  }
}

function handleError(err: unknown) {
  if (err instanceof ApiError) err.silent = true
  feedback.error(err instanceof Error ? err : t('admin.common.operationFailed'))
}

async function submitProfile() {
  if (!Number.isFinite(userId.value)) return
  const payload: AdminUserUpdatePayload = {
    username: profileForm.username.trim() || undefined,
    role: profileForm.role,
    status: profileForm.status
  }
  const pwd = profileForm.password.trim()
  if (pwd) payload.password = pwd
  profileSaving.value = true
  try {
    await detail.update(userId.value, payload)
    syncProfileForm()
    feedback.success(t('admin.common.saveSuccess'))
  } catch (err) {
    handleError(err)
  } finally {
    profileSaving.value = false
  }
}

async function submitWallet() {
  if (!Number.isFinite(userId.value)) return
  const reason = walletForm.reason.trim()
  if (!reason) {
    feedback.warning(t('admin.users.form.reasonPlaceholder'))
    return
  }
  const payload: AdminWalletUpdatePayload = {
    reason,
    idempotencyKey: crypto.randomUUID()
  }
  const balance = walletForm.balance.trim()
  if (balance) payload.balance = balance
  const points = walletForm.points.trim()
  if (points) payload.points = Number(points)
  if (payload.balance === undefined && payload.points === undefined) {
    feedback.warning(t('admin.common.operationFailed'))
    return
  }
  walletSaving.value = true
  try {
    await detail.adjustWallet(userId.value, payload)
    walletForm.balance = ''
    walletForm.points = ''
    walletForm.reason = ''
    feedback.success(t('admin.common.saveSuccess'))
  } catch (err) {
    handleError(err)
  } finally {
    walletSaving.value = false
  }
}

async function submitGrowth() {
  if (!Number.isFinite(userId.value)) return
  const amount = Number(growthForm.amount)
  if (!Number.isFinite(amount) || amount === 0) {
    feedback.warning(t('admin.common.operationFailed'))
    return
  }
  const payload: AdminGrowthAdjustPayload = {
    amount,
    type: growthForm.type,
    reason: growthForm.reason.trim(),
    idempotencyKey: crypto.randomUUID()
  }
  if (!payload.reason) {
    feedback.warning(t('admin.users.form.reasonPlaceholder'))
    return
  }
  growthSaving.value = true
  try {
    await growth.adjustUser(userId.value, payload)
    growthForm.amount = ''
    growthForm.reason = ''
    await detail.load(userId.value)
    feedback.success(t('admin.common.saveSuccess'))
  } catch (err) {
    handleError(err)
  } finally {
    growthSaving.value = false
  }
}

onMounted(() => {
  void reload()
})
</script>

<template>
  <section data-testid="admin-user-detail" class="space-y-5">
    <PageHeader
      icon="i-lucide-user-cog"
      :title="t('admin.users.detail.title')"
      :description="detail.user.value?.nickname ?? detail.user.value?.username ?? '—'"
    >
      <template #actions>
        <NuxtLink
          to="/admin/users"
          class="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <UIcon name="i-lucide-arrow-left" class="size-3.5" />
          {{ t('admin.users.detail.backToList') }}
        </NuxtLink>
      </template>
    </PageHeader>

    <div v-if="detail.pending.value && !detail.user.value" class="rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-12 text-center text-sm text-slate-400 dark:border-slate-800 dark:bg-slate-900">
      {{ t('admin.common.loading') }}
    </div>

    <div v-else-if="!detail.user.value" class="rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-12 text-center text-sm text-slate-400 dark:border-slate-800 dark:bg-slate-900">
      {{ t('admin.common.empty') }}
    </div>

    <div v-else class="grid gap-5 xl:grid-cols-2">
      <!-- 账号信息 -->
      <form
        class="space-y-4 rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
        @submit.prevent="submitProfile"
      >
        <h2 class="text-base font-bold text-slate-900 dark:text-slate-100">
          {{ t('admin.users.detail.sectionProfile') }}
        </h2>

        <div class="space-y-1">
          <label class="block text-xs font-semibold text-slate-500 dark:text-slate-400">{{ t('admin.users.form.username') }}</label>
          <input
            v-model="profileForm.username"
            type="text"
            class="h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
        </div>

        <div class="space-y-1">
          <label class="block text-xs font-semibold text-slate-500 dark:text-slate-400">{{ t('admin.users.form.password') }}</label>
          <input
            v-model="profileForm.password"
            type="password"
            autocomplete="new-password"
            class="h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
        </div>

        <div class="grid gap-3 sm:grid-cols-2">
          <div class="space-y-1">
            <label class="block text-xs font-semibold text-slate-500 dark:text-slate-400">{{ t('admin.users.form.role') }}</label>
            <select
              v-model="profileForm.role"
              class="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option v-for="r in roleOptions" :key="r" :value="r">{{ r }}</option>
            </select>
          </div>
          <div class="space-y-1">
            <label class="block text-xs font-semibold text-slate-500 dark:text-slate-400">{{ t('admin.users.form.status') }}</label>
            <select
              v-model="profileForm.status"
              class="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="ACTIVE">{{ t('admin.users.status.active') }}</option>
              <option value="BANNED">{{ t('admin.users.status.banned') }}</option>
            </select>
          </div>
        </div>

        <div class="flex justify-end pt-1">
          <button
            type="submit"
            class="inline-flex h-9 items-center rounded-md bg-blue-600 px-4 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:opacity-60"
            :disabled="profileSaving"
          >
            {{ t('admin.common.save') }}
          </button>
        </div>
      </form>

      <!-- 资金调整 -->
      <form
        class="space-y-4 rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
        @submit.prevent="submitWallet"
      >
        <h2 class="text-base font-bold text-slate-900 dark:text-slate-100">
          {{ t('admin.users.detail.sectionWallet') }}
        </h2>
        <p class="text-xs text-slate-400">
          {{ t('admin.users.columns.balance') }}: <span class="font-mono">{{ detail.user.value.balance }}</span>
          ·
          {{ t('admin.users.columns.points') }}: <span class="font-mono">{{ detail.user.value.points }}</span>
        </p>

        <div class="space-y-1">
          <label class="block text-xs font-semibold text-slate-500 dark:text-slate-400">{{ t('admin.users.form.balanceLabel') }}</label>
          <input
            v-model="walletForm.balance"
            type="text"
            inputmode="decimal"
            placeholder="0.00"
            class="h-9 w-full rounded-md border border-slate-200 bg-white px-3 font-mono text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
        </div>

        <div class="space-y-1">
          <label class="block text-xs font-semibold text-slate-500 dark:text-slate-400">{{ t('admin.users.form.pointsLabel') }}</label>
          <input
            v-model="walletForm.points"
            type="number"
            min="0"
            class="h-9 w-full rounded-md border border-slate-200 bg-white px-3 font-mono text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
        </div>

        <div class="space-y-1">
          <label class="block text-xs font-semibold text-slate-500 dark:text-slate-400">{{ t('admin.users.form.reason') }}</label>
          <input
            v-model="walletForm.reason"
            type="text"
            :placeholder="t('admin.users.form.reasonPlaceholder')"
            class="h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
        </div>

        <div class="flex justify-end pt-1">
          <button
            type="submit"
            class="inline-flex h-9 items-center rounded-md bg-blue-600 px-4 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:opacity-60"
            :disabled="walletSaving"
          >
            {{ t('admin.common.save') }}
          </button>
        </div>
      </form>

      <!-- 成长干预 -->
      <form
        class="space-y-4 rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 xl:col-span-2"
        @submit.prevent="submitGrowth"
      >
        <h2 class="text-base font-bold text-slate-900 dark:text-slate-100">
          {{ t('admin.users.detail.sectionGrowth') }}
        </h2>
        <p class="text-xs text-slate-400">
          Lv.{{ detail.user.value.level }} · EXP {{ detail.user.value.experience }}
        </p>

        <div class="grid gap-3 sm:grid-cols-3">
          <div class="space-y-1">
            <label class="block text-xs font-semibold text-slate-500 dark:text-slate-400">{{ t('admin.users.form.adjustType') }}</label>
            <select
              v-model="growthForm.type"
              class="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value="POINTS">{{ t('admin.users.form.adjustTypePoints') }}</option>
              <option value="EXPERIENCE">{{ t('admin.users.form.adjustTypeExperience') }}</option>
            </select>
          </div>

          <div class="space-y-1">
            <label class="block text-xs font-semibold text-slate-500 dark:text-slate-400">{{ t('admin.users.form.adjustAmount') }}</label>
            <input
              v-model="growthForm.amount"
              type="number"
              class="h-9 w-full rounded-md border border-slate-200 bg-white px-3 font-mono text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
          </div>

          <div class="space-y-1 sm:col-span-1">
            <label class="block text-xs font-semibold text-slate-500 dark:text-slate-400">{{ t('admin.users.form.reason') }}</label>
            <input
              v-model="growthForm.reason"
              type="text"
              :placeholder="t('admin.users.form.reasonPlaceholder')"
              class="h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
          </div>
        </div>

        <div class="flex justify-end pt-1">
          <button
            type="submit"
            class="inline-flex h-9 items-center rounded-md bg-blue-600 px-4 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:opacity-60"
            :disabled="growthSaving"
          >
            {{ t('admin.common.save') }}
          </button>
        </div>
      </form>
    </div>
  </section>
</template>
