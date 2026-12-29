import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import CollectionFolderBar from '../../../app/components/user/CollectionFolderBar.vue'
import type { CollectionFolder } from '../../../app/features/content/api/collectionFolders'

const folders: CollectionFolder[] = [
  {
    id: '10',
    name: '默认收藏夹',
    description: null,
    visibility: 'PUBLIC',
    isDefault: true,
    itemCount: 4,
    createdAt: '2026-09-01T00:00:00Z',
    updatedAt: '2026-09-01T00:00:00Z'
  },
  {
    id: '20',
    name: '画师参考',
    description: '私密画集参考',
    visibility: 'PRIVATE',
    isDefault: false,
    itemCount: 2,
    createdAt: '2026-09-02T00:00:00Z',
    updatedAt: '2026-09-02T00:00:00Z'
  }
]

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' }
  }
}

describe('CollectionFolderBar', () => {
  it('shows management controls for owner and protects the default folder from deletion', async () => {
    const wrapper = mount(CollectionFolderBar, {
      props: { folders, selectedFolderId: '10', isSelf: true },
      global
    })

    expect(wrapper.find('[data-testid="collection-folder-create-btn"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="collection-folder-default-badge"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="collection-folder-toggle-visibility"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="collection-folder-edit-btn"]').exists()).toBe(true)
    // Default folder must not expose delete button
    expect(wrapper.find('[data-testid="collection-folder-delete-btn"]').exists()).toBe(false)

    // Switch to custom folder -> delete button is shown
    await wrapper.setProps({ selectedFolderId: '20' })
    expect(wrapper.find('[data-testid="collection-folder-delete-btn"]').exists()).toBe(true)

    await wrapper.get('[data-testid="collection-folder-toggle-visibility"]').trigger('click')
    expect(wrapper.emitted('toggleVisibility')?.[0]?.[0]).toMatchObject({ id: '20' })

    await wrapper.get('[data-testid="collection-folder-edit-btn"]').trigger('click')
    expect(wrapper.emitted('edit')?.[0]?.[0]).toMatchObject({ id: '20' })

    await wrapper.get('[data-testid="collection-folder-delete-btn"]').trigger('click')
    expect(wrapper.emitted('delete')?.[0]?.[0]).toMatchObject({ id: '20' })

    await wrapper.get('[data-testid="collection-folder-all"]').trigger('click')
    expect(wrapper.emitted('select')?.[0]).toEqual([null])
  })

  it('hides management actions for visitors and hides the entire bar when visitor has no public folders', () => {
    const emptyVisitor = mount(CollectionFolderBar, {
      props: { folders: [], selectedFolderId: null, isSelf: false },
      global
    })
    expect(emptyVisitor.find('[data-testid="collection-folder-bar"]').exists()).toBe(false)

    const publicVisitor = mount(CollectionFolderBar, {
      props: { folders: [folders[0]!], selectedFolderId: '10', isSelf: false },
      global
    })
    expect(publicVisitor.find('[data-testid="collection-folder-bar"]').exists()).toBe(true)
    expect(publicVisitor.find('[data-testid="collection-folder-create-btn"]').exists()).toBe(false)
    expect(publicVisitor.find('[data-testid="collection-folder-toggle-visibility"]').exists()).toBe(false)
    expect(publicVisitor.find('[data-testid="collection-folder-edit-btn"]').exists()).toBe(false)
    expect(publicVisitor.find('[data-testid="collection-folder-delete-btn"]').exists()).toBe(false)
  })
})
