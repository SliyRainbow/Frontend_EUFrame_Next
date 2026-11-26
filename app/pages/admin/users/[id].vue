<script setup lang="ts">
import LoadErrorState from '../../../components/ui/LoadErrorState.vue'
import ConfirmDialog from '../../../components/ui/ConfirmDialog.vue'
import AdminStatusBadge from '../../../components/admin/AdminStatusBadge.vue'
/**
 * 用户详情：账号信息编辑 + 禁言处置 + 资金调整 + 成长干预。
 *
 * 各表单各自独立提交，互不影响——账号、资金、成长任何一个保存成功都会触发详情重拉，
 * 让所有字段同步到最新值（避免余额改了但角色仍是旧值这种半状态展示）。
 * 禁言与处置记录由 UserSanctionPanel 自己取数，编辑也能用；资金与成长只给管理员。
 *
 * 详情读取通过路由参数 id；composable 不内置 watch route，因此在 onMounted 显式调一次。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { definePageMeta, navigateTo, useI18n, useRoute } from '#imports'
import PageHeader from '../../../components/content/common/PageHeader.vue'
import UserSanctionPanel from '../../../components/admin/users/UserSanctionPanel.vue'
import { useAdminUserDetailPage } from '../../../composables/admin/useAdminUserDetailPage'
import { useSeo } from '../../../composables/ui/useSeo'
import { routeParamId } from '../../../utils/id'
import { safeImageUrl } from '../../../utils/safe-url'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { ACCOUNT_STATUS } from '../../../features/user/api/user-admin'

definePageMeta({
  layout: 'admin',
  middleware: ['admin']
})

const { t, te, locale } = useI18n()
const route = useRoute()
const { isAdministrator, currentUser } = useAuthSession()

const userId = computed(() => routeParamId(route.params.id))
const userPage = useAdminUserDetailPage(userId)
const {
  detail,
  profileForm,
  walletForm,
  growthForm,
  profileSaving,
  walletSaving,
  growthSaving,
  roleOptions,
  reload,
  submitProfile,
  submitWallet,
  submitGrowth
} = userPage

/** 系统占位账号不对应真人，后端对它的修改一律拒绝（409）：这里直接不给表单 */
const isSystemAccount = computed(() => detail.user.value?.status === ACCOUNT_STATUS.SYSTEM)

/** 与后端 UserSanctionService 的规则一致：管理员不能被禁言，编辑只有管理员能禁言，也不能禁言自己 */
const muteBlockedReason = computed<'protectedAccount' | 'self' | null>(() => {
  const target = detail.user.value
  if (!target) return null
  if (target.id === currentUser.value?.id) return 'self'
  if (target.role === 'ADMIN' || (target.role === 'EDITOR' && !isAdministrator.value)) return 'protectedAccount'
  return null
})

useSeo({
  title: () => t('admin.users.detail.title'),
  robots: 'noindex,nofollow'
})

onMounted(() => {
  void reload()
})
watch(userId, () => { void reload() })

function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}

const confirmProfileOpen = ref(false)
const confirmWalletOpen = ref(false)

function roleLabel(role: string | null | undefined): string {
  if (!role) return '—'
  const key = `admin.system.opt.role.${role}`
  return te(key) ? t(key) : role
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime())
    ? iso
    : new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }).format(d)
}

const needsProfileConfirm = computed(() => {
  const u = detail.user.value
  if (!u) return false
  const banning = u.status === ACCOUNT_STATUS.ACTIVE && profileForm.status === 'BANNED'
  const promotingAdmin = isAdministrator.value && u.role !== 'ADMIN' && profileForm.role === 'ADMIN'
  return banning || promotingAdmin
})

const profileConfirmMessage = computed(() => {
  const u = detail.user.value
  if (!u) return ''
  if (u.status === ACCOUNT_STATUS.ACTIVE && profileForm.status === 'BANNED') {
    return t('admin.users.confirm.banMessage', { name: u.nickname || u.username || u.id })
  }
  return t('admin.users.confirm.promoteAdminMessage', { name: u.nickname || u.username || u.id })
})

