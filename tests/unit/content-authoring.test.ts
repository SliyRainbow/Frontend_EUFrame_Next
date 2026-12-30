import { nextTick } from 'vue'
import { ApiError } from '../../app/services/http'
import {
  mapEditableArticle
} from '../../app/features/content/api/authoring'
import {
  cloneContentDraft,
  createContentDraft,
  createGameDownloadLink,
  createGamePackage,
  createGalleryImage,
  createMusicTrack,
  createVideoEpisode,
  isContentDraftDirty,
  serializeContentDraft,
  snapshotContentDraft,
  validateContentDraft
} from '../../app/features/content/model/draft'
import { withLoadedBody } from '../../app/features/content/model/literatureDraft'
import { ContentDraftValidationError, ContentEditorRefreshError, useContentEditor } from '../../app/composables/content/useContentEditor'

describe('content authoring draft payloads', () => {
  it('serializes a VIDEO create payload without converting large IDs to Number', () => {
    const draft = createContentDraft('VIDEO')
    draft.title = 'Long form video'
    draft.coverAssetId = '9223372036854775806'
    const episode = createVideoEpisode()
    episode.title = 'Episode one'
    episode.videoAssetId = '9223372036854775805'
    episode.posterAssetId = '9223372036854775804'
    draft.video.episodes.push(episode)

    const payload = serializeContentDraft(draft, 'DRAFT')

    expect(payload).toMatchObject({
      type: 'VIDEO',
      status: 'DRAFT',
      coverAssetId: '9223372036854775806',
      video: {
        episodes: [{
          title: 'Episode one',
          position: 0,
          videoAssetId: '9223372036854775805',
          posterAssetId: '9223372036854775804',

        }]
      }
    })
    expect(typeof payload.video?.episodes[0]?.videoAssetId).toBe('string')
    expect(payload.video?.episodes[0]).not.toHaveProperty('preview')
    expect(payload.music).toBeUndefined()
  })

  it('serializes selected taxonomy term ids as de-duplicated strings', () => {
    const draft = createContentDraft('VIDEO')
    draft.title = 'Categorised video'
    draft.taxonomyTermIds = ['10', '11', '10', '', ' ']

    const payload = serializeContentDraft(draft, 'DRAFT')

    expect(payload.taxonomyTermIds).toEqual(['10', '11'])
    expect(payload.taxonomyTermIds.every(id => typeof id === 'string')).toBe(true)
  })

  it('serializes a MUSIC submit payload with stable track ordering', () => {
    const draft = createContentDraft('MUSIC')
    draft.title = 'Night sessions'
    draft.music.albumTitle = 'Night sessions'
    draft.music.albumArtist = 'EUFrame Trio'
    draft.music.releaseDate = '2026-08-06'
    const track = createMusicTrack()
    track.title = 'Opening'
    track.artist = 'EUFrame Trio'
    track.audioAssetId = '9007199254740993'
    track.coverAssetId = '9007199254740995'
    draft.music.tracks.push(track)

    const payload = serializeContentDraft(draft, 'PUBLISHED')

    expect(payload).toMatchObject({
      type: 'MUSIC',
      status: 'PUBLISHED',
      music: {
        albumTitle: 'Night sessions',
        albumArtist: 'EUFrame Trio',
        releaseDate: '2026-08-06',
        tracks: [{
          title: 'Opening',
          discNumber: 1,
          trackNumber: 1,
          position: 0,
          audioAssetId: '9007199254740993',
          coverAssetId: '9007199254740995'
        }]
      }
    })
    expect(payload.video).toBeUndefined()
  })

  it('validates title, media IDs, submit collections, and duplicate disc/track numbers', () => {
    const video = createContentDraft('VIDEO')
    expect(validateContentDraft(video, 'submit').issues.map(issue => issue.path)).toEqual(expect.arrayContaining(['title', 'video.episodes']))

    video.title = 'Draft title'
    const episode = createVideoEpisode()
    episode.title = 'Episode'
    episode.videoAssetId = 'not-a-number'
    video.video.episodes.push(episode)
    expect(validateContentDraft(video, 'draft').issues).toContainEqual({ path: 'video.episodes.0.videoAssetId', code: 'invalid' })

    const music = createContentDraft('MUSIC')
    music.title = 'Release'
    const first = createMusicTrack(0)
    first.title = 'One'
    first.audioAssetId = '1'
    const second = createMusicTrack(1)
    second.title = 'Two'
    second.audioAssetId = '2'
    second.trackNumber = 1
    music.music.tracks.push(first, second)
    expect(validateContentDraft(music).issues).toContainEqual({ path: 'music.tracks.1.trackNumber', code: 'duplicate' })
  })
})

