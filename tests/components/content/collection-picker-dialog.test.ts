import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resetNuxtImportMocks } from '#imports'
import CollectionPickerDialog from '../../../app/components/content/common/CollectionPickerDialog.vue'
import type { CollectionFolder } from '../../../app/features/content/api/collectionFolders'

const api = vi.hoisted(() => ({
  fetchMyCollectionFolders: vi.fn(),
  fetchArticleCollectionMembership: vi.fn(),
  addArticleToCollection: vi.fn(),
  removeArticleFromCollection: vi.fn(),
  createCollectionFolder: vi.fn()
}))

const feedback = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn()
}))

vi.mock('../../../app/features/content/api/collectionFolders', () => ({
  fetchMyCollectionFolders: api.fetchMyCollectionFolders,
  fetchArticleCollectionMembership: api.fetchArticleCollectionMembership,
  addArticleToCollection: api.addArticleToCollection,
  removeArticleFromCollection: api.removeArticleFromCollection,
  createCollectionFolder: api.createCollectionFolder
}))

vi.mock('../../../app/composables/ui/useFeedback', () => ({
  useFeedback: () => feedback
}))

function sampleFolders(): CollectionFolder[] {
  return [
    {
      id: '10',
      name: '默认收藏夹',
      description: null,
      visibility: 'PUBLIC',
      isDefault: true,
      itemCount: 3,
      createdAt: '2026-09-01T00:00:00Z',
      updatedAt: '2026-09-01T00:00:00Z'
    },
    {
      id: '20',
      name: '设定参考',
      description: '私密灵感库',
      visibility: 'PRIVATE',
      isDefault: false,
      itemCount: 1,
      createdAt: '2026-09-02T00:00:00Z',
      updatedAt: '2026-09-02T00:00:00Z'
    }
  ]
}

const global = {
  stubs: {
    Teleport: { template: '<div><slot /></div>' },
    UIcon: { props: ['name'], template: '<span :name="name" />' }
  }
}

describe('CollectionPickerDialog', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    vi.clearAllMocks()
    api.fetchMyCollectionFolders.mockResolvedValue(sampleFolders())
    api.fetchArticleCollectionMembership.mockResolvedValue({ collected: true, collectionIds: ['10'] })
    api.addArticleToCollection.mockResolvedValue(true)
    api.removeArticleFromCollection.mockResolvedValue(true)
  })

  it('loads folders and membership, and toggles membership across multiple folders', async () => {
    const wrapper = mount(CollectionPickerDialog, {
      props: { open: true, articleId: '55', title: '测试作品' },
      global
    })
    await flushPromises()

    const defaultCheckbox = wrapper.get<HTMLInputElement>('[data-testid="collection-picker-checkbox-10"]')
    const privateCheckbox = wrapper.get<HTMLInputElement>('[data-testid="collection-picker-checkbox-20"]')
    expect(defaultCheckbox.element.checked).toBe(true)
    expect(privateCheckbox.element.checked).toBe(false)

    // Add to second folder
    await privateCheckbox.trigger('change')
    await flushPromises()
    expect(api.addArticleToCollection).toHaveBeenCalledWith('20', '55', { apiBase: undefined })
    expect(privateCheckbox.element.checked).toBe(true)
    expect(wrapper.emitted('membershipChange')?.at(-1)?.[0]).toEqual({
      collected: true,
      collectionIds: ['10', '20']
    })

    // Remove from default folder -> still collected in folder 20
    await defaultCheckbox.trigger('change')
    await flushPromises()
    expect(api.removeArticleFromCollection).toHaveBeenCalledWith('10', '55', { apiBase: undefined })
    expect(wrapper.emitted('membershipChange')?.at(-1)?.[0]).toEqual({
      collected: true,
      collectionIds: ['20']
    })

    // Remove from last folder -> collected becomes false
    await privateCheckbox.trigger('change')
    await flushPromises()
    expect(wrapper.emitted('membershipChange')?.at(-1)?.[0]).toEqual({
      collected: false,
      collectionIds: []
    })

    wrapper.unmount()
  })

  it('rolls back checkbox and item count if toggling fails', async () => {
    api.addArticleToCollection.mockRejectedValueOnce(new Error('network error'))
    const wrapper = mount(CollectionPickerDialog, {
      props: { open: true, articleId: '55' },
      global
    })
    await flushPromises()

    const privateCheckbox = wrapper.get<HTMLInputElement>('[data-testid="collection-picker-checkbox-20"]')
    await privateCheckbox.trigger('change')
    await flushPromises()

    expect(privateCheckbox.element.checked).toBe(false)
    expect(feedback.error).toHaveBeenCalled()
    wrapper.unmount()
  })

  it('creates a new custom folder inline and saves the current work into it', async () => {
    api.createCollectionFolder.mockResolvedValueOnce({
      id: '30',
      name: '音乐精选',
      description: '喜欢的同人曲',
      visibility: 'PRIVATE',
      isDefault: false,
      itemCount: 0,
      createdAt: '2026-09-05T00:00:00Z',
      updatedAt: '2026-09-05T00:00:00Z'
    })

    const wrapper = mount(CollectionPickerDialog, {
      props: { open: true, articleId: '55' },
      global
    })
    await flushPromises()

    await wrapper.get('[data-testid="collection-picker-create-toggle"]').trigger('click')
    await wrapper.get('[data-testid="collection-picker-create-name"]').setValue('音乐精选')
    await wrapper.get('[data-testid="collection-picker-create-description"]').setValue('喜欢的同人曲')
    await wrapper.get('[data-testid="collection-picker-create-visibility-PRIVATE"]').trigger('click')
    await wrapper.get('[data-testid="collection-picker-create-form"]').trigger('submit')
    await flushPromises()

    expect(api.createCollectionFolder).toHaveBeenCalledWith(
      { name: '音乐精选', description: '喜欢的同人曲', visibility: 'PRIVATE' },
      { apiBase: undefined }
    )
    expect(api.addArticleToCollection).toHaveBeenCalledWith('30', '55', { apiBase: undefined })
    expect(wrapper.get<HTMLInputElement>('[data-testid="collection-picker-checkbox-30"]').element.checked).toBe(true)
    expect(wrapper.emitted('membershipChange')?.at(-1)?.[0]).toEqual({
      collected: true,
      collectionIds: ['10', '30']
    })

    wrapper.unmount()
  })

  it('validates empty folder name before submitting inline creation', async () => {
    const wrapper = mount(CollectionPickerDialog, {
      props: { open: true, articleId: '55' },
      global
    })
    await flushPromises()

    await wrapper.get('[data-testid="collection-picker-create-toggle"]').trigger('click')
    await wrapper.get('[data-testid="collection-picker-create-name"]').setValue('   ')
    await wrapper.get('[data-testid="collection-picker-create-form"]').trigger('submit')
    await flushPromises()

    expect(api.createCollectionFolder).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="collection-picker-create-error"]').exists()).toBe(true)
    wrapper.unmount()
  })
})
