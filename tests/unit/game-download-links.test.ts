import { apiProblem } from '../fixtures/api-problem'
import { ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { revealGameDownloadLink } from '../../app/features/content/api/game-download-links'
import { ApiError } from '../../app/services/http'

const isAuthenticated = ref(true)
const goToAuthPage = vi.fn()
const feedback = { success: vi.fn(), error: vi.fn() }
const reveal = vi.hoisted(() => vi.fn())

vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => ({ isAuthenticated }) }))
vi.mock('../../app/composables/auth/useAuthNavigation', () => ({ useAuthNavigation: () => ({ goToAuthPage }) }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

describe('revealGameDownloadLink', () => {
  it('unwraps the Result envelope and treats a missing code as empty', async () => {
    const fetcher = vi.fn(async () => ({ data: { url: 'https://pan.baidu.com/s/1abc', extractionCode: null } }))

    await expect(revealGameDownloadLink('9223372036854775807', { fetcher: fetcher as never }))
      .resolves.toEqual({ url: 'https://pan.baidu.com/s/1abc', extractionCode: '' })
    expect(fetcher).toHaveBeenCalledWith('/api/v1/content/games/links/9223372036854775807', expect.objectContaining({ credentials: 'include' }))
  })

  it('surfaces refusals as ApiError so 401 / 429 reach the global toast', async () => {
    const fetcher = vi.fn(async () => {
      throw Object.assign(new Error('too many'), { data: apiProblem(429, "api.rate_limited", '下载过于频繁') })
    })

    await expect(revealGameDownloadLink('5', { fetcher: fetcher as never })).rejects.toBeInstanceOf(ApiError)
  })
})

describe('useGameDownloadLinks', () => {
  beforeEach(async () => {
    isAuthenticated.value = true
    goToAuthPage.mockClear()
    feedback.success.mockClear()
    feedback.error.mockClear()
    reveal.mockReset()
    vi.doMock('../../app/features/content/api/game-download-links', () => ({ revealGameDownloadLink: reveal }))
    vi.resetModules()
  })

  afterEach(() => {
    vi.doUnmock('../../app/features/content/api/game-download-links')
  })

  async function useLinks() {
    const { useGameDownloadLinks } = await import('../../app/composables/content/useGameDownloadLinks')
    return useGameDownloadLinks()
  }

  it('sends guests to sign in without asking the server', async () => {
    isAuthenticated.value = false
    const links = await useLinks()

    await links.reveal('7')

    expect(goToAuthPage).toHaveBeenCalledWith('login')
    expect(reveal).not.toHaveBeenCalled()
  })

  it('asks once per link and remembers the answer for this page', async () => {
    reveal.mockResolvedValue({ url: 'https://pan.baidu.com/s/1abc', extractionCode: 'qwer' })
    const links = await useLinks()

    await links.reveal('7')
    await links.reveal('7')

    expect(reveal).toHaveBeenCalledTimes(1)
    expect(links.revealed.value['7']).toEqual({ url: 'https://pan.baidu.com/s/1abc', extractionCode: 'qwer' })
    expect(links.pendingId.value).toBeNull()
  })

  it('ignores a second click while a request is running and recovers after a failure', async () => {
    let fail!: (reason: Error) => void
    reveal.mockImplementationOnce(() => new Promise((_, reject) => { fail = reject }))
    const links = await useLinks()

    const first = links.reveal('7')
    await links.reveal('8')
    expect(links.pendingId.value).toBe('7')
    expect(reveal).toHaveBeenCalledTimes(1)

    fail(new Error('429'))
    await first
    expect(links.pendingId.value).toBeNull()
    expect(links.revealed.value).toEqual({})
  })

  it('copies the extraction code and says whether it worked', async () => {
    const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('denied'))
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    const links = await useLinks()

    await links.copyCode('qwer')
    await links.copyCode('qwer')

    expect(writeText).toHaveBeenCalledWith('qwer')
    expect(feedback.success).toHaveBeenCalledWith('提取码已复制')
    expect(feedback.error).toHaveBeenCalledWith('复制失败，请手动复制提取码')
  })
})
