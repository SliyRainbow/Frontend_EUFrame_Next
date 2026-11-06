import { effectScope } from 'vue'
import { resetNuxtImportMocks } from '#imports'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'
import { useWardrobe } from '../../app/composables/decoration/useWardrobe'
import { useContentPassOverview } from '../../app/composables/content-pass/useContentPassOverview'
import type { WardrobeItem } from '../../app/features/decoration/model/decoration'
import type { PassOverview } from '../../app/features/content-pass/model/content-pass'

const api = vi.hoisted(() => ({ fetchWardrobe: vi.fn(), equipDecoration: vi.fn(), fetchPassOverview: vi.fn(), setDecorations: vi.fn() }))
vi.mock('../../app/features/decoration/api/decoration', () => ({ ...api, unequipDecoration: vi.fn() }))
vi.mock('../../app/features/content-pass/api/content-pass', () => api)
vi.mock('../../app/composables/user/useCurrentUserProfile', () => ({ useCurrentUserProfile: () => ({ setDecorations: api.setDecorations }) }))

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>(res => { resolve = res })
  return { promise, resolve }
}

const ENTRY: WardrobeItem = {
  item: { id: '7', kind: 'USER_TITLE', name: 'Owned title', description: null, imageUrl: null, titleText: 'Member',
    color: '#0277bd', pricePoints: 5, priceAmount: null, durationDays: null },
  active: true, equipped: false, expiresAt: null, acquiredAt: '2026-11-06T08:00:00Z'
}

beforeEach(() => {
  resetNuxtImportMocks()
  for (const mock of Object.values(api)) mock.mockReset()
  useAuthSession().currentUser.value = { id: '7', username: 'fixture', role: 'USER' }
})

it('clears wardrobe on logout and ignores a late private list', async () => {
  const scope = effectScope()
  const delayed = deferred<WardrobeItem[]>()
  api.fetchWardrobe.mockReturnValue(delayed.promise)
  const wardrobe = scope.run(() => useWardrobe())!
  try {
    const pending = wardrobe.load()
    useAuthSession().invalidateSession()
    expect(api.fetchWardrobe.mock.calls[0]![0].signal.aborted).toBe(true)
    delayed.resolve([ENTRY])
    await pending
    expect(wardrobe.items.value).toEqual([])
    expect(wardrobe.failed.value).toBe(false)
  } finally { scope.stop() }
})

it('does not apply an old equip request to the next session', async () => {
  const scope = effectScope()
  const delayed = deferred<{ title: null; avatarFrame: null }>()
  api.fetchWardrobe.mockResolvedValue([ENTRY])
  api.equipDecoration.mockReturnValue(delayed.promise)
  const wardrobe = scope.run(() => useWardrobe())!
  try {
    await wardrobe.load()
    const pending = wardrobe.equip(ENTRY)
    useAuthSession().invalidateSession()
    delayed.resolve({ title: null, avatarFrame: null })
    expect(await pending).toBe(false)
    expect(api.setDecorations).not.toHaveBeenCalled()
    expect(wardrobe.items.value).toEqual([])
    expect(wardrobe.busyKey.value).toBeNull()
  } finally { scope.stop() }
})

it('does not restore an obsolete equipped state from a read started before the write', async () => {
  const scope = effectScope()
  const delayed = deferred<WardrobeItem[]>()
  api.fetchWardrobe.mockResolvedValueOnce([ENTRY]).mockReturnValueOnce(delayed.promise)
  api.equipDecoration.mockResolvedValue({ avatarFrame: null, title: { itemId: '7', name: 'Owned title', text: 'Member', color: '#0277bd' } })
  const wardrobe = scope.run(() => useWardrobe())!
  try {
    await wardrobe.load()
    const pending = wardrobe.load()
    expect(await wardrobe.equip(ENTRY)).toBe(true)
    delayed.resolve([ENTRY])
    await pending
    expect(wardrobe.items.value[0]?.equipped).toBe(true)
  } finally { scope.stop() }
})

it('clears a pass and drops a pending entitlement response on logout', async () => {
  const scope = effectScope()
  const delayed = deferred<PassOverview>()
  const view: PassOverview = { pass: null, plans: [] }
  api.fetchPassOverview.mockResolvedValueOnce(view).mockReturnValueOnce(delayed.promise)
  const pass = scope.run(() => useContentPassOverview())!
  try {
    await pass.load()
    expect(pass.overview.value).toEqual(view)
    const pending = pass.load()
    useAuthSession().invalidateSession()
    expect(pass.overview.value).toBeNull()
    delayed.resolve(view)
    await pending
    expect(pass.overview.value).toBeNull()
  } finally { scope.stop() }
})
