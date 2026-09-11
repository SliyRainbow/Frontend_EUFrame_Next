import { ApiError } from '../../app/services/http'
import {
  fetchMyContentArticles
} from '../../app/features/content/api/content-authoring'
import {
  createContentDraft,
  createMusicTrack,
  createVideoEpisode,
  serializeContentDraft,
  validateContentDraft
} from '../../app/features/content/model/content-draft'
import { useContentEditor } from '../../app/composables/content/useContentEditor'

describe('content authoring API', () => {
  it('loads private creator items with real workflow statuses and string IDs', async () => {
    const fetcher = vi.fn().mockResolvedValue({
      code: 200,
      data: {
        content: [{
          id: '9007199254740993',
          authorId: '9007199254740994',
          title: 'Draft',
          summary: null,
          coverUrl: null,
          type: 'VIDEO',
          status: 'DRAFT',
          rating: 'GENERAL',
          tags: [],
          viewCount: 0,
          likeCount: 0,
          createdAt: '2026-08-06T00:00:00Z',
          updatedAt: '2026-08-06T00:00:00Z'
        }],
        totalElements: 1,
        totalPages: 1,
        page: 0,
        size: 20,
        first: true,
        last: true,
        empty: false,
        numberOfElements: 1
      }
    })

    const page = await fetchMyContentArticles({}, { fetcher })

    expect(page.content[0]).toMatchObject({
      id: '9007199254740993',
      authorId: '9007199254740994',
      status: 'DRAFT'
    })
    expect(fetcher).toHaveBeenCalledWith(
      '/api/content/authors/me/articles',
      expect.objectContaining({ credentials: 'include' })
    )
  })
})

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
          preview: true
        }]
      }
    })
    expect(typeof payload.video?.episodes[0]?.videoAssetId).toBe('string')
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
    const editor = useContentEditor({ initialDraft: draft, createArticle, uuidFactory: () => 'stable-operation-key' })

    await expect(editor.save()).rejects.toThrow('offline')
    await editor.save()

    expect(keys).toEqual(['stable-operation-key', 'stable-operation-key'])
    expect(editor.draft.value.id).toBe('9007199254740993')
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

    await expect(editor.save()).rejects.toMatchObject({ code: 409 })
    expect(editor.conflict.value).toEqual({ articleId: '42', localVersion: 3 })
    expect(editor.draft.value.title).toBe('Local title')

    await editor.reload()
    expect(editor.draft.value.title).toBe('Server title')
    expect(editor.version.value).toBe(4)
    expect(editor.conflict.value).toBeNull()
    expect(editor.dirty.value).toBe(false)
  })
})
