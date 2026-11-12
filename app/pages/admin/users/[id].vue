<script setup lang="ts">
import LoadErrorState from '../../../components/ui/LoadErrorState.vue'
/**
 * 用户详情：账号信息编辑 + 禁言处置 + 资金调整 + 成长干预。
 *
 * 各表单各自独立提交，互不影响——账号、资金、成长任何一个保存成功都会触发详情重拉，
 * 让所有字段同步到最新值（避免余额改了但角色仍是旧值这种半状态展示）。
 * 禁言与处置记录由 UserSanctionPanel 自己取数，编辑也能用；资金与成长只给管理员。
 *
 * 详情读取通过路由参数 id；composable 不内置 watch route，因此在 onMounted 显式调一次。
 */
import { computed, onMounted, watch } from 'vue'
import { definePageMeta, navigateTo, useI18n, useRoute } from '#imports'
import PageHeader from '../../../components/content/common/PageHeader.vue'
import UserSanctionPanel from '../../../components/admin/users/UserSanctionPanel.vue'
import { useAdminUserDetailPage } from '../../../composables/admin/useAdminUserDetailPage'
import { useSeo } from '../../../composables/ui/useSeo'
import { routeParamId } from '../../../utils/id'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { ACCOUNT_STATUS } from '../../../features/user/api/user-admin'

definePageMeta({
  layout: 'admin',
  middleware: ['admin']
})

const { t } = useI18n()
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
      <md-circular-progress indeterminate aria-label="正在加载用户信息" />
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

    <div v-else class="grid gap-5 xl:grid-cols-2">
      <!-- 账号信息 -->
      <form
        class="space-y-5 rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-6"
        @submit.prevent="submitProfile"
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
          <md-outlined-select v-if="isAdministrator" class="w-full" :label="t('admin.users.form.role')" :value="profileForm.role" @change="profileForm.role = valueFromEvent($event) as typeof profileForm.role">
            <md-select-option v-for="role in roleOptions" :key="role" :value="role"><div slot="headline">{{ role }}</div></md-select-option>
          </md-outlined-select>
          <md-outlined-select class="w-full" :label="t('admin.users.form.status')" :value="profileForm.status" @change="profileForm.status = valueFromEvent($event) as typeof profileForm.status">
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
        @submit.prevent="submitWallet"
      >
        <h2 class="text-base font-bold text-[var(--md-sys-color-on-surface)]">
          {{ t('admin.users.detail.sectionWallet') }}
        </h2>
        <p class="text-xs text-slate-400">
          {{ t('admin.users.columns.balance') }}: <span class="font-mono">{{ detail.user.value.balance }}</span>
          ·
          {{ t('admin.users.columns.points') }}: <span class="font-mono">{{ detail.user.value.points }}</span>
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
        class="space-y-5 rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-6 xl:col-span-2"
        @submit.prevent="submitGrowth"
      >
        <h2 class="text-base font-bold text-[var(--md-sys-color-on-surface)]">
          {{ t('admin.users.detail.sectionGrowth') }}
        </h2>
        <p class="text-xs text-slate-400">
          Lv.{{ detail.user.value.level }} · EXP {{ detail.user.value.experience }}
        </p>

        <div class="grid gap-3 sm:grid-cols-3">
          <md-outlined-select class="w-full" :label="t('admin.users.form.adjustType')" :value="growthForm.type" @change="growthForm.type = valueFromEvent($event) as typeof growthForm.type">
            <md-select-option value="POINTS"><div slot="headline">{{ t('admin.users.form.adjustTypePoints') }}</div></md-select-option>
            <md-select-option value="EXPERIENCE"><div slot="headline">{{ t('admin.users.form.adjustTypeExperience') }}</div></md-select-option>
          </md-outlined-select>

          <md-outlined-text-field class="w-full" type="number" :label="t('admin.users.form.adjustAmount')" :value="growthForm.amount" @input="growthForm.amount = valueFromEvent($event)" />

          <md-outlined-text-field class="w-full" type="text" :label="t('admin.users.form.reason')" :placeholder="t('admin.users.form.reasonPlaceholder')" :value="growthForm.reason" @input="growthForm.reason = valueFromEvent($event)" />
        </div>

        <div class="flex justify-end pt-1">
          <md-filled-button type="submit" :disabled="growthSaving">
            {{ t('admin.common.save') }}
          </md-filled-button>
        </div>
      </form>
    </div>
  </section>
</template>