const walletConfirmMessage = computed(() => {
  const u = detail.user.value
  if (!u) return ''
  const nextBalance = walletForm.balance.trim() || String(u.balance ?? '0')
  const nextPoints = walletForm.points.trim() || String(u.points ?? 0)
  return t('admin.users.confirm.walletMessage', {
    oldBalance: u.balance ?? '0',
    newBalance: nextBalance,
    oldPoints: u.points ?? 0,
    newPoints: nextPoints
  })
})

function onRequestSubmitProfile() {
  if (needsProfileConfirm.value) {
    confirmProfileOpen.value = true
    return
  }
  void submitProfile()
}

async function onConfirmProfile() {
  confirmProfileOpen.value = false
  await submitProfile()
}

function onRequestSubmitWallet() {
  if (!walletForm.reason.trim() || (!walletForm.balance.trim() && !walletForm.points.trim())) {
    void submitWallet()
    return
  }
  confirmWalletOpen.value = true
}

async function onConfirmWallet() {
  confirmWalletOpen.value = false
  await submitWallet()
}
</script>

<!-- Material Web selects use native named headline slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <section data-testid="admin-user-detail" class="space-y-5">
    <PageHeader
      icon="i-lucide-user-cog"
      :title="t('admin.users.detail.title')"
      :description="detail.user.value?.nickname ?? detail.user.value?.username ?? '—'"
    >
      <template #actions>
        <md-outlined-button
          v-if="detail.user.value && !isSystemAccount" type="button" data-testid="admin-user-comments"
          @click="navigateTo({ path: '/admin/comments', query: { userId } })"
        >
          <UIcon slot="icon" name="i-lucide-message-square-text" />
          {{ t('admin.users.detail.viewComments') }}
        </md-outlined-button>
        <md-outlined-button type="button" @click="navigateTo('/admin/users')">
          <UIcon slot="icon" name="i-lucide-arrow-left" />
          {{ t('admin.users.detail.backToList') }}
        </md-outlined-button>
      </template>
    </PageHeader>

    <div v-if="detail.pending.value && !detail.user.value" class="grid min-h-48 place-items-center rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)]">
      <md-circular-progress indeterminate :aria-label="t('admin.common.loading')" />
    </div>

    <LoadErrorState v-else-if="detail.error.value && !detail.user.value" :message="t('common.loadFailed')" retry-test-id="admin-user-retry" @retry="reload" />
    <div v-else-if="!detail.user.value" class="rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-12 text-center text-sm text-[var(--md-sys-color-on-surface-variant)]">
      {{ t('admin.common.empty') }}
    </div>

    <div
      v-else-if="isSystemAccount"
      data-testid="admin-user-system-notice"
      class="rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-6 text-sm text-[var(--md-sys-color-on-surface-variant)]"
    >
      {{ t('admin.users.detail.systemAccount') }}
    </div>

    <div v-else class="space-y-5">
      <!-- 用户基础档案概览 -->
      <section
        data-testid="admin-user-overview"
        class="flex flex-wrap items-start justify-between gap-4 rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-6"
      >
        <div class="flex min-w-0 items-center gap-4">
          <div class="grid size-14 shrink-0 place-items-center overflow-hidden rounded-full bg-[var(--md-sys-color-primary-container)] text-lg font-bold text-[var(--md-sys-color-on-primary-container)]">
            <img
              v-if="safeImageUrl(detail.user.value.avatar)"
              :src="safeImageUrl(detail.user.value.avatar)"
              alt=""
              class="size-full object-cover"
            >
            <span v-else>{{ (detail.user.value.nickname || detail.user.value.username || '#').slice(0, 1).toUpperCase() }}</span>
          </div>
          <div class="min-w-0 space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="truncate text-base font-bold text-[var(--md-sys-color-on-surface)]">
                {{ detail.user.value.nickname || detail.user.value.username }}
              </h2>
              <AdminStatusBadge
                size="sm"
                :tone="detail.user.value.status === ACCOUNT_STATUS.ACTIVE ? 'success' : 'danger'"
                :label="detail.user.value.status === ACCOUNT_STATUS.ACTIVE ? t('admin.users.status.active') : t('admin.users.status.banned')"
              />
              <AdminStatusBadge
                size="sm"
                :tone="detail.user.value.role === 'ADMIN' ? 'primary' : detail.user.value.role === 'EDITOR' ? 'info' : 'neutral'"
                :label="roleLabel(detail.user.value.role)"
              />
            </div>
            <p class="flex flex-wrap gap-x-3 gap-y-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              <span>@{{ detail.user.value.username || '—' }}</span>
              <span>UID {{ detail.user.value.id }}</span>
              <span v-if="detail.user.value.email">{{ detail.user.value.email }}</span>
              <span v-if="detail.user.value.phone">{{ detail.user.value.phone }}</span>
              <span>{{ t('admin.users.columns.createdAt') }}: {{ formatDate(detail.user.value.createdAt) }}</span>
            </p>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <md-text-button :href="`/user/${userId}`" target="_blank">
            <UIcon slot="icon" name="i-lucide-external-link" />
            {{ t('admin.users.detail.viewPublicProfile') }}
          </md-text-button>
        </div>
      </section>

      <div class="grid gap-5 xl:grid-cols-2">
      <!-- 账号信息 -->
      <form
        class="space-y-5 rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-6"
        @submit.prevent="onRequestSubmitProfile"
      >
        <h2 class="text-base font-bold text-[var(--md-sys-color-on-surface)]">
          {{ t('admin.users.detail.sectionProfile') }}
        </h2>

        <md-outlined-text-field
            class="w-full"
            type="text"
            :label="t('admin.users.form.username')"
            :value="profileForm.username"
            @input="profileForm.username = valueFromEvent($event)"
          />

        <md-outlined-text-field
            v-if="isAdministrator"
            class="w-full"
            type="password"
            autocomplete="new-password"
            :label="t('admin.users.form.password')"
            :value="profileForm.password"
            @input="profileForm.password = valueFromEvent($event)"
          />

        <div class="grid gap-3 sm:grid-cols-2">
          <md-outlined-select v-if="isAdministrator" class="w-full" menu-positioning="fixed" :label="t('admin.users.form.role')" :value="profileForm.role" @change="profileForm.role = valueFromEvent($event) as typeof profileForm.role">
            <md-select-option v-for="role in roleOptions" :key="role" :value="role"><div slot="headline">{{ roleLabel(role) }}</div></md-select-option>
          </md-outlined-select>
          <md-outlined-select class="w-full" menu-positioning="fixed" :label="t('admin.users.form.status')" :value="profileForm.status" @change="profileForm.status = valueFromEvent($event) as typeof profileForm.status">
            <md-select-option value="ACTIVE"><div slot="headline">{{ t('admin.users.status.active') }}</div></md-select-option>
            <md-select-option value="BANNED"><div slot="headline">{{ t('admin.users.status.banned') }}</div></md-select-option>
          </md-outlined-select>
        </div>

        <div class="flex justify-end pt-1">
          <md-filled-button type="submit" :disabled="profileSaving">
            {{ t('admin.common.save') }}
          </md-filled-button>
        </div>
      </form>

      <UserSanctionPanel :user-id="userId" :blocked-reason="muteBlockedReason" />

      <!-- 资金调整 -->
      <form
        v-if="isAdministrator"
        class="space-y-5 rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-6"
        @submit.prevent="onRequestSubmitWallet"
      >
        <div>
          <h2 class="text-base font-bold text-[var(--md-sys-color-on-surface)]">
            {{ t('admin.users.detail.sectionWallet') }}
          </h2>
          <p class="mt-1 text-xs text-[var(--md-custom-color-on-warning-container)]">
            {{ t('admin.users.detail.sectionWalletHint') }}
          </p>
        </div>
        <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('admin.users.columns.balance') }}: <span class="font-mono font-semibold text-[var(--md-sys-color-on-surface)]">{{ detail.user.value.balance }}</span>
          ·
          {{ t('admin.users.columns.points') }}: <span class="font-mono font-semibold text-[var(--md-sys-color-on-surface)]">{{ detail.user.value.points }}</span>
        </p>

        <md-outlined-text-field
            class="w-full"
            type="text"
            inputmode="decimal"
            placeholder="0.00"
            :label="t('admin.users.form.balanceLabel')"
            :value="walletForm.balance"
            @input="walletForm.balance = valueFromEvent($event)"
          />

        <md-outlined-text-field
            class="w-full"
            type="number"
            min="0"
            :label="t('admin.users.form.pointsLabel')"
            :value="walletForm.points"
            @input="walletForm.points = valueFromEvent($event)"
          />

        <md-outlined-text-field class="w-full" type="text" :label="t('admin.users.form.reason')" :placeholder="t('admin.users.form.reasonPlaceholder')" :value="walletForm.reason" @input="walletForm.reason = valueFromEvent($event)" />

        <div class="flex justify-end pt-1">
          <md-filled-button type="submit" :disabled="walletSaving">
            {{ t('admin.common.save') }}
          </md-filled-button>
        </div>
      </form>

      <!-- 成长干预 -->
      <form
        v-if="isAdministrator"
        class="space-y-5 rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-6"
        @submit.prevent="submitGrowth"
      >
        <div>
          <h2 class="text-base font-bold text-[var(--md-sys-color-on-surface)]">
            {{ t('admin.users.detail.sectionGrowth') }}
          </h2>
          <p class="mt-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('admin.users.detail.sectionGrowthHint') }}
          </p>
        </div>
        <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
          Lv.{{ detail.user.value.level }} · EXP <span class="font-mono font-semibold text-[var(--md-sys-color-on-surface)]">{{ detail.user.value.experience }}</span>
        </p>

        <div class="grid gap-3 sm:grid-cols-2">
          <md-outlined-select class="w-full" menu-positioning="fixed" :label="t('admin.users.form.adjustType')" :value="growthForm.type" @change="growthForm.type = valueFromEvent($event) as typeof growthForm.type">
            <md-select-option value="POINTS"><div slot="headline">{{ t('admin.users.form.adjustTypePoints') }}</div></md-select-option>
            <md-select-option value="EXPERIENCE"><div slot="headline">{{ t('admin.users.form.adjustTypeExperience') }}</div></md-select-option>
          </md-outlined-select>

          <md-outlined-text-field class="w-full" type="number" :label="t('admin.users.form.adjustAmount')" :value="growthForm.amount" @input="growthForm.amount = valueFromEvent($event)" />
        </div>

        <md-outlined-text-field class="w-full" type="text" :label="t('admin.users.form.reason')" :placeholder="t('admin.users.form.reasonPlaceholder')" :value="growthForm.reason" @input="growthForm.reason = valueFromEvent($event)" />

        <div class="flex justify-end pt-1">
          <md-filled-button type="submit" :disabled="growthSaving">
            {{ t('admin.common.save') }}
          </md-filled-button>
        </div>
      </form>
      </div>
    </div>

    <ConfirmDialog
      :open="confirmProfileOpen"
      :title="t('admin.users.confirm.profileTitle')"
      :message="profileConfirmMessage"
      :submitting="profileSaving"
      tone="danger"
      @close="confirmProfileOpen = false"
      @confirm="onConfirmProfile"
    />

    <ConfirmDialog
      :open="confirmWalletOpen"
      :title="t('admin.users.confirm.walletTitle')"
      :message="walletConfirmMessage"
      :submitting="walletSaving"
      tone="danger"
      @close="confirmWalletOpen = false"
      @confirm="onConfirmWallet"
    />
  </section>
</template>
