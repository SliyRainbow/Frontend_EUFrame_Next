import { computed, reactive, ref, watch, type Ref } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import { useAdminUserDetail } from './useAdminUsers'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'
import { useFeedback } from '../ui/useFeedback'
import { ApiError } from '../../services/http'
import type { AdminUserUpdatePayload, AdminWalletUpdatePayload } from '../../features/user/api/admin'
import { adjustAdminUserGrowth, type AdminGrowthAdjustPayload, type AdminGrowthAdjustType } from '../../features/user/api/growthAdmin'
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
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const detail = useAdminUserDetail(userId)
  const feedback = useFeedback()
  const hasValidUserId = computed(() => isValidId(userId.value))
  const { sessionKey, isAdministrator } = useAuthSession()
  const identity = computed(() => JSON.stringify([sessionKey.value, userId.value]))
  const reads = useRequestScope(identity)
  const writes = useRequestScope(identity)
  const retryKeys = new Map<string, string>()
  function operationKey(signature: string) {
    if (!retryKeys.has(signature)) retryKeys.set(signature, crypto.randomUUID())
    return retryKeys.get(signature)!
  }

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
  watch(identity, () => {
    Object.assign(profileForm, { username: '', password: '', role: 'USER', status: 'ACTIVE' })
    Object.assign(walletForm, { balance: '', points: '', reason: '' })
    Object.assign(growthForm, { amount: '', type: 'POINTS', reason: '' })
    profileSaving.value = walletSaving.value = growthSaving.value = false
    retryKeys.clear()
  }, { flush: 'sync' })

  const roleOptions: NonNullable<AdminUserUpdatePayload['role']>[] = [
    'USER', 'EDITOR', 'MERCHANT', 'VIP', 'ADMIN'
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
    const request = reads.begin(true)
    try {
      await detail.load(userId.value)
      if (request.current()) syncProfileForm()
    } catch (error) {
      if (request.current()) handleError(error)
    } finally { request.finish() }
  }

  async function submitProfile() {
    if (!hasValidUserId.value || profileSaving.value || !detail.user.value) return
    const request = writes.begin()
    const payload: AdminUserUpdatePayload = {
      username: isAdministrator.value ? (profileForm.username.trim() || undefined) : undefined,
      role: isAdministrator.value ? profileForm.role : undefined,
      status: profileForm.status
    }
    const password = isAdministrator.value ? profileForm.password.trim() : ''
    if (password) payload.password = password

    profileSaving.value = true
    try {
      await detail.update(userId.value, payload)
      if (!request.current()) return
      syncProfileForm()
      feedback.success(t('admin.common.saveSuccess'))
    } catch (error) {
      if (request.current()) handleError(error)
    } finally {
      if (request.current()) profileSaving.value = false
      request.finish()
    }
  }

  async function submitWallet() {
    if (!hasValidUserId.value || walletSaving.value || !detail.user.value) return
    const reason = walletForm.reason.trim()
    if (!reason) {
      feedback.warning(t('admin.users.form.reasonPlaceholder'))
      return
    }

    const payload: AdminWalletUpdatePayload = { reason, idempotencyKey: '' }
    const balance = walletForm.balance.trim()
    if (balance) payload.balance = balance
    const points = walletForm.points.trim()
    if (points) payload.points = Number(points)
    if (payload.balance === undefined && payload.points === undefined) {
      feedback.warning(t('admin.common.operationFailed'))
      return
    }

    const signature = JSON.stringify(['wallet', payload.balance, payload.points, reason])
    payload.idempotencyKey = operationKey(signature)
    const request = writes.begin()
    walletSaving.value = true
    try {
      await detail.adjustWallet(userId.value, payload)
      if (!request.current()) return
      retryKeys.delete(signature)
      walletForm.balance = ''
      walletForm.points = ''
      walletForm.reason = ''
      feedback.success(t('admin.common.saveSuccess'))
    } catch (error) {
      if (request.current()) handleError(error)
    } finally {
      if (request.current()) walletSaving.value = false
      request.finish()
    }
  }

  async function submitGrowth() {
    if (!hasValidUserId.value || growthSaving.value || !detail.user.value) return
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

    const signature = JSON.stringify(['growth', amount, growthForm.type, reason])
    const payload: AdminGrowthAdjustPayload = {
      amount,
      type: growthForm.type,
      reason,
      idempotencyKey: operationKey(signature)
    }
    const request = writes.begin()
    const targetId = userId.value
    growthSaving.value = true
    try {
      await adjustAdminUserGrowth(targetId, payload, { apiBase, signal: request.signal })
      if (!request.current()) return
      retryKeys.delete(signature)
      growthForm.amount = ''
      growthForm.reason = ''
      await detail.load(targetId)
      if (!request.current()) return
      feedback.success(t('admin.common.saveSuccess'))
    } catch (error) {
      if (request.current()) handleError(error)
    } finally {
      if (request.current()) growthSaving.value = false
      request.finish()
    }
  }

  return {
    detail,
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
