import { defineComponent, h } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import AdminForumTopicModeratorEditor from '../../../app/components/admin/forum/AdminForumTopicModeratorEditor.vue'
import type { ForumTopicDetail } from '../../../app/features/forum/api/forum'
import type { MediaAssetSummary } from '../../../app/features/media/model/asset'

const dialogControl = vi.hoisted(() => ({
  loadCount: 0
}))

const editorControl = vi.hoisted(() => ({
  pickImages: null as ((insert: (assets: MediaAssetSummary[]) => void) => void) | null
}))

vi.mock('../../../app/components/content/editor/ContentRichTextEditor.vue', () => ({
  __esModule: true,
  default: defineComponent({
    name: 'ContentRichTextEditorStub',
    props: {
      modelValue: { type: String, default: '' },
      pickImages: { type: Function, default: undefined }
    },
    emits: ['update:modelValue'],
    setup(props) {
      editorControl.pickImages = (props.pickImages as ((insert: (assets: MediaAssetSummary[]) => void) => void) | undefined) ?? null
      return () => h('div', { 'data-testid': 'rich-text-editor-stub' })
    }
  })
}))

vi.mock('../../../app/components/content/editor/MediaAssetLibraryDialog.vue', () => {
  dialogControl.loadCount += 1
  return {
    __esModule: true,
    default: defineComponent({
      name: 'MediaAssetLibraryDialog',
      props: {
        open: { type: Boolean, default: false },
        multiple: { type: Boolean, default: false },
        purpose: { type: String, default: 'select' },
        usedIds: { type: Array, default: () => [] }
      },
      emits: ['update:open', 'select', 'select-many', 'cancel'],
      setup(props) {
        return () => h('div', {
          'data-testid': 'media-asset-library-dialog-stub',
          'data-open': String(props.open),
          'data-multiple': String(props.multiple),
          'data-purpose': props.purpose
        })
      }
    })
  }
})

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

function sampleAsset(id: string): MediaAssetSummary {
  return {
    id,
    kind: 'IMAGE',
    originalFilename: `${id}.png`,
    mimeType: 'image/png',
    byteSize: 1024,
    width: 800,
    height: 600,
    durationMs: null,
    status: 'READY',
    createdAt: '2026-09-27T00:00:00Z',
    previewable: true
  }
}

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
    StatusBadge: { props: ['label'], template: '<span>{{ label }}</span>' },
    ForumSubjectPicker: { template: '<div><slot name="trigger" :open="() => {}" /></div>' },
    AdminForumTopicPoll: { template: '<div />' },
    ModeratorRevisionNote: {
      props: ['note'],
      emits: ['update:note'],
      template: '<div data-testid="moderator-revision-note-stub" />'
    },
    ModeratorCoverField: {
      props: ['hasCover', 'previewUrl', 'filename'],
      emits: ['pick', 'upload', 'clear'],
      template: '<button type="button" data-testid="cover-pick-btn" @click="$emit(\'pick\')">pick</button>'
    }
  }
}

describe('AdminForumTopicModeratorEditor', () => {
  beforeEach(() => {
    editorControl.pickImages = null
  })

  it('defers loading and mounting MediaAssetLibraryDialog until opened and cleans up insertion state on close', async () => {
    const wrapper = mount(AdminForumTopicModeratorEditor, {
      props: {
        detail: topicDetail()
      },
      global
    })
    await vi.dynamicImportSettled()
    await flushPromises()

    // 初始渲染不加载也不挂载 MediaAssetLibraryDialog
    expect(dialogControl.loadCount).toBe(0)
    expect(wrapper.find('[data-testid="media-asset-library-dialog-stub"]').exists()).toBe(false)

    // 1. 打开封面选择弹窗：按需加载并挂载，multiple=false / purpose=select
    await wrapper.get('[data-testid="cover-pick-btn"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(dialogControl.loadCount).toBe(1)
    let dialog = wrapper.findComponent({ name: 'MediaAssetLibraryDialog' })
    expect(dialog.exists()).toBe(true)
    expect(dialog.props('open')).toBe(true)
    expect(dialog.props('multiple')).toBe(false)
    expect(dialog.props('purpose')).toBe('select')

    // 关闭弹窗后立即卸载
    dialog.vm.$emit('update:open', false)
    dialog.vm.$emit('cancel')
    await flushPromises()
    expect(wrapper.find('[data-testid="media-asset-library-dialog-stub"]').exists()).toBe(false)

    // 2. 通过富文本编辑器打开插图弹窗：multiple=true / purpose=insert，取消时仍调用回调恢复焦点并重置状态
    expect(editorControl.pickImages).toBeTypeOf('function')
    const insertCallback = vi.fn()
    editorControl.pickImages!(insertCallback)
    await flushPromises()

    dialog = wrapper.findComponent({ name: 'MediaAssetLibraryDialog' })
    expect(dialog.exists()).toBe(true)
    expect(dialog.props('multiple')).toBe(true)
    expect(dialog.props('purpose')).toBe('insert')

    dialog.vm.$emit('update:open', false)
    dialog.vm.$emit('cancel')
    await flushPromises()

    expect(insertCallback).toHaveBeenCalledTimes(1)
    expect(insertCallback).toHaveBeenCalledWith([])
    expect(wrapper.find('[data-testid="media-asset-library-dialog-stub"]').exists()).toBe(false)

    // 3. 仅触发 update:open(false) 时也清理 insertImages，避免后续打开封面选择器误入多选模式
    const secondInsert = vi.fn()
    editorControl.pickImages!(secondInsert)
    await flushPromises()

    dialog = wrapper.findComponent({ name: 'MediaAssetLibraryDialog' })
    expect(dialog.props('multiple')).toBe(true)
    dialog.vm.$emit('update:open', false)
    await flushPromises()
    expect(wrapper.find('[data-testid="media-asset-library-dialog-stub"]').exists()).toBe(false)

    await wrapper.get('[data-testid="cover-pick-btn"]').trigger('click')
    await flushPromises()
    dialog = wrapper.findComponent({ name: 'MediaAssetLibraryDialog' })
    expect(dialog.exists()).toBe(true)
    expect(dialog.props('multiple')).toBe(false)
    expect(dialog.props('purpose')).toBe('select')

    // 选定封面并关闭
    dialog.vm.$emit('select', sampleAsset('img-1'))
    dialog.vm.$emit('update:open', false)
    await flushPromises()
    expect(wrapper.find('[data-testid="media-asset-library-dialog-stub"]').exists()).toBe(false)

    wrapper.unmount()
  })
})
