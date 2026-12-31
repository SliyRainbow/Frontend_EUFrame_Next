import { defineComponent, effectScope } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks, toastEntries, useI18n } from '#imports'
import AdminDashboardPanel from '../../app/components/admin/dashboard/AdminDashboardPanel.vue'
import ImageCropperDialog from '../../app/components/shared/ImageCropperDialog.vue'
import { useAdminDashboard } from '../../app/composables/admin/useAdminDashboard'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'
import { useMessageCenter } from '../../app/composables/message/useMessageCenter'
import { useSiteSettings } from '../../app/composables/system/useSiteSettings'
import {
  deleteAdminForumBoardCategory,
  updateAdminForumBoardCategory
} from '../../app/features/forum/api/admin'
import type {
  MessageSocketClient,
  MessageSocketErrorReceipt
} from '../../app/features/message/realtime/socket'
import { ApiError } from '../../app/services/http'
import { resolveErrorMessage } from '../../app/utils/errorMessage'

const dashboardApi = vi.hoisted(() => ({
  stats: vi.fn(),
  users: vi.fn(),
  queue: vi.fn()
}))

const siteSettingsApi = vi.hoisted(() => ({
  fetchPublicSiteSettings: vi.fn()
}))

vi.mock('../../app/features/system/api/adminDashboard', () => ({
  fetchAdminDashboardStats: dashboardApi.stats,
  fetchAdminDashboardBadges: vi.fn().mockResolvedValue({
    content: 0,
    forumTopics: 0,
    comments: 0,
    openReports: 0,
    moderatorApplications: 0,
    merchantApplications: 0,
    products: 0,
    afterSales: 0,
    refunds: 0,
    withdrawals: 0
  })
}))
vi.mock('../../app/features/user/api/admin', () => ({
  fetchAdminUsers: dashboardApi.users
}))
vi.mock('../../app/features/content/api/review', () => ({
  fetchReviewQueue: dashboardApi.queue
}))
vi.mock('../../app/composables/ui/useToast', async () => {
  const { useToast } = await import('#imports')
  return { useToast }
})

vi.mock('../../app/features/system/api/siteSettings', () => ({
  fetchPublicSiteSettings: siteSettingsApi.fetchPublicSiteSettings
}))

const cropperCanvasState = vi.hoisted(() => ({
  canvas: null as HTMLCanvasElement | null
}))

vi.mock('vue-advanced-cropper', () => ({
  Cropper: defineComponent({
    name: 'Cropper',
    setup(_props, { expose }) {
      expose({
        getResult: () => ({ canvas: cropperCanvasState.canvas })
      })
      return () => null
    }
  })
}))

