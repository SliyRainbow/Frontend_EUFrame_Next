import { computed, reactive, ref, type Ref } from 'vue'
import { useI18n } from '#imports'
import { useAdminUserDetail } from './useAdminUsers'
import { useAdminGrowth } from './useAdminGrowth'
import { useFeedback } from '../ui/useFeedback'
import { ApiError } from '../../services/http'
import type { AdminUserUpdatePayload, AdminWalletUpdatePayload } from '../../services/admin/users'
import type { AdminGrowthAdjustPayload, AdminGrowthAdjustType } from '../../services/admin/growth'
import { isValidId } from '../../utils/id'

interface ProfileForm {
  username: string
  password: string
  role: AdminUserUpdatePayload['role']
  status: AdminUserUpdatePayload['status']
}

interface WalletForm {
  balance: string
  points: string
  reason: string
}

interface GrowthForm {
  amount: string
  type: AdminGrowthAdjustType
  reason: string
}

export function useAdminUserDetailPage(userId: Readonly<Ref<string>>) {
  const { t } = useI18n()
  const detail = useAdminUserDetail()
  const growth = useAdminGrowth()
  const feedback = useFeedback()
  const hasValidUserId = computed(() => isValidId(userId.value))

  const profileForm = reactive<ProfileForm>({
    username: '',
    password: '',
    role: 'USER',
    status: 'ACTIVE'
  })
  const walletForm = reactive<WalletForm>({ balance: '', points: '', reason: '' })
  const growthForm = reactive<GrowthForm>({ amount: '', type: 'POINTS', reason: '' })

  const profileSaving = ref(false)
  const walletSaving = ref(false)
  const growthSaving = ref(false)

  const roleOptions: NonNullable<AdminUserUpdatePayload['role']>[] = [
    'USER', 'EDITOR', 'MERCHANT', 'VIP', 'ADMIN', 'SUPER_ADMIN'
  ]

  function syncProfileForm() {
    const user = detail.user.value
    if (!user) return
    profileForm.username = user.username ?? ''
    profileForm.password = ''
    profileForm.role = (user.role as AdminUserUpdatePayload['role']) || 'USER'
    profileForm.status = user.status === 1 ? 'ACTIVE' : 'BANNED'
  }

  function handleError(error: unknown) {
    if (error instanceof ApiError) error.silent = true
    feedback.error(error instanceof Error ? error : t('admin.common.operationFailed'))
  }

  async function reload() {
    if (!hasValidUserId.value) return
    try {
      await detail.load(userId.value)
      syncProfileForm()
    } catch (error) {
      handleError(error)
    }
  }

  async function submitProfile() {
    if (!hasValidUserId.value) return
    const payload: AdminUserUpdatePayload = {
      username: profileForm.username.trim() || undefined,
      role: profileForm.role,
      status: profileForm.status
    }
    const password = profileForm.password.trim()
    if (password) payload.password = password

    profileSaving.value = true
    try {
      await detail.update(userId.value, payload)
      syncProfileForm()
      feedback.success(t('admin.common.saveSuccess'))
    } catch (error) {
      handleError(error)
    } finally {
      profileSaving.value = false
    }
  }

  async function submitWallet() {
    if (!hasValidUserId.value) return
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
    } catch (error) {
      handleError(error)
    } finally {
      walletSaving.value = false
    }
  }

  async function submitGrowth() {
    if (!hasValidUserId.value) return
    const amount = Number(growthForm.amount)
    if (!Number.isFinite(amount) || amount === 0) {
      feedback.warning(t('admin.common.operationFailed'))
      return
    }
    const reason = growthForm.reason.trim()
    if (!reason) {
      feedback.warning(t('admin.users.form.reasonPlaceholder'))
      return
    }

    const payload: AdminGrowthAdjustPayload = {
      amount,
      type: growthForm.type,
      reason,
      idempotencyKey: crypto.randomUUID()
    }
    growthSaving.value = true
    try {
      await growth.adjustUser(userId.value, payload)
      growthForm.amount = ''
      growthForm.reason = ''
      await detail.load(userId.value)
      feedback.success(t('admin.common.saveSuccess'))
    } catch (error) {
      handleError(error)
    } finally {
      growthSaving.value = false
    }
  }

  return {
    detail,
    growth,
    hasValidUserId,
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
  }
}
