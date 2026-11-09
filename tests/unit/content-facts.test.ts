import { mount } from '@vue/test-utils'
import { contentFacts } from '../../app/features/content/presentation/content-facts'
import type { ContentArticleDetail, MediaSource } from '../../app/features/content/model/content-article'
import ContentFeatureFacts from '../../app/components/content/detail/ContentFeatureFacts.vue'

const source: MediaSource = { id: '1', url: '', mimeType: 'video/mp4', byteSize: 0, durationMs: null, width: null, height: null }
function article(content: ContentArticleDetail['content']): ContentArticleDetail {
  return { id: '1', type: content.kind, title: 'Work', taxonomy: [], content } as unknown as ContentArticleDetail
}
describe('structured content facts', () => {
  it('shows registered subtitle languages and formats without guessing unknown resolution', () => {
    const facts = contentFacts(article({ kind: 'VIDEO', episodes: [{ id: '1', title: '', position: 0, source, poster: null,
      subtitles: [{ id: '2', languageTag: 'zh-CN', label: 'Chinese', format: 'ASS', defaultSubtitle: true, source }] }] }))
    expect(facts).toContainEqual({ kind: 'languages', label: 'subtitles', values: ['zh-CN'] })
    expect(facts).toContainEqual({ kind: 'text', label: 'formats', value: 'MP4' })
    expect(facts.some(fact => fact.label === 'resolution')).toBe(false)
  })
  it('uses native album, release and lyric fields; MIME types alone do not claim mastering quality', () => {
    const facts = contentFacts(article({ kind: 'MUSIC', albumTitle: 'Album', albumArtist: '', releaseDate: '2026-11-01', tracks: [{
      id: '1', title: '', artist: '', discNumber: 1, trackNumber: 1, position: 0, source: { ...source, mimeType: 'audio/flac' }, cover: null,
      lyrics: [{ id: '1', languageTag: 'en', format: 'PLAIN', contentText: 'Lyrics', source: null, offsetMs: 0, defaultLyrics: true }]
    }] }))
    expect(facts).toEqual([{ kind: 'text', label: 'album', value: 'Album' }, { kind: 'text', label: 'releaseDate', value: '2026-11-01' },
      { kind: 'text', label: 'formats', value: 'FLAC' }, { kind: 'count', label: 'lyricsTracks', value: 1 }])
  })
  it('shows game facts when present and leaves no wrapper for an empty list', () => {
    const empty = contentFacts(article({ kind: 'GAME', developer: '', engine: '', releaseDate: null, releases: [] }))
    expect(empty).toEqual([])
    const wrapper = mount(ContentFeatureFacts, { props: { facts: empty }, global: { stubs: { UIcon: true } } })
    expect(wrapper.find('[data-testid^="content-fact-"]').exists()).toBe(false)
    const facts = contentFacts(article({ kind: 'GAME', developer: 'Studio', engine: 'Godot', releaseDate: '2026-11-01', releases: [] }))
    expect(facts).toContainEqual({ kind: 'text', label: 'engine', value: 'Godot' })
  })
})
