/**
 * 「我的主题」的传输契约：路径与方法，请求体只有用不用与整份设置（不带 userId）；
 * 读回来的设置与资料接口里带的「正在用的主题」都在边界上逐项把关，进页面的永远是合法的一份。
 */
import { fetchMyTheme, mapActiveTheme, resetMyTheme, saveMyTheme } from '../../app/features/theme/api/theme'
import { defaultThemeSettings, normalizeThemeSettings } from '../../app/features/theme/model/theme-settings'
import { mapUserProfile } from '../../app/features/user/api/profile'
import type { Fetcher } from '../../app/services/http'

interface RecordedOptions {
  method?: string
  body?: unknown
}

function recordingFetcher<T>(data: T) {
  const calls: Array<{ url: string; options: RecordedOptions }> = []
  const fetcher = vi.fn(async (url: string, options: RecordedOptions) => {
    calls.push({ url, options })
    return data === undefined ? undefined : { data }
  }) as unknown as Fetcher
  return { calls, fetcher }
}

const STORED = {
  enabled: false,
  schemaVersion: 1,
  settings: { palette: { primary: '#2E7D32' }, background: { style: 'IMAGE', image: { url: 'javascript:alert(1)' } } },
  updatedAt: '2026-10-05T08:00:00Z'
}

describe('theme api', () => {
  it('reads my theme, paused ones included, with every part checked', async () => {
    const read = recordingFetcher(STORED)

    const mine = await fetchMyTheme({ fetcher: read.fetcher })

    expect(read.calls[0]).toMatchObject({ url: '/api/v1/me/theme' })
    expect(mine?.enabled).toBe(false)
    expect(mine?.settings.palette?.primary).toBe('#2e7d32')
    expect(mine?.settings.background.style).toBe('PLAIN')
    expect(await fetchMyTheme({ fetcher: recordingFetcher(null).fetcher })).toBeNull()
  })

  it('saves the whole theme with whether to use it, and deletes it', async () => {
    const settings = normalizeThemeSettings({ font: 'SERIF', home: { columns: 5 } })
    const save = recordingFetcher({ ...STORED, enabled: true, settings })

    const saved = await saveMyTheme({ enabled: true, settings }, { fetcher: save.fetcher })

    expect(save.calls[0]).toMatchObject({ url: '/api/v1/me/theme', options: { method: 'PUT', body: { enabled: true, settings } } })
    expect(saved).toEqual({ enabled: true, settings, updatedAt: STORED.updatedAt })

    const reset = recordingFetcher(undefined)
    await resetMyTheme({ fetcher: reset.fetcher })
    expect(reset.calls[0]).toMatchObject({ url: '/api/v1/me/theme', options: { method: 'DELETE' } })
  })

  it('takes the theme in use from the profile, or none', () => {
    expect(mapActiveTheme(null)).toBeNull()
    expect(mapActiveTheme({ schemaVersion: 1, settings: {} })).toEqual(defaultThemeSettings())

    const profile = mapUserProfile({
      id: 7, nickname: '小马', avatar: null, banner: null, bio: null, ipLocation: null, role: 'USER',
      createdAt: '2026-01-01T00:00:00Z', level: 1, experience: 0,
      theme: { schemaVersion: 1, settings: { corners: 'LARGE', scale: 400 } }
    })
    expect(profile.theme).toMatchObject({ corners: 'LARGE', scale: 100 })
    expect(mapUserProfile({ ...profile, id: 8, avatar: null, banner: null, decorations: null, theme: null }).theme).toBeNull()
  })
})
