import { ApiError } from '../../app/services/http'
import {
  mapEditableArticle
} from '../../app/features/content/api/content-authoring'
import {
  createContentDraft,
  createMusicTrack,
  createVideoEpisode,
  serializeContentDraft,
  validateContentDraft
} from '../../app/features/content/model/content-draft'
import { ContentEditorRefreshError, useContentEditor } from '../../app/composables/content/useContentEditor'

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

  it('preserves local changes made while saving instead of replacing them with the server response', async () => {
    const draft = videoDraft()
    let finish!: () => void
    const pending = new Promise<void>((resolve) => { finish = resolve })
    const createArticle = vi.fn(async () => {
      await pending
      return { articleId: '42', version: 0, replayed: false }
    })
    const latest = { ...structuredClone(draft), id: '42' }
    const editor = useContentEditor({
      initialDraft: draft, createArticle, fetchArticle: vi.fn(async () => latest)
    })
    const saving = editor.save()
    editor.draft.value.title = 'Local newer title'
    finish()
    await expect(saving).rejects.toBeInstanceOf(ContentEditorRefreshError)
    expect(editor.draft.value.title).toBe('Local newer title')
    expect(editor.needsReload.value).toBe(true)
    expect(editor.dirty.value).toBe(true)
  })
})
