import { effectScope, ref } from 'vue'
import { resetNuxtImportMocks } from '#imports'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'
import { useMediaAssetCatalog } from '../../app/composables/content/useMediaAssetCatalog'
import type { MediaAssetKind } from '../../app/features/content/model/media-asset'

const listMediaAssets = vi.hoisted(() => vi.fn())
vi.mock('../../app/features/content/api/content-media-assets', () => ({ listMediaAssets }))

beforeEach(() => { resetNuxtImportMocks(); listMediaAssets.mockReset() })

it.each(['session', 'kind', 'dispose'] as const)('does not show assets from an old %s', async (change) => {
  const kind = ref<MediaAssetKind>('IMAGE')
  const scope = effectScope()
  const state = scope.run(() => useMediaAssetCatalog({ kind }))!
  let finish!: (page: unknown) => void
  listMediaAssets.mockResolvedValueOnce({ items: [{ id: '1' }], nextCursor: '1' })
    .mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
    .mockResolvedValueOnce({ items: [{ id: '3' }] })
  await state.loadMore()
  const pending = state.loadMore()
  if (change === 'session') useAuthSession().invalidateSession()
  if (change === 'kind') kind.value = 'VIDEO'
  if (change === 'dispose') scope.stop()
  else {
    expect(state.items.value).toEqual([])
    await state.loadMore()
  }
  expect(listMediaAssets.mock.calls[1]![1].signal.aborted).toBe(true)
  finish({ items: [{ id: '2' }] })
  await pending
  expect(state.items.value.map(item => item.id)).toEqual(change === 'dispose' ? ['1'] : ['3'])
  scope.stop()
})
