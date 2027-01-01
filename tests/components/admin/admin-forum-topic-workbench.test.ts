import { defineComponent, h, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import AdminForumTopicWorkbench from '../../../app/components/admin/forum/AdminForumTopicWorkbench.vue'
import ReviewToolbar from '../../../app/components/admin/review/ReviewToolbar.vue'
import type { AdminForumTopicItem, AdminForumTopicRevisionPayload } from '../../../app/features/forum/api/admin'
import type { ForumTopicDetail } from '../../../app/features/forum/api/forum'

const editorControl = vi.hoisted(() => ({
  loadCount: 0,
  focusNote: vi.fn(),
  triggerSave: vi.fn(),
  delayLoad: false,
  resolveLoad: null as (() => void) | null
}))

vi.mock('../../../app/components/admin/forum/AdminForumTopicModeratorEditor.vue', async () => {
  editorControl.loadCount += 1
  if (editorControl.delayLoad) {
    await new Promise<void>((resolve) => {
      editorControl.resolveLoad = resolve
    })
  }
  return {
    __esModule: true,
    default: defineComponent({
      name: 'AdminForumTopicModeratorEditorStub',
      props: {
        detail: { type: Object, required: true },
        busy: { type: Boolean, default: false }
      },
      emits: ['save'],
      setup(_props, { emit, expose }) {
        const status = ref({
          canSave: true,
          changedCount: 1,
          missingNote: false,
          blockReason: ''
        })
        expose({
          status,
          focusNote: editorControl.focusNote,
          triggerSave: () => {
            editorControl.triggerSave()
            emit('save', {
              title: '修订标题',
              content: '<p>修订内容</p>',
              coverImage: '',
              viewAccess: 'PUBLIC',
              note: '合规调整'
            } satisfies AdminForumTopicRevisionPayload)
          }
        })
        return () => h('div', { 'data-testid': 'forum-moderator-editor-stub' })
      }
    })
  }
})

function topicItem(overrides: Partial<AdminForumTopicItem> = {}): AdminForumTopicItem {
  return {
    id: '201',
    title: '待编辑帖子',
    coverImage: '',
    boardSlug: 'plaza',
    boardName: '社区广场',
    authorId: '9',
    authorName: '作者乙',
    type: 'DISCUSSION',
    status: 'PUBLISHED',
    pinnedScope: 'NONE',
    featured: false,
    locked: false,
    viewCount: 20,
    replyCount: 4,
    createdAt: '2026-09-27T00:00:00Z',
    lastReplyAt: '2026-09-27T02:00:00Z',
    ...overrides
  }
}

function topicDetail(overrides: Partial<ForumTopicDetail> = {}): ForumTopicDetail {
  return {
    id: '201',
    boardSlug: 'plaza',
    boardName: '社区广场',
    type: 'DISCUSSION',
    solved: false,
    acceptedReplyId: null,
    status: 'PUBLISHED',
    title: '待编辑帖子',
    contentHtml: '<p>原始内容</p>',
    coverImage: '',
    viewAccess: 'PUBLIC',
    topicViewAccess: 'PUBLIC',
    accessible: true,
    author: { id: '9', displayName: '作者乙', avatarUrl: '' },
    labels: [],
    poll: null,
    pinnedScope: 'NONE',
    featured: false,
    locked: false,
    viewCount: 20,
    replyCount: 4,
    favoriteCount: 0,
    favorited: false,
    scoreTotal: 0,
    myScore: 0,
    createdAt: '2026-09-27T00:00:00Z',
    authorBanned: false,
    contentMasked: false,
    ...overrides
  }
}

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
    NuxtLink: { template: '<a><slot /></a>' },
    AdminForumTopicInspector: { template: '<aside data-testid="forum-inspector-stub" />' },
    ForumRichText: { props: ['html'], template: '<div data-testid="forum-rich-text-stub">{{ html }}</div>' }
  }
}

describe('AdminForumTopicWorkbench', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
    editorControl.focusNote.mockReset()
    editorControl.triggerSave.mockReset()
    editorControl.delayLoad = false
    editorControl.resolveLoad = null
  })

  it('guards optional moderatorEditorRef access while the async editor chunk is loading and loads edit mode cleanly', async () => {
    editorControl.delayLoad = true
    const wrapper = mount(AdminForumTopicWorkbench, {
      props: {
        topic: topicItem(),
        detail: topicDetail()
      },
      global
    })

    // 预览态不挂载也不提前加载修订编辑器
    expect(wrapper.find('[data-testid="forum-moderator-editor-stub"]').exists()).toBe(false)
    expect(editorControl.loadCount).toBe(0)

    await wrapper.get('[data-testid="forum-workbench-start-editing"]').trigger('click')
    await flushPromises()

    // 异步编辑器尚未解析完成时，工具栏触发 focusNote / save 不应抛错
    expect(editorControl.loadCount).toBe(1)
    expect(editorControl.resolveLoad).not.toBeNull()
    expect(wrapper.find('[data-testid="forum-moderator-editor-stub"]').exists()).toBe(false)
    const toolbar = wrapper.findComponent(ReviewToolbar)
    expect(() => toolbar.vm.$emit('focusNote')).not.toThrow()
    expect(() => toolbar.vm.$emit('save')).not.toThrow()
    expect(editorControl.focusNote).not.toHaveBeenCalled()
    expect(editorControl.triggerSave).not.toHaveBeenCalled()

    // 完成异步 chunk 解析后，编辑器正常挂载并响应工具栏操作
    editorControl.resolveLoad!()
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(wrapper.find('[data-testid="forum-moderator-editor-stub"]').exists()).toBe(true)

    toolbar.vm.$emit('focusNote')
    expect(editorControl.focusNote).toHaveBeenCalledTimes(1)

    toolbar.vm.$emit('save')
    expect(editorControl.triggerSave).toHaveBeenCalledTimes(1)

    const emitted = wrapper.emitted('revise')
    expect(emitted).toHaveLength(1)
    const [payload, done] = emitted![0]! as [AdminForumTopicRevisionPayload, () => void]
    expect(payload.title).toBe('修订标题')
    done()
    await flushPromises()

    // 保存回调执行后退出编辑态回到预览
    expect(wrapper.find('[data-testid="forum-moderator-editor-stub"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="forum-workbench-body"]').exists()).toBe(true)
    wrapper.unmount()
  })
})
