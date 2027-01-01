/**
 * FormField 实时区域升级与非认证表单无障碍错误播报回归测试（WCAG 2.2 SC 3.3.1 / SC 4.1.3 / F103）。
 *
 * 独立于 form-field.test.ts，覆盖 FormField 插槽元数据、FormErrorAlert 持久挂载、
 * 既有 FormField 调用方、AdminCategoriesPanel、account/profile、CommentPanel、
 * AccountHero、VideoPlayerPanel 与 ForumQuickPost。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { h, nextTick, ref } from 'vue'
import { resetNuxtImportMocks } from '#imports'
import FormField from '../../../app/components/ui/FormField.vue'
import EvaluationHideDialog from '../../../app/components/admin/commerce/EvaluationHideDialog.vue'
import ReportDialog from '../../../app/components/moderation/ReportDialog.vue'
import SanctionAppealDialog from '../../../app/components/moderation/SanctionAppealDialog.vue'
import AdminDecorationDialog from '../../../app/components/admin/AdminDecorationDialog.vue'
import AdminCategoriesPanel from '../../../app/components/admin/commerce/AdminCategoriesPanel.vue'
import ProfilePage from '../../../app/pages/account/profile.vue'
import AccountHero from '../../../app/components/account/AccountHero.vue'
import CommentPanel from '../../../app/components/content/detail/CommentPanel.vue'
import VideoPlayerPanel from '../../../app/components/content/detail/VideoPlayerPanel.vue'
import ForumQuickPost from '../../../app/components/forum/ForumQuickPost.vue'
import type { UserProfileVO, UserUpdatePayload } from '../../../app/features/user/api/profile'
import type { ForumBoard } from '../../../app/features/forum/api/forum'

function buildProfile(overrides: Partial<UserProfileVO> = {}): UserProfileVO {
  return {
    id: '13',
    username: 'a11y_member',
    nickname: '测试成员',
    avatar: '',
    banner: '',
    bio: '',
    ipLocation: null,
    role: 'USER',
    level: 1,
    experience: 0,
    points: 200,
    balance: 0,
    gender: 'SECRET',
    race: '',
    location: '',
    birthday: '',
    qqId: '',
    qqBound: false,
    wxBound: false,
    createdAt: '2026-12-19T00:00:00Z',
    followed: false,
    followerCount: 0,
    followingCount: 0,
    contentCount: 0,
    videoCount: 0,
    musicCount: 0,
    galleryCount: 0,
    gameCount: 0,
    literatureCount: 0,
    postCount: 0,
    commentCount: 0,
    favoriteCount: 0,
    likeCount: 0,
    decorations: { avatarFrame: null, title: null },
    theme: null,
    ...overrides
  }
}

const profileRef = ref<UserProfileVO | null>(buildProfile())
const profilePendingRef = ref(false)
const profileErrorRef = ref<string | null>(null)
const profileUpdateSpy = vi.fn(async (payload: UserUpdatePayload): Promise<UserProfileVO> => {
  const next = buildProfile({
    ...(profileRef.value ?? {}),
    username: payload.username ?? profileRef.value?.username ?? '',
    nickname: payload.nickname ?? profileRef.value?.nickname ?? '',
    bio: payload.bio ?? profileRef.value?.bio ?? ''
  })
  profileRef.value = next
  return next
})
const profileRefreshSpy = vi.fn(async () => profileRef.value)

vi.mock('../../../app/composables/user/useCurrentUserProfile', () => ({
  useCurrentUserProfile: () => ({
    profile: profileRef,
    pending: profilePendingRef,
    error: profileErrorRef,
    update: profileUpdateSpy,
    refresh: profileRefreshSpy
  })
}))

const settingsRef = ref({
  registration: {
    allowChangeUsername: true,
    usernameMinLength: 4,
    enableProfileRace: true
  }
})
const communitySettingsRef = ref({
  allowNewThreads: true,
  minLevelToPost: 0,
  requireEmailVerificationToPost: false
})
vi.mock('../../../app/composables/system/useSiteSettings', () => ({
  useSiteSettings: () => ({ settings: settingsRef, community: communitySettingsRef })
}))

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const uploader = vi.hoisted(() => ({ upload: vi.fn() }))
vi.mock('../../../app/composables/ui/useFileUpload', async () => {
  const { computed, ref } = await import('vue')
  return {
    useFileUpload: () => ({
      upload: uploader.upload,
      uploading: ref(false),
      accept: computed(() => 'image/png,image/webp')
    })
  }
})

const authSession = {
  sessionKey: ref('user:13'),
  isAuthenticated: ref(true),
  isBackoffice: ref(false),
  currentUser: ref<{ id: string, role: string, avatarUrl?: string } | null>({ id: '13', role: 'USER' })
}
vi.mock('../../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => authSession }))
vi.mock('../../../app/composables/auth/useAuthDialog', () => ({ useAuthDialog: () => ({ openAuthDialog: vi.fn() }) }))
vi.mock('../../../app/composables/forum/useForumModeration', () => ({
  useForumModeration: () => ({ canModerate: () => false })
}))
vi.mock('../../../app/composables/system/useUploadPolicy', () => ({
  useUploadPolicy: () => ({ hint: () => '' })
}))
vi.mock('../../../app/features/commerce/api/categoryAdmin', () => ({
  fetchAdminCategories: vi.fn(async () => []),
  createCategory: vi.fn(),
  updateCategory: vi.fn(),
  activateCategory: vi.fn(),
  deactivateCategory: vi.fn(),
  deleteCategory: vi.fn()
}))
vi.mock('../../../app/features/decoration/api/admin', () => ({
  createCatalogItem: vi.fn(),
  updateCatalogItem: vi.fn()
}))

const commonStubs = {
  'UIcon': { props: ['name'], template: '<span :data-icon="name" />' },
  'Teleport': true,
  'NuxtLink': { props: ['to'], template: '<a :href="to"><slot /></a>' },
  'ContentPublisherAvatar': true,
  'md-ripple': true,
  'md-filled-button': {
    props: ['disabled'],
    template: '<button type="button" :disabled="disabled" @click="$emit(\'click\', $event)"><slot /></button>'
  },
  'md-text-button': {
    props: ['disabled'],
    template: '<button type="button" :disabled="disabled" @click="$emit(\'click\', $event)"><slot /></button>'
  },
  'md-outlined-button': {
    props: ['disabled'],
    template: '<button type="button" :disabled="disabled" @click="$emit(\'click\', $event)"><slot /></button>'
  },
  'md-filter-chip': {
    props: ['label', 'selected'],
    template: '<button type="button" @click="$emit(\'click\', $event)">{{ label }}</button>'
  },
  'md-assist-chip': {
    props: ['label'],
    template: '<button type="button" @click="$emit(\'click\', $event)">{{ label }}</button>'
  },
  'md-chip-set': { template: '<div><slot /></div>' }
}

describe('FormField live-region errors and scoped ARIA metadata', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    profileRef.value = buildProfile()
    profilePendingRef.value = false
    profileErrorRef.value = null
    settingsRef.value = {
      registration: {
        allowChangeUsername: true,
        usernameMinLength: 4,
        enableProfileRace: true
      }
    }
    profileUpdateSpy.mockReset()
    profileUpdateSpy.mockImplementation(async (payload: UserUpdatePayload): Promise<UserProfileVO> => {
      const next = buildProfile({
        ...(profileRef.value ?? {}),
        username: payload.username ?? profileRef.value?.username ?? '',
        nickname: payload.nickname ?? profileRef.value?.nickname ?? '',
        bio: payload.bio ?? profileRef.value?.bio ?? ''
      })
      profileRef.value = next
      return next
    })
    uploader.upload.mockReset()
    feedback.success.mockReset()
    feedback.error.mockReset()
  })

  it('exposes id, errorId, hintId, describedBy, and invalid via slot and mounts FormErrorAlert with role="alert"', async () => {
    const wrapper = mount(FormField, {
      props: {
        id: 'slug-field',
        label: 'Slug',
        hint: '仅限小写字母和短横线',
        error: ''
      },
      slots: {
        default: (slotProps: { id: string, errorId: string, hintId: string, describedBy?: string, invalid: boolean }) =>
          h('input', {
            'id': slotProps.id,
            'data-error-id': slotProps.errorId,
            'data-hint-id': slotProps.hintId,
            'aria-describedby': slotProps.describedBy,
            'aria-invalid': slotProps.invalid ? 'true' : undefined
          })
      }
    })

    const input = wrapper.get('input')
    const alert = wrapper.get('[role="alert"]')
    const hint = wrapper.get('.ui-dialog-field__hint')

    expect(input.attributes('id')).toBe('slug-field')
    expect(input.attributes('data-error-id')).toBe('slug-field-error')
    expect(input.attributes('data-hint-id')).toBe('slug-field-hint')
    expect(input.attributes('aria-describedby')).toBe('slug-field-hint')
    expect(input.attributes('aria-invalid')).toBeUndefined()
    expect(hint.attributes('id')).toBe('slug-field-hint')
    expect(alert.attributes('id')).toBe('slug-field-error')
    expect(alert.attributes('aria-atomic')).toBe('true')
    expect(alert.classes()).toContain('sr-only')

    await wrapper.setProps({ error: '格式无效' })
    expect(input.attributes('aria-invalid')).toBe('true')
    expect(input.attributes('aria-describedby')).toBe('slug-field-error')
    expect(alert.classes()).toContain('ui-dialog-error')
    expect(alert.text()).toBe('格式无效')
    expect(wrapper.find('.ui-dialog-field__hint').exists()).toBe(false)

    const firstSpan = alert.get('span').element
    await wrapper.setProps({ error: '长度超出限制' })
    const secondSpan = alert.get('span').element
    expect(secondSpan).not.toBe(firstSpan)
    expect(alert.text()).toBe('长度超出限制')
  })

  it('links FormField callers to their hint and error live regions via aria-describedby', async () => {
    const hideWrapper = mount(EvaluationHideDialog, {
      props: { open: true, busy: false, evaluation: { id: '1', authorNickname: 'A', content: 'hi', score: 5, rating: 5, imageUrls: [] } as never },
      global: { stubs: commonStubs }
    })
    const hideTextarea = hideWrapper.get('[data-testid="admin-evaluations-reason"]')
    const hideDescribedBy = hideTextarea.attributes('aria-describedby')
    expect(hideDescribedBy).toBeTruthy()
    expect(hideWrapper.get(`#${CSS.escape(hideDescribedBy!)}`).classes()).toContain('ui-dialog-field__hint')

    const reportWrapper = mount(ReportDialog, {
      props: { open: true, submitting: false },
      global: { stubs: commonStubs }
    })
    expect(reportWrapper.get('[data-testid="report-detail"]').attributes('aria-describedby')).toBeUndefined()

    const appealWrapper = mount(SanctionAppealDialog, {
      props: { open: true, submitting: false, sanctionSummary: '禁言 1 天' },
      global: { stubs: commonStubs }
    })
    expect(appealWrapper.get('[data-testid="sanction-appeal-reason"]').attributes('aria-describedby')).toBeUndefined()

    const decorationWrapper = mount(AdminDecorationDialog, {
      props: { open: true, editing: null },
      global: { stubs: commonStubs }
    })
    await decorationWrapper.get('[data-testid="admin-decoration-kind-user_title"]').trigger('click')
    await decorationWrapper.get('[data-testid="admin-decoration-name"]').setValue('测试头衔')
    await decorationWrapper.get('[data-testid="admin-decoration-price-points"]').setValue('100')
    await decorationWrapper.get('[data-testid="admin-decoration-save"]').trigger('click')

    const titleInput = decorationWrapper.get('[data-testid="admin-decoration-title-text"]')
    expect(titleInput.attributes('aria-invalid')).toBe('true')
    const titleErrorId = titleInput.attributes('aria-describedby')
    expect(titleErrorId).toBeTruthy()
    const titleAlert = decorationWrapper.get(`#${CSS.escape(titleErrorId!)}`)
    expect(titleAlert.attributes('role')).toBe('alert')
    expect(titleAlert.text().length).toBeGreaterThan(0)
  })

  it('refactors AdminCategoriesPanel slug field to FormField with aria-invalid, aria-describedby, and role="alert"', async () => {
    const wrapper = mount(AdminCategoriesPanel, {
      global: { stubs: commonStubs }
    })
    await flushPromises()

    await wrapper.get('[data-testid="admin-categories-create"]').trigger('click')
    const slugInput = wrapper.get('[data-testid="admin-categories-form-slug"]')
    const initialDescribedBy = slugInput.attributes('aria-describedby')
    expect(initialDescribedBy).toBeTruthy()
    expect(wrapper.get(`#${CSS.escape(initialDescribedBy!)}`).classes()).toContain('ui-dialog-field__hint')
    expect(slugInput.attributes('aria-invalid')).toBeUndefined()

    await slugInput.setValue('INVALID SLUG!')
    expect(slugInput.attributes('aria-invalid')).toBe('true')
    const errorDescribedBy = slugInput.attributes('aria-describedby')
    expect(errorDescribedBy).toBeTruthy()
    const slugAlert = wrapper.get(`#${CSS.escape(errorDescribedBy!)}`)
    expect(slugAlert.attributes('role')).toBe('alert')
    expect(slugAlert.attributes('aria-atomic')).toBe('true')
    expect(slugAlert.text().length).toBeGreaterThan(0)
  })

  it('announces profile inline validation errors, saveError via role="alert", and saveSuccess via polite role="status"', async () => {
    const wrapper = mount(ProfilePage, {
      global: {
        stubs: {
          ...commonStubs,
          UMdSelect: {
            props: ['modelValue', 'options'],
            emits: ['update:modelValue'],
            template: '<div data-testid="account-profile-gender" />'
          }
        }
      }
    })
    await flushPromises()

    // Pre-mounted polite status live region exists even before saving
    const saveStatus = wrapper.get('#acc-profile-save-status')
    expect(saveStatus.attributes('role')).toBe('status')
    expect(saveStatus.attributes('aria-live')).toBe('polite')
    expect(saveStatus.attributes('aria-atomic')).toBe('true')
    expect(saveStatus.classes()).toContain('sr-only')

    // Username error -> aria-invalid + aria-describedby -> role="alert"
    const usernameInput = wrapper.get('#acc-username')
    expect(usernameInput.attributes('aria-describedby')).toBe('acc-username-hint')
    await usernameInput.setValue('ab')
    expect(usernameInput.attributes('aria-invalid')).toBe('true')
    expect(usernameInput.attributes('aria-describedby')).toBe('acc-username-error')
    const usernameAlert = wrapper.get('#acc-username-error')
    expect(usernameAlert.attributes('role')).toBe('alert')
    expect(usernameAlert.text().length).toBeGreaterThan(0)
    await usernameInput.setValue('a11y_member')

    // Nickname error -> aria-invalid + aria-describedby -> role="alert"
    const nicknameInput = wrapper.get('#acc-nickname')
    await nicknameInput.setValue('')
    expect(nicknameInput.attributes('aria-invalid')).toBe('true')
    expect(nicknameInput.attributes('aria-describedby')).toBe('acc-nickname-error')
    expect(wrapper.get('#acc-nickname-error').attributes('role')).toBe('alert')
    expect(wrapper.get('#acc-nickname-error').text().length).toBeGreaterThan(0)
    await nicknameInput.setValue('新昵称')

    // Bio error -> aria-invalid + aria-describedby -> role="alert"
    const bioInput = wrapper.get('#acc-bio')
    expect(bioInput.attributes('aria-describedby')).toBe('acc-bio-hint')
    await bioInput.setValue('x'.repeat(201))
    expect(bioInput.attributes('aria-invalid')).toBe('true')
    expect(bioInput.attributes('aria-describedby')).toBe('acc-bio-error')
    expect(wrapper.get('#acc-bio-error').attributes('role')).toBe('alert')
    await bioInput.setValue('简短签名')

    // Save failure -> role="alert" saveError
    profileUpdateSpy.mockRejectedValueOnce(new Error('保存接口异常'))
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    const saveErrorAlert = wrapper.get('#acc-profile-save-error')
    expect(saveErrorAlert.attributes('role')).toBe('alert')
    expect(saveErrorAlert.text()).toContain('保存接口异常')

    // Save success -> polite role="status"
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(saveStatus.classes()).not.toContain('sr-only')
    expect(saveStatus.text().length).toBeGreaterThan(0)
  })

  it('announces CommentPanel submission errors in a persistent role="alert" live region', async () => {
    const onSubmitComment = vi.fn(async () => ({ ok: false as const, error: '评论发送失败' }))
    const wrapper = mount(CommentPanel, {
      props: {
        comments: [],
        allowCreation: true,
        onSubmitComment
      },
      global: { stubs: commonStubs }
    })

    // Live region is mounted before any error, while data-testid is only set when error is active
    expect(wrapper.find('[data-testid="comment-error"]').exists()).toBe(false)
    expect(wrapper.find('[role="alert"][aria-atomic="true"]').exists()).toBe(true)

    await wrapper.get('[data-testid="comment-input"]').setValue('测试评论')
    await wrapper.get('[data-testid="comment-submit"]').trigger('click')
    await flushPromises()

    const alert = wrapper.get('[data-testid="comment-error"]')
    expect(alert.attributes('role')).toBe('alert')
    expect(alert.attributes('aria-atomic')).toBe('true')
    expect(alert.text()).toBe('评论发送失败')
  })

  it('announces AccountHero upload errors via a persistent role="alert" FormErrorAlert', async () => {
    uploader.upload.mockRejectedValueOnce(new Error('图片尺寸超限'))
    const wrapper = mount(AccountHero, {
      props: { profile: buildProfile() },
      global: {
        stubs: {
          ...commonStubs,
          ProfileHero: { template: '<div><slot name="banner-actions" /><slot name="avatar-overlay" /><slot name="aside-actions" /></div>' },
          ImageCropperDialog: {
            props: ['open'],
            emits: ['cropped', 'update:open'],
            setup(_props: unknown, { emit }: { emit: (event: string, payload: Blob) => void }) {
              return () => h('button', {
                'type': 'button',
                'data-testid': 'emit-crop',
                'onClick': () => emit('cropped', new Blob(['x'], { type: 'image/jpeg' }))
              }, 'crop')
            }
          }
        }
      }
    })

    const alert = wrapper.get('[role="alert"][aria-atomic="true"]')
    expect(alert.classes()).toContain('sr-only')

    const avatarInput = wrapper.findAll('input[type="file"]')[0]!
    const file = new File(['x'], 'avatar.png', { type: 'image/png' })
    Object.defineProperty(avatarInput.element, 'files', { value: [file], configurable: true })
    await avatarInput.trigger('change')
    await vi.dynamicImportSettled()
    await flushPromises()

    await wrapper.get('[data-testid="emit-crop"]').trigger('click')
    await flushPromises()

    expect(alert.classes()).not.toContain('sr-only')
    expect(alert.text()).toContain('图片尺寸超限')
  })

  it('links VideoPlayerPanel danmaku keyword and regex inputs to role="alert" error alerts', async () => {
    const wrapper = mount(VideoPlayerPanel, {
      props: {
        player: {
          playUrl: 'https://cdn.example.com/v.mp4',
          coverUrl: '',
          danmakuCount: 0,
          duration: 120
        } as never,
        resourceId: 'v-1',
        episodeId: 'e-1'
      },
      global: { stubs: commonStubs }
    })

    await wrapper.get('[data-testid="danmaku-settings-toggle"]').trigger('click')
    await nextTick()

    // Empty keyword submission -> keyword error
    const keywordInput = wrapper.get('[data-testid="danmaku-keyword-input"]')
    expect(keywordInput.attributes('aria-invalid')).toBeUndefined()
    await wrapper.get('[data-testid="danmaku-keyword-add"]').trigger('click')
    expect(keywordInput.attributes('aria-invalid')).toBe('true')
    expect(keywordInput.attributes('aria-describedby')).toBe('danmaku-keyword-error')
    const keywordAlert = wrapper.get('[data-testid="danmaku-keyword-error"]')
    expect(keywordAlert.attributes('role')).toBe('alert')
    expect(keywordAlert.attributes('aria-atomic')).toBe('true')

    // Invalid regex submission -> regex error + repeated announcement key refresh
    const regexInput = wrapper.get('[data-testid="danmaku-regex-input"]')
    await regexInput.setValue('[unclosed')
    await wrapper.get('[data-testid="danmaku-regex-add"]').trigger('click')
    expect(regexInput.attributes('aria-invalid')).toBe('true')
    expect(regexInput.attributes('aria-describedby')).toBe('danmaku-regex-error')
    const regexAlert = wrapper.get('[data-testid="danmaku-regex-error"]')
    expect(regexAlert.attributes('role')).toBe('alert')
    const firstRegexSpan = regexAlert.get('span').element
    await wrapper.get('[data-testid="danmaku-regex-add"]').trigger('click')
    expect(regexAlert.get('span').element).not.toBe(firstRegexSpan)
  })

  it('announces ForumQuickPost submission, board-forbidden, and per-image errors via role="alert"', async () => {
    const boards: ForumBoard[] = [
      {
        id: 'staff',
        slug: 'staff',
        name: '站务公告',
        description: '',
        icon: '',
        categorySlug: '',
        categoryName: '',
        viewAccess: 'PUBLIC',
        postAccess: 'MODERATOR',
        topicCount: 0,
        replyCount: 0,
        followCount: 0,
        followed: false,
        lastActiveAt: null
      }
    ]
    const wrapper = mount(ForumQuickPost, {
      props: { boards, activeBoard: 'staff', boardsPending: false },
      global: {
        stubs: {
          ...commonStubs,
          ForumSubjectPicker: true,
          UMdMenu: { template: '<div><slot name="trigger" /></div>' }
        }
      }
    })

    // Board forbidden message renders inside role="alert" live region
    const alerts = wrapper.findAll('[role="alert"][aria-atomic="true"]')
    expect(alerts.some(node => node.text().length > 0)).toBe(true)

    // Per-image upload failure renders inside role="alert" live region
    uploader.upload.mockRejectedValueOnce(new Error('图片上传失败'))
    const fileInput = wrapper.get<HTMLInputElement>('[data-testid="quick-post-image-input"]')
    const file = new File(['bad'], 'broken.png', { type: 'image/png' })
    Object.defineProperty(fileInput.element, 'files', { value: [file], configurable: true })
    await fileInput.trigger('change')
    await flushPromises()

    const imageAlerts = wrapper.findAll('[role="alert"][aria-atomic="true"]')
    expect(imageAlerts.some(node => node.text().includes('图片上传失败'))).toBe(true)
  })
})
