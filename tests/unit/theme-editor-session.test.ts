import { effectScope } from 'vue'
import { resetNuxtImportMocks } from '#imports'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'
import { useThemeEditor } from '../../app/composables/theme/useThemeEditor'
import { defaultThemeSettings } from '../../app/features/theme/model/theme-settings'

const api = vi.hoisted(() => ({ fetchMyTheme: vi.fn(), saveMyTheme: vi.fn(), setTheme: vi.fn() }))
vi.mock('../../app/features/theme/api/theme', () => api)
vi.mock('../../app/composables/user/useCurrentUserProfile', () => ({ useCurrentUserProfile: () => ({ setTheme: api.setTheme }) }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => ({ success: vi.fn(), error: vi.fn() }) }))

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>(res => { resolve = res })
  return { promise, resolve }
}

beforeEach(() => {
  resetNuxtImportMocks()
  for (const mock of Object.values(api)) mock.mockReset()
})

it('cannot reopen the previous account editor after a delayed load', async () => {
  const scope = effectScope()
  const editor = scope.run(() => useThemeEditor())!
  const delayed = deferred<null>()
  api.fetchMyTheme.mockReturnValue(delayed.promise)
  try {
    const pending = editor.start()
    useAuthSession().invalidateSession()
    delayed.resolve(null)
    expect(await pending).toBe(false)
    expect(editor.open.value).toBe(false)
    expect(editor.draft.value).toBeNull()
    expect(editor.busy.value).toBe(false)
  } finally { scope.stop() }
})

it('discard in another editor consumer invalidates a save without applying its theme', async () => {
  const scope = effectScope()
  const editor = scope.run(() => useThemeEditor())!
  const other = scope.run(() => useThemeEditor())!
  const delayed = deferred<{ enabled: boolean; settings: ReturnType<typeof defaultThemeSettings> }>()
  api.fetchMyTheme.mockResolvedValue(null)
  api.saveMyTheme.mockReturnValue(delayed.promise)
  try {
    await editor.start()
    const pending = editor.save()
    other.discard()
    delayed.resolve({ enabled: true, settings: defaultThemeSettings() })
    expect(await pending).toBe(false)
    expect(api.setTheme).not.toHaveBeenCalled()
    expect(editor.open.value).toBe(false)
  } finally { scope.stop() }
})

it('disposing the request owner releases shared busy state for the remaining editor', async () => {
  const firstScope = effectScope()
  const secondScope = effectScope()
  const first = firstScope.run(() => useThemeEditor())!
  const second = secondScope.run(() => useThemeEditor())!
  const delayed = deferred<null>()
  api.fetchMyTheme.mockReturnValueOnce(delayed.promise).mockResolvedValueOnce(null)
  try {
    const pending = first.start()
    expect(second.busy.value).toBe(true)
    firstScope.stop()
    expect(second.busy.value).toBe(false)
    expect(await second.start()).toBe(true)
    delayed.resolve(null)
    expect(await pending).toBe(false)
    expect(second.open.value).toBe(true)
  } finally { firstScope.stop(); secondScope.stop() }
})
