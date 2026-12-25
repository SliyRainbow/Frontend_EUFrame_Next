/**
 * 后台「社区论坛 · 话题与标签」（`/admin/forum/tags`）页面测试：
 * 覆盖 `#话题` / `帖子标签` / `空置词条` 三视图切换、新建置顶话题（自动剥离前导 `#`）、
 * 置顶推荐切换、错词重命名、同名合并及零引用空置项批量清理。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resetNuxtImportMocks } from '#imports'
import ForumTagsPage from '../../app/pages/admin/forum/tags.vue'
import AdminListToolbar from '../../app/components/admin/AdminListToolbar.vue'
import AdminForumTagMergeDialog from '../../app/components/admin/forum/AdminForumTagMergeDialog.vue'
import SearchField from '../../app/components/ui/SearchField.vue'
import type { AdminForumTagItem, AdminForumTagPage } from '../../app/features/forum/api/admin'

const forumTagApi = vi.hoisted(() => ({
  fetchAdminForumTags: vi.fn(),
  createAdminForumTag: vi.fn(),
  renameAdminForumTag: vi.fn(),
  pinAdminForumTag: vi.fn(),
  mergeAdminForumTag: vi.fn(),
  deleteAdminForumTag: vi.fn(),
  purgeUnusedAdminForumTags: vi.fn()
}))
vi.mock('../../app/features/forum/api/admin', () => forumTagApi)

const feedback = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  warning: vi.fn(),
  info: vi.fn()
}))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    Teleport: true
  }
}

function item(id: string, name: string, overrides: Partial<AdminForumTagItem> = {}): AdminForumTagItem {
  return {
    id,
    kind: 'TOPIC',
    name,
    pinned: false,
    usageCount: 6,
    publishedCount: 6,
    createdAt: '2026-12-15T10:00:00Z',
    ...overrides
  }
}

function page(items: AdminForumTagItem[]): AdminForumTagPage {
  return { items, page: 1, totalPages: 1, totalElements: items.length }
}

const WINTER = item('101', '冬季创作接力', { pinned: true, usageCount: 0, publishedCount: 0 })
const NEWCOMER_CANONICAL = item('102', '新人报到', { usageCount: 18, publishedCount: 16 })
const NEWCOMER_TYPO = item('103', '新人报道', { usageCount: 3, publishedCount: 3 })
const ORPHAN_TAG = item('201', '废置旧标签', { kind: 'TAG', usageCount: 0, publishedCount: 0 })

describe('admin forum subjects & tags page', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    vi.clearAllMocks()
    forumTagApi.fetchAdminForumTags.mockResolvedValue(page([WINTER, NEWCOMER_CANONICAL, NEWCOMER_TYPO]))
  })

  it('lists subjects with pinned badge and creates a new pinned official subject stripping leading #', async () => {
    const created = item('109', '马国冬日祭', { pinned: true, usageCount: 0, publishedCount: 0 })
    forumTagApi.createAdminForumTag.mockResolvedValue(created)

    const wrapper = mount(ForumTagsPage, { global })
    await flushPromises()

    expect(forumTagApi.fetchAdminForumTags).toHaveBeenCalledWith(
      expect.objectContaining({ filter: 'TOPIC', page: 1 }),
      expect.any(Object)
    )
    expect(wrapper.text()).toContain('冬季创作接力')
    expect(wrapper.text()).toContain('置顶推荐')
    expect(wrapper.text()).toContain('16 篇公开 · 共 18')

    await wrapper.get('[data-testid="admin-forum-tag-create-trigger"]').trigger('click')
    const input = wrapper.get('[data-testid="admin-forum-tag-name-input"]')
    await input.setValue('  #马国冬日祭  ')
    await wrapper.get('[data-testid="admin-forum-tag-form-confirm"]').trigger('click')
    await flushPromises()

    expect(forumTagApi.createAdminForumTag).toHaveBeenCalledWith(
      { kind: 'TOPIC', name: '马国冬日祭', pinned: true },
      expect.any(Object)
    )
    expect(feedback.success).toHaveBeenCalled()
  })

  it('toggles pin, renames typo, and merges duplicate subjects into canonical subject', async () => {
    forumTagApi.pinAdminForumTag.mockResolvedValue({ ...WINTER, pinned: false })
    forumTagApi.renameAdminForumTag.mockResolvedValue({ ...NEWCOMER_TYPO, name: '萌新报到' })
    forumTagApi.mergeAdminForumTag.mockResolvedValue({
      sourceId: '103',
      sourceName: '新人报道',
      target: { ...NEWCOMER_CANONICAL, usageCount: 21, publishedCount: 19 },
      affectedTopics: 3
    })

    const wrapper = mount(ForumTagsPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="admin-forum-tag-pin-101"]').trigger('click')
    await flushPromises()
    expect(forumTagApi.pinAdminForumTag).toHaveBeenCalledWith('101', false, expect.any(Object))

    await wrapper.get('[data-testid="admin-forum-tag-rename-103"]').trigger('click')
    await wrapper.get('[data-testid="admin-forum-tag-name-input"]').setValue('萌新报到')
    await wrapper.get('[data-testid="admin-forum-tag-form-confirm"]').trigger('click')
    await flushPromises()
    expect(forumTagApi.renameAdminForumTag).toHaveBeenCalledWith('103', '萌新报到', expect.any(Object))

    forumTagApi.fetchAdminForumTags.mockImplementation(async (req: { keyword?: string }) =>
      req.keyword ? page([NEWCOMER_CANONICAL, NEWCOMER_TYPO]) : page([WINTER, NEWCOMER_CANONICAL])
    )
    await wrapper.get('[data-testid="admin-forum-tag-merge-103"]').trigger('click')
    wrapper.getComponent(AdminForumTagMergeDialog).getComponent(SearchField).vm.$emit('search', '新人')
    await flushPromises()

    await wrapper.get('[data-testid="admin-forum-tag-merge-candidate-102"]').trigger('click')
    expect(wrapper.get('[data-testid="admin-forum-tag-merge-consequence"]').text()).toContain('新人报到')
    await wrapper.get('[data-testid="admin-forum-tag-merge-confirm"]').trigger('click')
    await flushPromises()

    expect(forumTagApi.mergeAdminForumTag).toHaveBeenCalledWith('103', '102', expect.any(Object))
  })

  it('switches to unused tab and purges zero-usage entries with confirmation', async () => {
    forumTagApi.purgeUnusedAdminForumTags.mockResolvedValue({ deletedCount: 1 })
    const wrapper = mount(ForumTagsPage, { global })
    await flushPromises()

    forumTagApi.fetchAdminForumTags.mockResolvedValueOnce(page([ORPHAN_TAG]))
    wrapper.findComponent(AdminListToolbar).vm.$emit('update:activeKey', 'UNUSED')
    await flushPromises()

    expect(forumTagApi.fetchAdminForumTags).toHaveBeenLastCalledWith(
      expect.objectContaining({ filter: 'UNUSED', page: 1 }),
      expect.any(Object)
    )
    expect(wrapper.text()).toContain('废置旧标签')

    forumTagApi.fetchAdminForumTags.mockResolvedValueOnce(page([]))
    await wrapper.get('[data-testid="admin-forum-tag-purge-trigger"]').trigger('click')
    await wrapper.get('[data-testid="admin-forum-tag-purge-confirm"]').trigger('click')
    await flushPromises()

    expect(forumTagApi.purgeUnusedAdminForumTags).toHaveBeenCalledTimes(1)
  })
})
