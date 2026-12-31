import { nextTick, toRaw, watch } from 'vue'
import { resetNuxtImportMocks, useState } from '#imports'
import { defaultPublicSettings, normalizePublicSettings, onSiteSettingsChanged, useSiteSettings } from '../../app/composables/system/useSiteSettings'

const fetchPublicSiteSettingsMock = vi.hoisted(() => vi.fn())

vi.mock('../../app/features/system/api/siteSettings', () => ({
  fetchPublicSiteSettings: fetchPublicSiteSettingsMock
}))

describe('public site settings normalization', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    fetchPublicSiteSettingsMock.mockReset()
    useState('site-settings', defaultPublicSettings).value = defaultPublicSettings()
    useState('site-settings-loaded', () => false).value = false
    useState('site-settings-pending', () => false).value = false
    useState<string | null>('site-settings-error', () => null).value = null
    useState('site-settings-invalidated', () => false).value = false
  })

  it('keeps comment creation closed by default', () => {
    expect(defaultPublicSettings().content.allowComments).toBe(false)
    expect(normalizePublicSettings({}).content.allowComments).toBe(false)
  })

  it('deeply fills defaults per section without losing supplied values', () => {
    const normalized = normalizePublicSettings({
      site: { siteName: 'Custom' },
      modules: { music: false },
      registration: null,
      content: { allowComments: false },
      announcement: { announcementText: 'Hello' }
    })

    expect(normalized.site).toMatchObject({ siteName: 'Custom', logoUrl: '', contactEmail: '' })
    expect(normalized.modules).toMatchObject({ video: true, music: false, search: true })
    expect(normalized.registration).toEqual(defaultPublicSettings().registration)
    expect(normalized.content).toEqual({
      allowComments: false,
      commentRequireReview: false,
      allowDanmaku: true,
      requireReviewBeforePublish: true,
      downloadLinkHosts: []
    })
    expect(normalized.announcement).toMatchObject({
      maintenanceMode: false,
      announcementText: 'Hello',
      announcementLevel: 'info'
    })
  })

  it.each([
    ['string values', { content: { allowComments: 'true', allowDanmaku: 'false' } }],
    ['numeric values', { content: { allowComments: 1, allowDanmaku: 0 } }],
    ['null values', { content: { allowComments: null, allowDanmaku: null } }]
  ])('fails content creation flags closed for %s', (_label, payload) => {
    expect(normalizePublicSettings(payload).content).toEqual({
      allowComments: false,
      commentRequireReview: false,
      allowDanmaku: false,
      requireReviewBeforePublish: true,
      downloadLinkHosts: []
    })
  })

  it('normalizes registration length bounds and community posting policy safely', () => {
    const normalized = normalizePublicSettings({
      registration: {
        allowGuestBrowse: false,
        allowChangeUsername: false,
        usernameMinLength: 99,
        passwordMinLength: 2
      },
      content: { commentRequireReview: true },
      community: {
        allowNewThreads: false,
        threadRequireReview: true,
        allowGuestView: false,
        dailyPostLimit: 15,
        minLevelToPost: 3
      }
    })
    expect(normalized.registration).toMatchObject({
      allowGuestBrowse: false,
      allowChangeUsername: false,
      usernameMinLength: 20,
      passwordMinLength: 6
    })
    expect(normalized.content.commentRequireReview).toBe(true)
    expect(normalized.community).toEqual({
      allowNewThreads: false,
      threadRequireReview: true,
      allowGuestView: false,
      dailyPostLimit: 15,
      minLevelToPost: 3
    })
  })

  /** 只有明确关掉才不用审核：取不到、写错了都按要审核处理，编辑器不会把「提交」误标成「发布」 */
  it('treats publishing as reviewed unless review is explicitly turned off', () => {
    expect(defaultPublicSettings().content.requireReviewBeforePublish).toBe(true)
    expect(normalizePublicSettings({ content: { requireReviewBeforePublish: 'false' } }).content.requireReviewBeforePublish).toBe(true)
    expect(normalizePublicSettings({ content: { requireReviewBeforePublish: false } }).content.requireReviewBeforePublish).toBe(false)
  })

  it('keeps only non-empty string download link hosts', () => {
    expect(normalizePublicSettings({ content: { downloadLinkHosts: ['pan.baidu.com', '', 7, null, 'mega.nz'] } }).content.downloadLinkHosts)
      .toEqual(['pan.baidu.com', 'mega.nz'])
    expect(normalizePublicSettings({ content: { downloadLinkHosts: 'pan.baidu.com' } }).content.downloadLinkHosts).toEqual([])
  })

  it('bounds and normalizes the local quote library and rejects malformed entries', () => {
    const normalized = normalizePublicSettings({ quotes: { enabled: 'true', entries: [
      { text: '  正文  ', source: '  出处  ' }, { text: '正文', source: '' }, null, { text: 1 },
      { text: 'x'.repeat(201), source: '' }, { text: '', source: '' }
    ] } })
    expect(normalized.quotes).toEqual({ enabled: false, entries: [{ text: '正文', source: '出处' }] })
    expect(normalizePublicSettings({ quotes: null }).quotes).toEqual({ enabled: false, entries: [] })
  })

  it('preserves the complete bilingual library within the configured entry limit', () => {
    const entries = Array.from({ length: 162 }, (_, i) => ({ text: `中文 ${i}\nEnglish ${i}`, source: '' }))
    expect(normalizePublicSettings({ quotes: { enabled: true, entries } }).quotes.entries).toEqual(entries)
  })

  it.each([
    ['missing', {}],
    ['empty', { oauth: {} }],
    ['null', { oauth: null }],
    ['non-object', { oauth: '' }],
    ['truthy non-boolean', { oauth: { qqEnabled: 'true' } }]
  ])('fails QQ closed for %s oauth payload', (_label, payload) => {
    expect(normalizePublicSettings(payload).oauth.qqEnabled).toBe(false)
  })

  it('normalizes already-hydrated useState before exposing nested sections', () => {
    useState<unknown>('site-settings').value = {
      site: { siteName: 'Hydrated' },
      oauth: null
    }

    const settings = useSiteSettings()

    expect(settings.settings.value.site.siteName).toBe('Hydrated')
    expect(settings.settings.value.modules.video).toBe(true)
    expect(settings.settings.value.registration.allowRegistration).toBe(true)
    expect(settings.settings.value.oauth.qqEnabled).toBe(false)
  })

  it.each([
    ['missing', {}],
    ['empty', { oauth: {} }],
    ['null', { oauth: null }]
  ])('normalizes fetched payload with %s oauth', async (_label, payload) => {
    fetchPublicSiteSettingsMock.mockResolvedValue(payload)
    const settings = useSiteSettings()

    await settings.load()

    expect(settings.settings.value.oauth.qqEnabled).toBe(false)
    expect(settings.settings.value.site.siteName).toBe('EUFrame')
    expect(settings.settings.value.modules.video).toBe(true)
    expect(settings.loaded.value).toBe(true)
    expect(settings.pending.value).toBe(false)
  })

  it('preserves a literal true QQ flag from the fetched payload', async () => {
    fetchPublicSiteSettingsMock.mockResolvedValue({ oauth: { qqEnabled: true } })
    const settings = useSiteSettings()

    await settings.load()

    expect(settings.settings.value.oauth.qqEnabled).toBe(true)
  })

  it('does not freeze ensureLoaded after a failed request and retries successfully', async () => {
    const failure = new Error('offline')
    fetchPublicSiteSettingsMock.mockRejectedValueOnce(failure).mockResolvedValueOnce({ content: { allowComments: false } })
    const settings = useSiteSettings()

    await settings.ensureLoaded()
    expect(settings.loaded.value).toBe(false)
    expect(settings.error.value).toBe('offline')
    expect(settings.error.value).not.toBeInstanceOf(Error)

    await settings.ensureLoaded()
    expect(fetchPublicSiteSettingsMock).toHaveBeenCalledTimes(2)
    expect(settings.loaded.value).toBe(true)
    expect(settings.error.value).toBeNull()
    expect(settings.settings.value.content.allowComments).toBe(false)
  })

  it('stores api.system.fetchPublicSiteSettings as an SSR-safe string fallback when the rejection has no message', async () => {
    fetchPublicSiteSettingsMock.mockRejectedValueOnce(new Error(''))
    const settings = useSiteSettings()

    await settings.ensureLoaded()
    expect(settings.loaded.value).toBe(false)
    expect(settings.error.value).toBe('api.system.fetchPublicSiteSettings')
    expect(typeof settings.error.value).toBe('string')
  })

  it('invalidates and refreshes the shared settings state', async () => {
    fetchPublicSiteSettingsMock.mockResolvedValueOnce({ content: { allowComments: true } })
      .mockResolvedValueOnce({ content: { allowComments: false } })
    const settings = useSiteSettings()

    await settings.ensureLoaded()
    settings.invalidate()
    expect(settings.loaded.value).toBe(false)
    expect(settings.invalidated.value).toBe(true)

    await settings.refresh()
    expect(settings.settings.value.content.allowComments).toBe(false)
    expect(settings.invalidated.value).toBe(false)
  })

  it('deduplicates cross-tab storage notifications by change id', () => {
    const listener = vi.fn()
    const stop = onSiteSettingsChanged(listener)
    const message = JSON.stringify({ type: 'site-settings-changed', id: 'same-change', changedAt: Date.now() })

    window.dispatchEvent(new StorageEvent('storage', { key: 'euframe:site-settings-changed', newValue: message }))
    window.dispatchEvent(new StorageEvent('storage', { key: 'euframe:site-settings-changed', newValue: message }))

    expect(listener).toHaveBeenCalledTimes(1)
    stop()
  })

  it('returns an SSR-safe no-op subscription without a window', () => {
    vi.stubGlobal('window', undefined)
    expect(() => onSiteSettingsChanged(vi.fn())()).not.toThrow()
  })

  it('skips redundant normalization writes and watcher reruns on repeated useSiteSettings calls', async () => {
    const initial = useSiteSettings()
    const initialRaw = toRaw(initial.settings.value)

    const syncSettingsWatcher = vi.fn()
    const settingsWatcher = vi.fn()
    const siteWatcher = vi.fn()
    const modulesWatcher = vi.fn()
    const communityWatcher = vi.fn()
    const announcementWatcher = vi.fn()

    const stops = [
      watch(() => initial.settings.value, syncSettingsWatcher, { flush: 'sync' }),
      watch(() => initial.settings.value, settingsWatcher),
      watch(() => initial.site.value, siteWatcher, { flush: 'sync' }),
      watch(() => initial.modules.value, modulesWatcher, { flush: 'sync' }),
      watch(() => initial.community.value, communityWatcher, { flush: 'sync' }),
      watch(() => initial.announcement.value, announcementWatcher, { flush: 'sync' })
    ]

    try {
      for (let i = 0; i < 41; i++) {
        const consumer = useSiteSettings()
        expect(toRaw(consumer.settings.value)).toBe(initialRaw)
      }
      await nextTick()

      expect(toRaw(initial.settings.value)).toBe(initialRaw)
      expect(syncSettingsWatcher).toHaveBeenCalledTimes(0)
      expect(settingsWatcher).toHaveBeenCalledTimes(0)
      expect(siteWatcher).toHaveBeenCalledTimes(0)
      expect(modulesWatcher).toHaveBeenCalledTimes(0)
      expect(communityWatcher).toHaveBeenCalledTimes(0)
      expect(announcementWatcher).toHaveBeenCalledTimes(0)
    } finally {
      stops.forEach(stop => stop())
    }
  })

  it('normalizes partial or non-object useState payloads once and keeps subsequent calls read-only', async () => {
    useState<unknown>('site-settings').value = {
      site: { siteName: 'SSR Partial' },
      modules: { music: false },
      oauth: { qqEnabled: 'true' }
    }

    const first = useSiteSettings()
    const normalizedRaw = toRaw(first.settings.value)

    expect(first.settings.value.site.siteName).toBe('SSR Partial')
    expect(first.settings.value.modules.music).toBe(false)
    expect(first.settings.value.modules.video).toBe(true)
    expect(first.settings.value.oauth.qqEnabled).toBe(false)
    expect(first.settings.value.content.allowComments).toBe(false)

    const settingsWatcher = vi.fn()
    const siteWatcher = vi.fn()
    const stopSettings = watch(() => first.settings.value, settingsWatcher, { flush: 'sync' })
    const stopSite = watch(() => first.site.value, siteWatcher, { flush: 'sync' })

    try {
      for (let i = 0; i < 10; i++) {
        const consumer = useSiteSettings()
        expect(toRaw(consumer.settings.value)).toBe(normalizedRaw)
      }
      await nextTick()

      expect(settingsWatcher).toHaveBeenCalledTimes(0)
      expect(siteWatcher).toHaveBeenCalledTimes(0)
    } finally {
      stopSettings()
      stopSite()
    }

    // Malformed/null state must still normalize synchronously on the next call.
    useState<unknown>('site-settings').value = null
    const recovered = useSiteSettings()
    expect(recovered.settings.value.site.siteName).toBe('EUFrame')
    expect(recovered.settings.value.oauth.qqEnabled).toBe(false)
    expect(toRaw(recovered.settings.value)).not.toBe(normalizedRaw)
  })

  it('notifies downstream watchers exactly once per load or refresh and stays silent on subsequent setup calls', async () => {
    fetchPublicSiteSettingsMock
      .mockResolvedValueOnce({
        site: { siteName: 'Loaded Site' },
        modules: { video: false },
        community: { dailyPostLimit: 5 },
        announcement: { announcementEnabled: true, announcementText: 'Notice 1' }
      })
      .mockResolvedValueOnce({
        site: { siteName: 'Refreshed Site' },
        modules: { video: true },
        community: { dailyPostLimit: 10 },
        announcement: { announcementEnabled: true, announcementText: 'Notice 2' }
      })

    const consumer = useSiteSettings()
    const settingsWatcher = vi.fn()
    const siteWatcher = vi.fn()
    const modulesWatcher = vi.fn()
    const communityWatcher = vi.fn()
    const announcementWatcher = vi.fn()

    const stops = [
      watch(() => consumer.settings.value, settingsWatcher, { flush: 'sync' }),
      watch(() => consumer.site.value, siteWatcher, { flush: 'sync' }),
      watch(() => consumer.modules.value, modulesWatcher, { flush: 'sync' }),
      watch(() => consumer.community.value, communityWatcher, { flush: 'sync' }),
      watch(() => consumer.announcement.value, announcementWatcher, { flush: 'sync' })
    ]

    try {
      await consumer.load()
      const loadedRaw = toRaw(consumer.settings.value)
      expect(consumer.site.value.siteName).toBe('Loaded Site')
      expect(settingsWatcher).toHaveBeenCalledTimes(1)
      expect(siteWatcher).toHaveBeenCalledTimes(1)
      expect(modulesWatcher).toHaveBeenCalledTimes(1)
      expect(communityWatcher).toHaveBeenCalledTimes(1)
      expect(announcementWatcher).toHaveBeenCalledTimes(1)

      for (let i = 0; i < 10; i++) {
        expect(toRaw(useSiteSettings().settings.value)).toBe(loadedRaw)
      }
      await nextTick()
      expect(settingsWatcher).toHaveBeenCalledTimes(1)
      expect(siteWatcher).toHaveBeenCalledTimes(1)
      expect(modulesWatcher).toHaveBeenCalledTimes(1)
      expect(communityWatcher).toHaveBeenCalledTimes(1)
      expect(announcementWatcher).toHaveBeenCalledTimes(1)

      await consumer.refresh()
      const refreshedRaw = toRaw(consumer.settings.value)
      expect(refreshedRaw).not.toBe(loadedRaw)
      expect(consumer.site.value.siteName).toBe('Refreshed Site')
      expect(settingsWatcher).toHaveBeenCalledTimes(2)
      expect(siteWatcher).toHaveBeenCalledTimes(2)
      expect(modulesWatcher).toHaveBeenCalledTimes(2)
      expect(communityWatcher).toHaveBeenCalledTimes(2)
      expect(announcementWatcher).toHaveBeenCalledTimes(2)

      for (let i = 0; i < 10; i++) {
        expect(toRaw(useSiteSettings().settings.value)).toBe(refreshedRaw)
      }
      await nextTick()
      expect(settingsWatcher).toHaveBeenCalledTimes(2)
    } finally {
      stops.forEach(stop => stop())
    }
  })
})
