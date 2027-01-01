import { defineComponent, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import { useAccountCollection, type UseAccountCollectionOptions } from '../../app/composables/account/useAccountCollection'
import { useAuthorizedApplications } from '../../app/composables/account/useAuthorizedApplications'
import { useDeveloperApplications } from '../../app/composables/account/useDeveloperApplications'
import { usePersonalTokens } from '../../app/composables/account/usePersonalTokens'
import { ApiError } from '../../app/services/http'
import type { AuthorizedOAuthApplication } from '../../app/features/user/api/oauthAuthorizations'
import type { ApplicationCredential, DeveloperApplication } from '../../app/features/user/api/developerApplications'
import type { IssuedPersonalAccessToken, PersonalAccessToken } from '../../app/features/user/api/personalTokens'

const session = {
  sessionKey: ref('user:1'),
  isAuthenticated: ref(true)
}

vi.mock('../../app/composables/auth/useAuthSession', () => ({
  useAuthSession: () => session
}))

const oauthApi = vi.hoisted(() => ({
  listAuthorizedApplications: vi.fn(),
  revokeAuthorizedApplication: vi.fn()
}))

vi.mock('../../app/features/user/api/oauthAuthorizations', () => ({
  listAuthorizedApplications: oauthApi.listAuthorizedApplications,
  revokeAuthorizedApplication: oauthApi.revokeAuthorizedApplication
}))

const developerApi = vi.hoisted(() => ({
  listApplications: vi.fn(),
  registerApplication: vi.fn(),
  updateApplication: vi.fn(),
  rotateApplicationSecret: vi.fn(),
  deleteApplication: vi.fn()
}))

vi.mock('../../app/features/user/api/developerApplications', () => ({
  listApplications: developerApi.listApplications,
  registerApplication: developerApi.registerApplication,
  updateApplication: developerApi.updateApplication,
  rotateApplicationSecret: developerApi.rotateApplicationSecret,
  deleteApplication: developerApi.deleteApplication
}))

const tokensApi = vi.hoisted(() => ({
  listPersonalTokens: vi.fn(),
  issuePersonalToken: vi.fn(),
  revokePersonalToken: vi.fn()
}))

vi.mock('../../app/features/user/api/personalTokens', () => ({
  listPersonalTokens: tokensApi.listPersonalTokens,
  issuePersonalToken: tokensApi.issuePersonalToken,
  revokePersonalToken: tokensApi.revokePersonalToken
}))

function mountComposable<T>(factory: () => T) {
  let state!: T
  const wrapper = mount(defineComponent({
    setup() {
      state = factory()
      return () => null
    }
  }))
  return { state, wrapper }
}

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

beforeEach(() => {
  resetNuxtImportMocks()
  session.sessionKey.value = 'user:1'
  session.isAuthenticated.value = true

  oauthApi.listAuthorizedApplications.mockReset().mockResolvedValue([])
  oauthApi.revokeAuthorizedApplication.mockReset().mockResolvedValue(undefined)

  developerApi.listApplications.mockReset().mockResolvedValue([])
  developerApi.registerApplication.mockReset()
  developerApi.updateApplication.mockReset().mockResolvedValue(undefined)
  developerApi.rotateApplicationSecret.mockReset()
  developerApi.deleteApplication.mockReset().mockResolvedValue(undefined)

  tokensApi.listPersonalTokens.mockReset().mockResolvedValue([])
  tokensApi.issuePersonalToken.mockReset()
  tokensApi.revokePersonalToken.mockReset().mockResolvedValue(undefined)
})

describe('useAccountCollection', () => {
  it('gates reads and writes when unauthenticated', async () => {
    session.isAuthenticated.value = false
    const loadItems = vi.fn(async () => ['item-1'])
    const writeAction = vi.fn(async () => 'ok')

    const { state, wrapper } = mountComposable(() =>
      useAccountCollection<string>({
        loadItems,
        loadErrorKey: 'developer.loadFailed'
      })
    )
    await flushPromises()

    expect(loadItems).not.toHaveBeenCalled()
    expect(state.items.value).toEqual([])
    expect(state.loading.value).toBe(true)

    const ok = await state.runWrite(writeAction, 'developer.saveFailed')
    expect(ok).toBe(false)
    expect(writeAction).not.toHaveBeenCalled()

    wrapper.unmount()
  })

  it('loads items on mount and marks ApiError silent on read failure', async () => {
    const apiError = new ApiError(500, 'backend down', 'developer.loadFailed')
    const loadItems = vi.fn<UseAccountCollectionOptions<string>['loadItems']>()
      .mockResolvedValueOnce(['alpha', 'beta'])
      .mockRejectedValueOnce(apiError)

    const { state, wrapper } = mountComposable(() =>
      useAccountCollection<string>({
        loadItems,
        loadErrorKey: 'developer.loadFailed'
      })
    )
    await flushPromises()

    expect(loadItems).toHaveBeenCalledWith({
      apiBase: 'http://localhost:8080',
      signal: expect.any(AbortSignal)
    })
    expect(state.items.value).toEqual(['alpha', 'beta'])
    expect(state.loading.value).toBe(false)
    expect(state.loadError.value).toBe('')

    await state.load()
    expect(apiError.silent).toBe(true)
    expect(state.loading.value).toBe(false)
    expect(state.loadError.value).toBeTruthy()

    wrapper.unmount()
  })

  it('prevents duplicate concurrent writes, runs onSuccess, and reloads on success', async () => {
    const loadItems = vi.fn<UseAccountCollectionOptions<string>['loadItems']>()
      .mockResolvedValueOnce(['initial'])
      .mockResolvedValueOnce(['initial', 'created'])
    const pendingWrite = deferred<string>()
    const writeAction = vi.fn(() => pendingWrite.promise)
    const onSuccess = vi.fn()

    const { state, wrapper } = mountComposable(() =>
      useAccountCollection<string>({
        loadItems,
        loadErrorKey: 'developer.loadFailed'
      })
    )
    await flushPromises()

    const firstWrite = state.runWrite(writeAction, 'developer.saveFailed', onSuccess)
    expect(state.saving.value).toBe(true)

    const duplicateWrite = await state.runWrite(writeAction, 'developer.saveFailed', onSuccess)
    expect(duplicateWrite).toBe(false)
    expect(writeAction).toHaveBeenCalledTimes(1)

    pendingWrite.resolve('created')
    const ok = await firstWrite

    expect(ok).toBe(true)
    expect(onSuccess).toHaveBeenCalledWith('created')
    expect(loadItems).toHaveBeenCalledTimes(2)
    expect(state.items.value).toEqual(['initial', 'created'])
    expect(state.saving.value).toBe(false)
    expect(state.saveError.value).toBe('')

    wrapper.unmount()
  })

  it('marks ApiError silent and sets saveError on write failure without reloading', async () => {
    const loadItems = vi.fn<UseAccountCollectionOptions<string>['loadItems']>().mockResolvedValue(['initial'])
    const writeError = new ApiError(400, 'invalid input', 'developer.saveFailed')
    const onSuccess = vi.fn()

    const { state, wrapper } = mountComposable(() =>
      useAccountCollection<string>({
        loadItems,
        loadErrorKey: 'developer.loadFailed'
      })
    )
    await flushPromises()

    const ok = await state.runWrite(async () => {
      throw writeError
    }, 'developer.saveFailed', onSuccess)

    expect(ok).toBe(false)
    expect(writeError.silent).toBe(true)
    expect(onSuccess).not.toHaveBeenCalled()
    expect(loadItems).toHaveBeenCalledTimes(1)
    expect(state.saving.value).toBe(false)
    expect(state.saveError.value).toBeTruthy()

    wrapper.unmount()
  })

  it('synchronously resets state, calls onReset, aborts stale requests, and ignores late responses on sessionKey change', async () => {
    const firstRead = deferred<string[]>()
    const secondRead = deferred<string[]>()
    const signals: AbortSignal[] = []
    const loadItems = vi.fn<UseAccountCollectionOptions<string>['loadItems']>(({ signal }) => {
      signals.push(signal)
      return signals.length === 1 ? firstRead.promise : secondRead.promise
    })
    const onReset = vi.fn()

    const { state, wrapper } = mountComposable(() =>
      useAccountCollection<string>({
        loadItems,
        loadErrorKey: 'developer.loadFailed',
        onReset
      })
    )

    firstRead.resolve(['user-1-item'])
    await flushPromises()
    expect(state.items.value).toEqual(['user-1-item'])

    const pendingWrite = deferred<string>()
    let writeSignal: AbortSignal | undefined
    const onSuccess = vi.fn()
    const staleWrite = state.runWrite(({ signal }) => {
      writeSignal = signal
      return pendingWrite.promise
    }, 'developer.saveFailed', onSuccess)

    expect(state.saving.value).toBe(true)

    session.sessionKey.value = 'user:2'
    // flush: 'sync' guarantees immediate reset before microtasks flush
    expect(state.items.value).toEqual([])
    expect(state.saving.value).toBe(false)
    expect(state.saveError.value).toBe('')
    expect(state.loadError.value).toBe('')
    expect(onReset).toHaveBeenCalledTimes(1)
    expect(writeSignal?.aborted).toBe(true)

    pendingWrite.resolve('stale-result')
    const writeOk = await staleWrite
    expect(writeOk).toBe(false)
    expect(onSuccess).not.toHaveBeenCalled()

    const reloadPromise = state.load()
    secondRead.resolve(['user-2-item'])
    await reloadPromise
    expect(state.items.value).toEqual(['user-2-item'])
    expect(state.loading.value).toBe(false)

    wrapper.unmount()
  })

  it('ignores stale read completions when sessionKey changes while loading', async () => {
    const firstRead = deferred<string[]>()
    const secondRead = deferred<string[]>()
    const signals: AbortSignal[] = []
    const loadItems = vi.fn<UseAccountCollectionOptions<string>['loadItems']>(({ signal }) => {
      signals.push(signal)
      return signals.length === 1 ? firstRead.promise : secondRead.promise
    })

    const { state, wrapper } = mountComposable(() =>
      useAccountCollection<string>({
        loadItems,
        loadErrorKey: 'developer.loadFailed'
      })
    )

    expect(signals).toHaveLength(1)
    session.sessionKey.value = 'user:2'
    expect(signals[0]?.aborted).toBe(true)

    const reloadPromise = state.load()
    secondRead.resolve(['fresh-item'])
    await reloadPromise
    expect(state.items.value).toEqual(['fresh-item'])

    firstRead.resolve(['stale-item'])
    await flushPromises()
    expect(state.items.value).toEqual(['fresh-item'])

    wrapper.unmount()
  })
})

describe('migrated account composables', () => {
  it('useAuthorizedApplications loads and revokes authorized apps', async () => {
    const app: AuthorizedOAuthApplication = {
      clientId: 'client-1',
      applicationName: 'CLI App',
      ownerUsername: 'alice',
      ownerNickname: 'Alice',
      authorizedAt: '2026-12-01T00:00:00Z',
      lastUsedAt: null
    }
    oauthApi.listAuthorizedApplications
      .mockResolvedValueOnce([app])
      .mockResolvedValueOnce([])

    const { state, wrapper } = mountComposable(() => useAuthorizedApplications())
    await flushPromises()

    expect(state.authorizedApps.value).toEqual([app])

    const ok = await state.revoke('client-1')
    expect(ok).toBe(true)
    expect(oauthApi.revokeAuthorizedApplication).toHaveBeenCalledWith(
      'client-1',
      expect.objectContaining({ apiBase: 'http://localhost:8080', signal: expect.any(AbortSignal) })
    )
    expect(state.authorizedApps.value).toEqual([])

    wrapper.unmount()
  })

  it('useDeveloperApplications manages credential across register, update, rotate, delete, and session reset', async () => {
    const existing: DeveloperApplication = {
      clientId: 'app-1',
      name: 'Demo',
      confidential: true,
      redirectUris: ['https://example.com/cb'],
      createdAt: '2026-12-01T00:00:00Z'
    }
    const registered: ApplicationCredential = { ...existing, clientSecret: 'sec-1' }
    const rotated: ApplicationCredential = { ...existing, clientSecret: 'sec-2' }

    developerApi.listApplications.mockResolvedValue([existing])
    developerApi.registerApplication.mockResolvedValue(registered)
    developerApi.rotateApplicationSecret.mockResolvedValue(rotated)

    const { state, wrapper } = mountComposable(() => useDeveloperApplications())
    await flushPromises()
    expect(state.applications.value).toEqual([existing])

    expect(await state.save({
      kind: 'register',
      name: 'Demo',
      confidential: true,
      redirectUris: ['https://example.com/cb']
    })).toBe(true)
    expect(state.credential.value).toEqual(registered)

    expect(await state.save({
      kind: 'update',
      id: 'app-1',
      name: 'Demo Updated',
      redirectUris: ['https://example.com/cb']
    })).toBe(true)
    expect(state.credential.value).toEqual(registered)

    expect(await state.save({ kind: 'rotate', id: 'app-1' })).toBe(true)
    expect(state.credential.value).toEqual(rotated)

    session.sessionKey.value = 'user:2'
    expect(state.credential.value).toBeNull()
    expect(state.applications.value).toEqual([])
    await flushPromises()

    expect(await state.save({ kind: 'delete', id: 'app-1' })).toBe(true)
    expect(state.credential.value).toBeNull()

    wrapper.unmount()
  })

  it('usePersonalTokens tracks issuedToken on issue, revoke, and session reset', async () => {
    const token: PersonalAccessToken = {
      id: 'tok-1',
      name: 'CI',
      tokenPrefix: 'euf_1234',
      createdAt: '2026-12-01T00:00:00Z',
      expiresAt: '2027-01-01T00:00:00Z',
      lastUsedAt: null
    }
    const issued: IssuedPersonalAccessToken = {
      id: 'tok-1',
      name: 'CI',
      token: 'euf_1234_secret',
      tokenPrefix: 'euf_1234',
      createdAt: '2026-12-01T00:00:00Z',
      expiresAt: '2027-01-01T00:00:00Z'
    }

    tokensApi.listPersonalTokens.mockResolvedValue([token])
    tokensApi.issuePersonalToken.mockResolvedValue(issued)

    const { state, wrapper } = mountComposable(() => usePersonalTokens())
    await flushPromises()
    expect(state.tokens.value).toEqual([token])

    expect(await state.issue('CI', 30)).toBe(true)
    expect(state.issuedToken.value).toEqual(issued)

    expect(await state.revoke('tok-other')).toBe(true)
    expect(state.issuedToken.value).toEqual(issued)

    expect(await state.revoke('tok-1')).toBe(true)
    expect(state.issuedToken.value).toBeNull()

    expect(await state.issue('CI', 30)).toBe(true)
    expect(state.issuedToken.value).toEqual(issued)
    session.sessionKey.value = 'user:2'
    expect(state.issuedToken.value).toBeNull()

    wrapper.unmount()
  })
})
