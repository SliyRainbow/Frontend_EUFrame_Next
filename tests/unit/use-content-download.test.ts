import { effectScope, ref, type EffectScope } from 'vue'
import { useContentDownload } from '../../app/composables/content/useContentDownload'
import type { DownloadResource } from '../../app/features/content/model/content-download'

const isAuthenticated = ref(true)
const sessionKey = ref('user:1')
const openAuthDialog = vi.fn()
const feedback = { success: vi.fn(), error: vi.fn() }
const fetchDownloadUrl = vi.fn(async (assetId: string) => ({ url: `https://cdn.test/${assetId}`, expiresAt: '2026-01-01T00:00:00Z' }))
const fetchLiteratureExport = vi.fn<(...args: unknown[]) => Promise<{ blob: Blob, filename: string }>>()

vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => ({ isAuthenticated, sessionKey }) }))
vi.mock('../../app/composables/auth/useAuthDialog', () => ({ useAuthDialog: () => ({ openAuthDialog }) }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))
vi.mock('../../app/features/content/api/content-download', () => ({
  fetchDownloadUrl: (...args: unknown[]) => fetchDownloadUrl(...(args as [string]))
}))
vi.mock('../../app/features/content/api/literature-export', () => ({
  fetchLiteratureExport: (...args: unknown[]) => fetchLiteratureExport(...args)
}))

function resource(assetId: string): DownloadResource {
  return { key: `k:${assetId}`, assetId, kind: 'video', labelKey: 'download.resource.video', byteSize: 1 }
}

describe('useContentDownload', () => {
  let clicks: string[]
  let scopes: EffectScope[]

  function setup(identity = ref('book:1')) {
    const scope = effectScope()
    scopes.push(scope)
    return scope.run(() => useContentDownload({ interDownloadDelayMs: 0, identity }))!
  }

  beforeEach(() => {
    isAuthenticated.value = true
    sessionKey.value = 'user:1'
    openAuthDialog.mockClear()
    feedback.success.mockClear()
    feedback.error.mockClear()
    fetchDownloadUrl.mockClear()
    fetchLiteratureExport.mockReset()
    clicks = []
    scopes = []
    const create = document.createElement.bind(document)
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      const element = create(tag)
      if (tag === 'a') element.click = () => { clicks.push((element as HTMLAnchorElement).href) }
      return element
    })
  })

  afterEach(() => { scopes.forEach(scope => scope.stop()); vi.restoreAllMocks() })

  it('open stores the groups and marks the dialog open', () => {
    const download = setup()
    download.open([{ key: 'video', labelKey: 'download.groups.video', resources: [resource('11')] }])
    expect(download.isOpen.value).toBe(true)
    expect(download.groups.value).toHaveLength(1)
  })

  it('redirects unauthenticated users to login and issues no download', async () => {
    isAuthenticated.value = false
    const download = setup()
    await download.download([resource('11')])
    expect(openAuthDialog).toHaveBeenCalledWith('login')
    expect(fetchDownloadUrl).not.toHaveBeenCalled()
  })

  it('resolves a signed url per resource in order and triggers a browser download each', async () => {
    const download = setup()
    await download.download([resource('11'), resource('22')])
    expect(fetchDownloadUrl).toHaveBeenCalledTimes(2)
    expect(fetchDownloadUrl).toHaveBeenNthCalledWith(1, '11', expect.anything())
    expect(fetchDownloadUrl).toHaveBeenNthCalledWith(2, '22', expect.anything())
    expect(clicks).toEqual(['https://cdn.test/11', 'https://cdn.test/22'])
    expect(feedback.success).toHaveBeenCalled()
    expect(download.isOpen.value).toBe(false)
  })

  it('ignores an empty selection', async () => {
    const download = setup()
    await download.download([])
    expect(fetchDownloadUrl).not.toHaveBeenCalled()
  })

  const ebook: DownloadResource = { key: 'ebook:1', kind: 'document', labelKey: 'download.ebook.epub', byteSize: 0, ebook: { articleId: '1', format: 'EPUB' } }

  it.each(['account', 'book'])('cancels a pending export when the %s changes and ignores its late response', async (change) => {
    let resolve!: (file: { blob: Blob, filename: string }) => void
    fetchLiteratureExport.mockReturnValue(new Promise(done => { resolve = done }))
    const identity = ref('book:1')
    const download = setup(identity)
    download.open([{ key: 'ebook', labelKey: 'download.groups.ebook', resources: [ebook] }])
    const pending = download.download([ebook])
    const request = fetchLiteratureExport.mock.calls[0]![2] as { signal: AbortSignal }
    if (change === 'account') sessionKey.value = 'user:2'
    else identity.value = 'book:2'
    expect(request.signal.aborted).toBe(true)
    resolve({ blob: new Blob(['book']), filename: '旧作品.epub' })
    await pending
    expect(clicks).toEqual([])
    expect(feedback.success).not.toHaveBeenCalled()
    expect(download.isOpen.value).toBe(false)
    expect(download.downloading.value).toBe(false)
  })

  it('downloads a generated ebook and releases its blob when the page is disposed', async () => {
    const blob = new Blob(['book'])
    fetchLiteratureExport.mockResolvedValue({ blob, filename: '小说.epub' })
    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:generated-book')
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    await setup().download([ebook])
    expect(create).toHaveBeenCalledWith(blob)
    expect(clicks).toEqual(['blob:generated-book'])
    expect(fetchDownloadUrl).not.toHaveBeenCalled()
    scopes[0]!.stop()
    expect(revoke).toHaveBeenCalledWith('blob:generated-book')
  })
})
