import { ref } from 'vue'
import { useContentDownload } from '../../app/composables/content/useContentDownload'
import type { DownloadResource } from '../../app/features/content/model/content-download'

const isAuthenticated = ref(true)
const goToAuthPage = vi.fn()
const feedback = { success: vi.fn(), error: vi.fn() }
const fetchDownloadUrl = vi.fn(async (assetId: string) => ({ url: `https://cdn.test/${assetId}`, expiresAt: '2026-01-01T00:00:00Z' }))

vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => ({ isAuthenticated }) }))
vi.mock('../../app/composables/auth/useAuthNavigation', () => ({ useAuthNavigation: () => ({ goToAuthPage }) }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))
vi.mock('../../app/features/content/api/content-download', () => ({
  fetchDownloadUrl: (...args: unknown[]) => fetchDownloadUrl(...(args as [string]))
}))

function resource(assetId: string): DownloadResource {
  return { key: `k:${assetId}`, assetId, kind: 'video', labelKey: 'download.resource.video', byteSize: 1 }
}

describe('useContentDownload', () => {
  let clicks: string[]

  beforeEach(() => {
    isAuthenticated.value = true
    goToAuthPage.mockClear()
    feedback.success.mockClear()
    feedback.error.mockClear()
    fetchDownloadUrl.mockClear()
    clicks = []
    const create = document.createElement.bind(document)
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      const element = create(tag)
      if (tag === 'a') element.click = () => { clicks.push((element as HTMLAnchorElement).href) }
      return element
    })
  })

  afterEach(() => { vi.restoreAllMocks() })

  it('open stores the groups and marks the dialog open', () => {
    const download = useContentDownload({ interDownloadDelayMs: 0 })
    download.open([{ key: 'video', labelKey: 'download.groups.video', resources: [resource('11')] }])
    expect(download.isOpen.value).toBe(true)
    expect(download.groups.value).toHaveLength(1)
  })

  it('redirects unauthenticated users to login and issues no download', async () => {
    isAuthenticated.value = false
    const download = useContentDownload({ interDownloadDelayMs: 0 })
    await download.download([resource('11')])
    expect(goToAuthPage).toHaveBeenCalledWith('login')
    expect(fetchDownloadUrl).not.toHaveBeenCalled()
  })

  it('resolves a signed url per resource in order and triggers a browser download each', async () => {
    const download = useContentDownload({ interDownloadDelayMs: 0 })
    await download.download([resource('11'), resource('22')])
    expect(fetchDownloadUrl).toHaveBeenCalledTimes(2)
    expect(fetchDownloadUrl).toHaveBeenNthCalledWith(1, '11', expect.anything())
    expect(fetchDownloadUrl).toHaveBeenNthCalledWith(2, '22', expect.anything())
    expect(clicks).toEqual(['https://cdn.test/11', 'https://cdn.test/22'])
    expect(feedback.success).toHaveBeenCalled()
    expect(download.isOpen.value).toBe(false)
  })

  it('ignores an empty selection', async () => {
    const download = useContentDownload({ interDownloadDelayMs: 0 })
    await download.download([])
    expect(fetchDownloadUrl).not.toHaveBeenCalled()
  })
})