describe('useContentEditor conflicts', () => {
  it('keeps one idempotency key for a retried create operation', async () => {
    const draft = createContentDraft('VIDEO')
    draft.title = 'Retry draft'
    const episode = createVideoEpisode()
    episode.title = 'Episode'
    episode.videoAssetId = '101'
    draft.video.episodes.push(episode)
    const keys: string[] = []
    const createArticle = vi.fn(async (_payload, key: string) => {
      keys.push(key)
      if (keys.length === 1) throw new Error('offline')
      return { articleId: '9007199254740993', version: 0, replayed: true }
    })
    const saved = structuredClone(draft)
    saved.id = '9007199254740993'
    saved.video.episodes[0]!.episodeId = '9007199254740994'
    const editor = useContentEditor({
      initialDraft: draft, createArticle, fetchArticle: vi.fn(async () => saved),
      uuidFactory: () => 'stable-operation-key'
    })

    await expect(editor.save()).rejects.toThrow('offline')
    await editor.save()

    expect(keys).toEqual(['stable-operation-key', 'stable-operation-key'])
    expect(editor.draft.value.id).toBe('9007199254740993')
    expect(editor.draft.value).toMatchObject({ video: { episodes: [{ episodeId: '9007199254740994' }] } })
  })

  it('does not raise the reload prompt while the saved copy is being fetched back', async () => {
    const draft = createContentDraft('GALLERY')
    draft.id = '42'
    draft.title = 'Saved gallery'
    let finishFetch!: () => void
    const saved = structuredClone(draft)
    const fetchArticle = vi.fn(() => new Promise<typeof saved>((resolve) => { finishFetch = () => resolve(saved) }))
    const editor = useContentEditor({
      initialDraft: draft, updateArticle: vi.fn(async () => ({ articleId: '42', version: 1, replayed: false })), fetchArticle
    })

    const saving = editor.save()
    await vi.waitFor(() => expect(fetchArticle).toHaveBeenCalled())
    // 保存已成功、正在取回服务端副本：这时不能出现「需要重新载入」
    expect(editor.needsReload.value).toBe(false)
    finishFetch()
    await saving
    expect(editor.needsReload.value).toBe(false)
  })

  it('exposes a 409 conflict and reloads the latest server draft without overwriting silently', async () => {
    const draft = createContentDraft('VIDEO')
    draft.id = '42'
    draft.version = 3
    draft.title = 'Local title'
    const episode = createVideoEpisode()
    episode.title = 'Episode'
    episode.videoAssetId = '101'
    draft.video.episodes.push(episode)
    const latest = structuredClone(draft)
    latest.version = 4
    latest.title = 'Server title'
    const updateArticle = vi.fn(async () => { throw new ApiError(409, 'conflict') })
    const fetchArticle = vi.fn(async () => latest)
    const editor = useContentEditor({ initialDraft: draft, updateArticle, fetchArticle })

    await expect(editor.save()).rejects.toMatchObject({ status: 409 })
    expect(editor.conflict.value).toEqual({ articleId: '42', localVersion: 3 })
    expect(editor.draft.value.title).toBe('Local title')

    await editor.reload()
    expect(editor.draft.value.title).toBe('Server title')
    expect(editor.version.value).toBe(4)
    expect(editor.conflict.value).toBeNull()
    expect(editor.dirty.value).toBe(false)
  })
})

