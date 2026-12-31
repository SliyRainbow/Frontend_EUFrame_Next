import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import { navigateTo, resetNuxtAppMock, routeLeaveGuards, useState } from '#imports'
import ForumQuickPost from '../../../app/components/forum/ForumQuickPost.vue'
import { useForumQuickPostHandoff } from '../../../app/composables/forum/useForumQuickPostHandoff'
import { defaultPublicSettings } from '../../../app/composables/system/useSiteSettings'
import type { ForumBoard } from '../../../app/features/forum/api/forum'

const authDialog = vi.hoisted(() => ({ openAuthDialog: vi.fn() }))
const uploader = vi.hoisted(() => ({ upload: vi.fn() }))
const session = {
  sessionKey: ref('user:1'),
  isAuthenticated: ref(true),
  isBackoffice: ref(false),
  currentUser: ref<{ id: string, role: string, avatarUrl?: string } | null>({ id: '1', role: 'USER' })
}

vi.mock('../../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => session }))
vi.mock('../../../app/composables/auth/useAuthDialog', () => ({ useAuthDialog: () => authDialog }))
vi.mock('../../../app/composables/forum/useForumModeration', () => ({
  useForumModeration: () => ({ canModerate: () => false })
}))
vi.mock('../../../app/composables/ui/useFileUpload', () => ({
  useFileUpload: () => ({ accept: ref('.png'), upload: uploader.upload })
}))
vi.mock('../../../app/composables/system/useUploadPolicy', () => ({
  useUploadPolicy: () => ({ hint: () => '' })
}))

function makeBoard(slug: string, name: string, postAccess: ForumBoard['postAccess'] = 'SIGNIN'): ForumBoard {
  return {
    id: slug,
    slug,
    name,
    description: '',
    icon: '',
    categorySlug: '',
    categoryName: '',
    viewAccess: 'PUBLIC',
    postAccess,
    topicCount: 0,
    replyCount: 0,
    followCount: 0,
    followed: false,
    lastActiveAt: null
  }
}

const boards = [
  makeBoard('water', '聊天灌水', 'SIGNIN'),
  makeBoard('staff', '站务公告', 'MODERATOR')
]

const globalConfig = {
  stubs: {
    'UIcon': true,
    'NuxtLink': { props: ['to'], template: '<a :href="to"><slot /></a>' },
    'ContentPublisherAvatar': true,
    'ForumSubjectPicker': {
      props: ['modelValue', 'disabled'],
      emits: ['update:modelValue'],
      template: '<input data-testid="subject-input" :value="modelValue" :disabled="disabled" @input="$emit(\'update:modelValue\', $event.target.value)" />'
    },
    'UMdMenu': {
      props: ['items', 'testId', 'disabled'],
      emits: ['select'],
      template: '<div :data-testid="testId"><button v-for="item in items" :key="item.key" type="button" :data-testid="`${testId}-item-${item.key}`" :disabled="disabled || item.disabled" @click="$emit(\'select\', item)">{{ item.label }}</button></div>'
    },
    'md-ripple': true,
    'md-filled-button': {
      props: ['disabled'],
      template: '<button type="button" :disabled="disabled" @click="$emit(\'click\', $event)"><slot /></button>'
    }
  }
}

describe('ForumQuickPost full-editor and poll handoff', () => {
  beforeEach(() => {
    resetNuxtAppMock()
    session.sessionKey.value = 'user:1'
    session.isAuthenticated.value = true
    session.isBackoffice.value = false
    session.currentUser.value = { id: '1', role: 'USER' }
    authDialog.openAuthDialog.mockReset()
    uploader.upload.mockReset().mockResolvedValue('/api/v1/media/42/content')
  })

  it('preserves draft state, bypasses UnsavedChangesGuard, and navigates to /creator/new?type=FORUM on Full editor click', async () => {
    const wrapper = mount(ForumQuickPost, {
      props: { boards, activeBoard: 'water', boardsPending: false },
      global: globalConfig
    })

    await wrapper.get('[data-testid="quick-post-title"]').setValue('我的快速草稿')
    await wrapper.get('[data-testid="quick-post-body"]').setValue('第一行\n第二行')
    await wrapper.get('[data-testid="subject-input"]').setValue('创作交流')
    await wrapper.get('[data-testid="quick-post-type-item-QUESTION"]').trigger('click')

    // Upload an image and verify cover is set
    const fileInput = wrapper.get<HTMLInputElement>('[data-testid="quick-post-image-input"]')
    const file = new File(['img'], 'preview.png', { type: 'image/png' })
    Object.defineProperty(fileInput.element, 'files', { value: [file], configurable: true })
    await fileInput.trigger('change')
    await flushPromises()

    await wrapper.get('[data-testid="quick-post-full-editor"]').trigger('click')
    await flushPromises()

    // UnsavedChangesGuard must allow navigation without prompting
    expect(routeLeaveGuards.length).toBeGreaterThan(0)
    expect(routeLeaveGuards.every(guard => guard() === true)).toBe(true)

    expect(navigateTo).toHaveBeenCalledWith({
      path: '/creator/new',
      query: { type: 'FORUM', board: 'water' }
    })

    const draft = useForumQuickPostHandoff().consume('user:1')
    expect(draft).toEqual({
      board: 'water',
      type: 'QUESTION',
      title: '我的快速草稿',
      topicName: '创作交流',
      text: '第一行\n第二行',
      images: ['/api/v1/media/42/content'],
      cover: '/api/v1/media/42/content'
    })
  })

  it('forwards poll=1 and board when clicking the Poll action', async () => {
    const wrapper = mount(ForumQuickPost, {
      props: { boards, activeBoard: 'water', boardsPending: false },
      global: globalConfig
    })

    await wrapper.get('[data-testid="quick-post-title"]').setValue('发起一个投票')
    await wrapper.get('[data-testid="quick-post-poll"]').trigger('click')
    await flushPromises()

    expect(navigateTo).toHaveBeenCalledWith({
      path: '/creator/new',
      query: { type: 'FORUM', board: 'water', poll: '1' }
    })
    expect(useForumQuickPostHandoff().consume('user:1')?.title).toBe('发起一个投票')
  })

  it('opens the login dialog for guests instead of navigating', async () => {
    session.isAuthenticated.value = false
    session.sessionKey.value = 'guest'
    session.currentUser.value = null

    const wrapper = mount(ForumQuickPost, {
      props: { boards, activeBoard: 'water', boardsPending: false },
      global: globalConfig
    })

    await wrapper.get('[data-testid="forum-compose-button"]').trigger('click')
    expect(authDialog.openAuthDialog).toHaveBeenCalledWith('login')
    expect(navigateTo).not.toHaveBeenCalled()
  })

  it('disables Poll and Full editor actions when community posting is restricted or board is forbidden', async () => {
    const restrictedWrapper = mount(ForumQuickPost, {
      props: { boards, activeBoard: 'staff', boardsPending: false },
      global: globalConfig
    })

    expect(restrictedWrapper.get('[data-testid="quick-post-poll"]').attributes('disabled')).toBeDefined()
    expect(restrictedWrapper.get('[data-testid="quick-post-full-editor"]').attributes('disabled')).toBeDefined()
    await restrictedWrapper.get('[data-testid="quick-post-poll"]').trigger('click')
    expect(navigateTo).not.toHaveBeenCalled()

    const settings = defaultPublicSettings()
    settings.community.allowNewThreads = false
    useState('site-settings', defaultPublicSettings).value = settings

    const closedWrapper = mount(ForumQuickPost, {
      props: { boards, activeBoard: 'water', boardsPending: false },
      global: globalConfig
    })

    expect(closedWrapper.get('[data-testid="quick-post-poll"]').attributes('disabled')).toBeDefined()
    expect(closedWrapper.get('[data-testid="quick-post-full-editor"]').attributes('disabled')).toBeDefined()
    await closedWrapper.get('[data-testid="quick-post-full-editor"]').trigger('click')
    expect(navigateTo).not.toHaveBeenCalled()
  })
})