describe('localized error fallbacks across en-US and zh-CN', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    dashboardApi.stats.mockReset()
    dashboardApi.users.mockReset()
    dashboardApi.queue.mockReset()
    siteSettingsApi.fetchPublicSiteSettings.mockReset()
    dashboardApi.users.mockResolvedValue({ content: [] })
    dashboardApi.queue.mockResolvedValue({ content: [] })
    cropperCanvasState.canvas = null
  })

  describe('forum admin categoryAction', () => {
    it.each([
      ['en-US', 'Updating the category failed', 'Deleting the category failed'],
      ['zh-CN', '分类更新失败', '分类删除失败']
    ] as const)('resolves update and delete category fallback keys in %s', async (locale, expectedUpdate, expectedDelete) => {
      const i18n = useI18n()
      i18n.setLocale(locale)
      const failingFetcher = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))

      let updateErr: unknown
      try {
        await updateAdminForumBoardCategory('10', { name: 'General', sort: 1 }, { fetcher: failingFetcher })
      } catch (err) {
        updateErr = err
      }
      expect(updateErr).toBeInstanceOf(ApiError)
      expect((updateErr as ApiError).code).toBe('api.admin.updateAdminForumBoardCategory')
      expect(resolveErrorMessage(updateErr, i18n.t, 'api.invalid_request')).toBe(expectedUpdate)

      let deleteErr: unknown
      try {
        await deleteAdminForumBoardCategory('10', { fetcher: failingFetcher })
      } catch (err) {
        deleteErr = err
      }
      expect(deleteErr).toBeInstanceOf(ApiError)
      expect((deleteErr as ApiError).code).toBe('api.admin.deleteAdminForumBoardCategory')
      expect(resolveErrorMessage(deleteErr, i18n.t, 'api.invalid_request')).toBe(expectedDelete)
    })
  })

  describe('useAdminDashboard and AdminDashboardPanel', () => {
    it.each([
      ['en-US', 'Could not load dashboard statistics'],
      ['zh-CN', '仪表盘统计加载失败']
    ] as const)('stores the caught error and renders localized fallback in %s', async (locale, expectedMessage) => {
      const i18n = useI18n()
      i18n.setLocale(locale)
      const failure = new TypeError('Failed to fetch')
      dashboardApi.stats.mockRejectedValue(failure)

      const scope = effectScope()
      const dashboard = scope.run(useAdminDashboard)!
      await expect(dashboard.load()).rejects.toBe(failure)
      expect(dashboard.error.value).toBe(failure)
      expect(resolveErrorMessage(dashboard.error.value, i18n.t, 'api.admin.fetchAdminDashboardStats')).toBe(expectedMessage)
      scope.stop()

      const wrapper = mount(AdminDashboardPanel, {
        global: {
          stubs: {
            PageHeader: { template: '<div><slot /><slot name="actions" /></div>' },
            StatCard: true,
            StatusBadge: true,
            EmptyState: true,
            UIcon: true,
            NuxtLink: { template: '<a><slot /></a>' }
          }
        }
      })
      await flushPromises()
      expect(wrapper.text()).toContain(expectedMessage)
    })
  })

  describe('useSiteSettings', () => {
    it.each([
      ['en-US', 'Could not load site settings'],
      ['zh-CN', '站点设置加载失败']
    ] as const)('falls back to api.system.fetchPublicSiteSettings key that translates in %s', async (locale, expectedMessage) => {
      const i18n = useI18n()
      i18n.setLocale(locale)
      siteSettingsApi.fetchPublicSiteSettings.mockRejectedValueOnce(new Error(''))

      const settings = useSiteSettings()
      settings.invalidate()
      await settings.load()

      expect(settings.error.value).toBe('api.system.fetchPublicSiteSettings')
      expect(i18n.t(settings.error.value!)).toBe(expectedMessage)
    })
  })

  describe('useMessageCenter socket error receipts', () => {
    it.each([
      ['en-US', 'Could not send the private message'],
      ['zh-CN', '私信发送失败']
    ] as const)('translates api.message.* fallback keys in %s and preserves non-empty server messages', async (locale, expectedFallback) => {
      const i18n = useI18n()
      i18n.setLocale(locale)
      const session = useAuthSession() as unknown as {
        authToken: { value: string | null }
        currentUser: { value: unknown }
      }
      session.authToken.value = 'tok'
      session.currentUser.value = { id: '10', nickname: 'me', email: '', avatarGradient: 'g', avatarUrl: '', username: 'me', role: 'USER' }

      let errorHandler: ((error: MessageSocketErrorReceipt) => void) | null = null
      const readyHandlers = new Set<() => void>()
      const fakeSocket: MessageSocketClient = {
        async connect() {
          for (const h of readyHandlers) h()
        },
        async disconnect() {
          errorHandler = null
          readyHandlers.clear()
        },
        isConnected: () => true,
        onReady(handler) {
          readyHandlers.add(handler)
          return () => { readyHandlers.delete(handler) }
        },
        onClose: () => () => {},
        subscribeMessages(_h, onSubscribed) {
          onSubscribed?.()
          return { unsubscribe() {} }
        },
        subscribeRead: () => ({ unsubscribe() {} }),
        subscribeReadBulk: () => ({ unsubscribe() {} }),
        subscribeErrors(handler) {
          errorHandler = handler
          return { unsubscribe() { errorHandler = null } }
        },
        sendMessage() {},
        ack() {}
      }

      const center = useMessageCenter({ clientOverride: fakeSocket })
      await center.connect()
      await flushPromises()

      errorHandler?.({ clientId: 'c-1', message: 'api.message.sendPrivateMessage' })
      expect(toastEntries.at(-1)?.title).toBe(expectedFallback)

      errorHandler?.({ clientId: 'c-2', message: 'Recipient has blocked you' })
      expect(toastEntries.at(-1)?.title).toBe('Recipient has blocked you')

      await center.disconnect()
    })
  })

  describe('ImageCropperDialog', () => {
    it.each([
      ['en-US', 'Could not crop the image'],
      ['zh-CN', '裁剪失败']
    ] as const)('reports localized crop failure via useFeedback, resets submitting, and keeps dialog open in %s', async (locale, expectedMessage) => {
      const i18n = useI18n()
      i18n.setLocale(locale)
      const createObjectUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-image')
      const revokeObjectUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})

      const fakeCanvas = document.createElement('canvas')
      fakeCanvas.width = 256
      fakeCanvas.height = 256
      fakeCanvas.toBlob = vi.fn((cb: BlobCallback) => {
        cb(null)
      })
      cropperCanvasState.canvas = fakeCanvas

      const file = new File(['abc'], 'avatar.png', { type: 'image/png' })
      const wrapper = mount(ImageCropperDialog, {
        props: {
          open: true,
          file,
          aspectRatio: 1
        },
        global: {
          stubs: {
            ModalDialog: {
              props: ['open', 'title'],
              template: '<div v-if="open"><slot /><slot name="actions" /></div>'
            }
          }
        }
      })

      const confirmButton = wrapper.findAll('button').find(btn => btn.classes().includes('ui-dialog-btn--primary'))!
      expect(confirmButton.attributes('disabled')).toBeUndefined()

      await confirmButton.trigger('click')
      await flushPromises()

      expect(toastEntries.at(-1)?.title).toBe(expectedMessage)
      expect(wrapper.emitted('update:open')).toBeUndefined()
      expect(wrapper.emitted('cropped')).toBeUndefined()
      expect(confirmButton.attributes('disabled')).toBeUndefined()

      createObjectUrlSpy.mockRestore()
      revokeObjectUrlSpy.mockRestore()
    })
  })
})