describe('content composition identity', () => {
  const base = {
    id: '42', status: 'DRAFT' as const, visibility: 'PRIVATE' as const, rating: 'GENERAL' as const,
    version: 3, title: 'Work', summary: '', bodyHtml: '', tags: [], taxonomy: [], cover: null
  }

  /** 编辑器载入的是 { article, rejectionReason, revision }；这些用例只关心作品本身 */
  function editable(article: Parameters<typeof mapEditableArticle>[0]['article']) {
    return { article, rejectionReason: null, revision: null }
  }

  it('maps a novel: chapter bodies held by a revision count as loaded, other chapters load on demand', () => {
    const draft = mapEditableArticle(editable({
      ...base, type: 'LITERATURE', bodyHtml: '<p>简介</p>',
      content: { kind: 'LITERATURE', chapters: [
        { id: '12', title: '第二章', position: 1, wordCount: 2, publishedAt: null, bodyHtml: '<p>改过</p>' },
        { id: '11', title: '第一章', position: 0, wordCount: 5, publishedAt: '2026-09-01T00:00:00Z' },
        { id: null, title: '第三章', position: 2, wordCount: 1, publishedAt: null, bodyHtml: '<p>新</p>' }
      ] }
    }))

    if (draft.type !== 'LITERATURE') throw new Error('Expected literature')
    expect(draft.literature.chapters.map(chapter => [chapter.chapterId, chapter.title, chapter.bodyHtml])).toEqual([
      ['11', '第一章', null], ['12', '第二章', '<p>改过</p>'], ['', '第三章', '<p>新</p>']
    ])
    // 没改过的章节不回传正文，服务端沿用它现在的（修订稿里改过的那一版也照样保留）
    const payload = serializeContentDraft(draft, 'DRAFT')
    expect(payload.literature?.chapters).toEqual([
      { chapterId: '11', title: '第一章' }, { chapterId: '12', title: '第二章' }, { title: '第三章', bodyHtml: '<p>新</p>' }
    ])
    expect(payload).not.toHaveProperty('video')
  })

  it('carries the review state: the rejection reason of the work and the state of its revision', () => {
    const revision = { status: 'REJECTED' as const, rejectionReason: '第二章还要改', submittedAt: null, updatedAt: '2026-09-27T00:00:00Z' }
    const draft = mapEditableArticle({
      article: { ...base, status: 'PUBLISHED', type: 'LITERATURE', content: { kind: 'LITERATURE', chapters: [] } },
      rejectionReason: null,
      revision
    })

    expect(draft.status).toBe('PUBLISHED')
    expect(draft.review).toEqual({ rejectionReason: null, revision })
  })

  it('round-trips subtitle identity from the edit projection to the update request', () => {
    const draft = mapEditableArticle(editable({
      ...base, type: 'VIDEO',
      content: { kind: 'VIDEO', episodes: [{
        id: '9007199254740993', title: 'Episode', position: 0,
        source: { id: '101' }, poster: null,
        subtitles: [{
          id: '9007199254740995', languageTag: 'zh-CN', label: null, format: 'VTT',
          defaultSubtitle: true, position: 0, source: { id: '102' }
        }]
      }] }
    }))
    expect(serializeContentDraft(draft, 'DRAFT').video?.episodes[0]?.subtitles[0])
      .toMatchObject({ subtitleId: '9007199254740995', assetId: '102' })
  })

  it('round-trips lyric identity and keeps newly added versions ID-less', () => {
    const draft = mapEditableArticle(editable({
      ...base, type: 'MUSIC',
      content: { kind: 'MUSIC', albumTitle: null, albumArtist: null, releaseDate: null, tracks: [{
        id: '9007199254740993', title: 'Track', artist: '', discNumber: 1, trackNumber: 1,
        position: 0, source: { id: '101' }, cover: null, lyrics: [{
          id: '9007199254740995', languageTag: 'zh-CN', format: 'LRC',
          contentText: '[00:00]词', source: null, offsetMs: 0, defaultLyrics: true
        }]
      }] }
    }))
    expect(draft.type).toBe('MUSIC')
    if (draft.type !== 'MUSIC') throw new Error('Expected music')
    draft.music.tracks[0]!.lyrics.push({
      languageTag: 'en', format: 'PLAIN', contentText: 'Words', sourceAssetId: '',
      offsetMs: 0, defaultLyrics: true
    })
    const lyrics = serializeContentDraft(draft, 'DRAFT').music?.tracks[0]?.lyrics
    expect(lyrics?.[0]?.lyricsId).toBe('9007199254740995')
    expect(lyrics?.[1]).not.toHaveProperty('lyricsId')
  })

  function videoDraft() {
    const draft = createContentDraft('VIDEO')
    draft.title = 'Work'
    const episode = createVideoEpisode()
    episode.title = 'Episode'
    episode.videoAssetId = '101'
    draft.video.episodes.push(episode)
    return draft
  }

  it('uses generated child IDs on the next save and uses the server publication status', async () => {
    const draft = videoDraft()
    const latest = structuredClone(draft)
    latest.id = '42'
    latest.status = 'PUBLISHED'
    latest.video.episodes[0]!.episodeId = '71'
    const createArticle = vi.fn(async () => ({ articleId: '42', version: 0, replayed: false }))
    const updateArticle = vi.fn(async () => ({ articleId: '42', version: 1, replayed: false }))
    const fetchArticle = vi.fn(async () => structuredClone(latest))
    const editor = useContentEditor({ initialDraft: draft, createArticle, updateArticle, fetchArticle })
    await editor.submit()
    expect(editor.draft.value.status).toBe('PUBLISHED')
    expect(editor.dirty.value).toBe(false)
    latest.version = 1
    latest.status = 'DRAFT'
    await editor.save()
    expect(createArticle).toHaveBeenCalledTimes(1)
    expect(updateArticle).toHaveBeenCalledWith('42', expect.objectContaining({
      video: { episodes: [expect.objectContaining({ episodeId: '71' })] }
    }), 0, expect.any(Object))
  })

  it('blocks a second write after commit if identity refresh fails, until a successful reload', async () => {
    const draft = videoDraft()
    const createArticle = vi.fn(async () => ({ articleId: '42', version: 0, replayed: false }))
    const updateArticle = vi.fn()
    const fetchArticle = vi.fn().mockRejectedValueOnce(new Error('offline'))
    const editor = useContentEditor({ initialDraft: draft, createArticle, updateArticle, fetchArticle })
    await expect(editor.save()).rejects.toBeInstanceOf(ContentEditorRefreshError)
    expect(editor.draft.value.id).toBe('42')
    expect(editor.needsReload.value).toBe(true)
    await expect(editor.save()).rejects.toBeInstanceOf(ContentEditorRefreshError)
    expect(createArticle).toHaveBeenCalledTimes(1)
    expect(updateArticle).not.toHaveBeenCalled()
    const latest = structuredClone(draft)
    latest.id = '42'
    latest.video.episodes[0]!.episodeId = '71'
    fetchArticle.mockResolvedValueOnce(latest)
    await editor.reload()
    expect(editor.needsReload.value).toBe(false)
    expect(editor.dirty.value).toBe(false)
  })

  it('preserves local changes made while saving by reconciling id and version without forcing reload', async () => {
    const draft = videoDraft()
    let finish!: () => void
    const pending = new Promise<void>((resolve) => { finish = resolve })
    const createArticle = vi.fn(async () => {
      await pending
      return { articleId: '42', version: 0, replayed: false }
    })
    const latest = { ...structuredClone(draft), id: '42', version: 0 }
    latest.video.episodes[0]!.episodeId = '71'
    const editor = useContentEditor({
      initialDraft: draft,
      autosave: false,
      createArticle,
      fetchArticle: vi.fn(async () => latest)
    })
    const saving = editor.save()
    editor.draft.value.title = 'Local newer title'
    finish()
    await expect(saving).resolves.toEqual({ articleId: '42', version: 0, replayed: false })
    expect(editor.draft.value.title).toBe('Local newer title')
    expect(editor.draft.value.id).toBe('42')
    expect(editor.draft.value.version).toBe(0)
    expect(editor.draft.value).toMatchObject({ video: { episodes: [{ episodeId: '71' }] } })
    expect(editor.needsReload.value).toBe(false)
    expect(editor.dirty.value).toBe(true)
    expect(editor.lastSavedAt.value).not.toBeNull()
  })
})

describe('useContentEditor autosave and local draft recovery', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  afterEach(() => {
    window.localStorage.clear()
  })

  it('debounces background autosave for dirty, draft-valid work and updates lastSavedAt and autosaveState', async () => {
    vi.useFakeTimers()
    const draft = createContentDraft('GALLERY')
    draft.id = '55'
    draft.version = 2
    draft.title = 'Initial title'
    const updateArticle = vi.fn(async () => ({ articleId: '55', version: 3, replayed: false }))
    const fetchArticle = vi.fn(async () => {
      const next = structuredClone(draft)
      next.version = 3
      next.title = 'Autosaved title'
      return next
    })
    const editor = useContentEditor({
      initialDraft: draft,
      autosaveDelayMs: 1500,
      localBackupDelayMs: 200,
      storageScope: 'user-1',
      updateArticle,
      fetchArticle
    })

    editor.draft.value.title = 'Autosaved title'
    await vi.advanceTimersByTimeAsync(250)
    // Local backup written before server autosave fires
    expect(window.localStorage.getItem('euframe:creator-draft:v1:user-1:article:55')).toContain('Autosaved title')
    expect(updateArticle).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(1300)
    expect(updateArticle).toHaveBeenCalledTimes(1)
    expect(editor.dirty.value).toBe(false)
    expect(editor.version.value).toBe(3)
    expect(editor.autosaveState.value).toBe('saved')
    expect(editor.lastSavedAt.value).toMatch(/^\d{4}-\d{2}-\d{2}T/)
    // Server save clears the local backup
    expect(window.localStorage.getItem('euframe:creator-draft:v1:user-1:article:55')).toBeNull()
  })

  it('skips background autosave for IN_REVIEW articles, IN_REVIEW revisions, and invalid drafts', async () => {
    vi.useFakeTimers()
    const updateArticle = vi.fn(async () => ({ articleId: '60', version: 2, replayed: false }))
    const fetchArticle = vi.fn()

    const inReviewDraft = createContentDraft('GALLERY')
    inReviewDraft.id = '60'
    inReviewDraft.status = 'IN_REVIEW'
    inReviewDraft.title = 'Under review'
    const editor1 = useContentEditor({
      initialDraft: inReviewDraft,
      autosaveDelayMs: 500,
      storageScope: 'user-1',
      updateArticle,
      fetchArticle
    })
    editor1.draft.value.title = 'Edited while in review'
    await vi.advanceTimersByTimeAsync(1000)
    expect(updateArticle).not.toHaveBeenCalled()

    const revisionInReviewDraft = createContentDraft('GALLERY')
    revisionInReviewDraft.id = '61'
    revisionInReviewDraft.status = 'PUBLISHED'
    revisionInReviewDraft.title = 'Published work'
    revisionInReviewDraft.review = {
      rejectionReason: null,
      revision: { status: 'IN_REVIEW', rejectionReason: null, submittedAt: '2026-10-01T00:00:00Z', updatedAt: '2026-10-01T00:00:00Z' }
    }
    const editor2 = useContentEditor({
      initialDraft: revisionInReviewDraft,
      autosaveDelayMs: 500,
      storageScope: 'user-1',
      updateArticle,
      fetchArticle
    })
    editor2.draft.value.title = 'Edited revision while in review'
    await vi.advanceTimersByTimeAsync(1000)
    expect(updateArticle).not.toHaveBeenCalled()

    const invalidDraft = createContentDraft('GALLERY')
    invalidDraft.id = '62'
    invalidDraft.title = 'Valid initially'
    const editor3 = useContentEditor({
      initialDraft: invalidDraft,
      autosaveDelayMs: 500,
      storageScope: 'user-1',
      updateArticle,
      fetchArticle
    })
    editor3.draft.value.title = ''
    await vi.advanceTimersByTimeAsync(1000)
    expect(updateArticle).not.toHaveBeenCalled()
    expect(editor3.validationIssues.value).toEqual([])
  })

  it('scopes local backups by user and target, restores and discards recovery drafts, and migrates new:<type> on create', async () => {
    const initial = createContentDraft('GALLERY')
    initial.title = 'Crash draft'
    const key = 'euframe:creator-draft:v1:user-a:new:GALLERY'
    window.localStorage.setItem(key, JSON.stringify({
      draft: initial,
      savedAt: '2026-10-02T08:30:00.000Z',
      baseVersion: 0
    }))

    // Different user scope must not see user-a's backup
    const otherUserEditor = useContentEditor({
      initialDraft: createContentDraft('GALLERY'),
      autosave: false,
      storageScope: 'user-b'
    })
    expect(otherUserEditor.recoverableDraft.value).toBeNull()

    // Same user sees recoverableDraft and can restore it
    const createArticle = vi.fn(async () => ({ articleId: '99', version: 0, replayed: false }))
    const fetchArticle = vi.fn(async () => {
      const saved = createContentDraft('GALLERY')
      saved.id = '99'
      saved.title = 'Crash draft'
      return saved
    })
    const editor = useContentEditor({
      initialDraft: createContentDraft('GALLERY'),
      autosave: false,
      storageScope: 'user-a',
      createArticle,
      fetchArticle
    })
    expect(editor.recoverableDraft.value?.draft.title).toBe('Crash draft')

    editor.restoreRecoveryDraft()
    expect(editor.recoverableDraft.value).toBeNull()
    expect(editor.draft.value.title).toBe('Crash draft')
    expect(editor.dirty.value).toBe(true)

    // Saving creates article 99 and clears the new:GALLERY backup key
    await editor.save()
    expect(editor.draft.value.id).toBe('99')
    expect(window.localStorage.getItem(key)).toBeNull()

    // Discard removes backup without altering current draft
    window.localStorage.setItem('euframe:creator-draft:v1:user-a:article:99', JSON.stringify({
      draft: { ...initial, id: '99', title: 'Stale backup' },
      savedAt: '2026-10-02T09:00:00.000Z',
      baseVersion: 0
    }))
    const editorReloaded = useContentEditor({
      initialDraft: { ...createContentDraft('GALLERY'), id: '99', title: 'Server version' },
      autosave: false,
      storageScope: 'user-a'
    })
    expect(editorReloaded.recoverableDraft.value?.draft.title).toBe('Stale backup')
    editorReloaded.discardRecoveryDraft()
    expect(editorReloaded.recoverableDraft.value).toBeNull()
    expect(editorReloaded.draft.value.title).toBe('Server version')
    expect(window.localStorage.getItem('euframe:creator-draft:v1:user-a:article:99')).toBeNull()
  })

  it('degrades gracefully when localStorage throws quota or security errors', async () => {
    const getSpy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('SecurityError') })
    const setSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('QuotaExceededError') })
    const removeSpy = vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw new Error('SecurityError') })
    try {
      const editor = useContentEditor({
        initialDraft: createContentDraft('GALLERY'),
        autosave: false,
        storageScope: 'user-1'
      })
      expect(editor.recoverableDraft.value).toBeNull()
      editor.draft.value.title = 'Still editable'
      expect(() => editor.flushLocalBackup()).not.toThrow()
      expect(() => editor.discardRecoveryDraft()).not.toThrow()
    } finally {
      getSpy.mockRestore()
      setSpy.mockRestore()
      removeSpy.mockRestore()
    }
  })

  it('matches snapshotContentDraft semantics in isContentDraftDirty across all draft types', () => {
    const assertParity = (current: ReturnType<typeof createContentDraft>, baseline: ReturnType<typeof createContentDraft>, expectedDirty: boolean) => {
      const snapshotDirty = snapshotContentDraft(current) !== snapshotContentDraft(baseline)
      expect(snapshotDirty).toBe(expectedDirty)
      expect(isContentDraftDirty(current, baseline)).toBe(expectedDirty)
    }

    // VIDEO
    const videoBase = createContentDraft('VIDEO')
    videoBase.title = 'Video'
    videoBase.video.episodes.push({ ...createVideoEpisode(), title: 'Ep 1', videoAssetId: '101' })
    const videoCurr = cloneContentDraft(videoBase)
    assertParity(videoCurr, videoBase, false)
    videoCurr.review = { rejectionReason: 'Needs polish', revision: null }
    assertParity(videoCurr, videoBase, false)
    videoCurr.video.episodes[0]!.title = 'Ep 1 edited'
    assertParity(videoCurr, videoBase, true)
    videoCurr.video.episodes[0]!.title = 'Ep 1'
    assertParity(videoCurr, videoBase, false)

    // MUSIC
    const musicBase = createContentDraft('MUSIC')
    musicBase.music.tracks.push({
      ...createMusicTrack(0),
      title: 'Track 1',
      audioAssetId: '201',
      lyrics: [{ languageTag: 'en', format: 'PLAIN', contentText: 'la', sourceAssetId: '', offsetMs: 0, defaultLyrics: true }]
    })
    const musicCurr = cloneContentDraft(musicBase)
    assertParity(musicCurr, musicBase, false)
    musicCurr.music.tracks[0]!.lyrics[0]!.offsetMs = 250
    assertParity(musicCurr, musicBase, true)
    musicCurr.music.tracks[0]!.lyrics[0]!.offsetMs = 0
    assertParity(musicCurr, musicBase, false)

    // GALLERY
    const galleryBase = createContentDraft('GALLERY')
    galleryBase.gallery.images.push(createGalleryImage('301'))
    const galleryCurr = cloneContentDraft(galleryBase)
    assertParity(galleryCurr, galleryBase, false)
    galleryCurr.gallery.layout = 'GRID'
    assertParity(galleryCurr, galleryBase, true)
    galleryCurr.gallery.layout = 'MASONRY'
    assertParity(galleryCurr, galleryBase, false)

    // GAME
    const gameBase = createContentDraft('GAME')
    gameBase.game.releases[0]!.packages.push(createGamePackage('401'))
    gameBase.game.releases[0]!.links.push(createGameDownloadLink())
    const gameCurr = cloneContentDraft(gameBase)
    assertParity(gameCurr, gameBase, false)
    gameCurr.game.releases[0]!.links[0]!.url = 'https://pan.baidu.com/s/1'
    assertParity(gameCurr, gameBase, true)
    gameCurr.game.releases[0]!.links[0]!.url = ''
    assertParity(gameCurr, gameBase, false)

    // LITERATURE: opened chapter without edits counts as clean
    const litBase = createContentDraft('LITERATURE', { firstChapterTitle: 'Ch 1' })
    litBase.literature.chapters[0] = {
      key: 'chapter:1', chapterId: '1', title: 'Ch 1', bodyHtml: null, savedBodyHtml: null, wordCount: 5, publishedAt: null
    }
    const litCurr = cloneContentDraft(litBase)
    litCurr.literature.chapters[0] = withLoadedBody(litCurr.literature.chapters[0]!, '<p>Original</p>')
    assertParity(litCurr, litBase, false)
    litCurr.literature.chapters[0] = { ...litCurr.literature.chapters[0]!, bodyHtml: '<p>Edited</p>' }
    assertParity(litCurr, litBase, true)
    litCurr.literature.chapters[0] = { ...litCurr.literature.chapters[0]!, bodyHtml: '<p>Original</p>' }
    assertParity(litCurr, litBase, false)
  })

  it('clears validationIssues and ContentDraftValidationError lazily on the next draft edit and re-arms on subsequent failures', async () => {
    const editor = useContentEditor({
      initialDraft: createContentDraft('GALLERY'),
      autosave: false,
      storageScope: 'user-1',
      createArticle: vi.fn()
    })

    await expect(editor.save()).rejects.toBeInstanceOf(ContentDraftValidationError)
    expect(editor.validationIssues.value.length).toBeGreaterThan(0)
    expect(editor.error.value).toBeInstanceOf(ContentDraftValidationError)

    editor.draft.value.title = 'Valid title'
    await nextTick()
    expect(editor.validationIssues.value).toEqual([])
    expect(editor.error.value).toBeNull()

    editor.draft.value.title = ''
    await expect(editor.save()).rejects.toBeInstanceOf(ContentDraftValidationError)
    expect(editor.validationIssues.value.length).toBeGreaterThan(0)
    expect(editor.error.value).toBeInstanceOf(ContentDraftValidationError)

    editor.draft.value.title = 'Fixed again'
    await nextTick()
    expect(editor.validationIssues.value).toEqual([])
    expect(editor.error.value).toBeNull()
  })
})
