import { getCurrentScope, onScopeDispose, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { useI18n } from '#imports'
import { escapeHtml } from '../../utils/htmlEscape'
import { loadSubtitleBlobUrl, MediaFileLoadError } from '../../features/media/api/files'
import type { VideoPlayerSubtitle } from '../../features/content/model/videoDetail'
import type { ArtplayerInstance } from './videoPlayerTypes'
import { useRequestScope } from '../ui/useRequestScope'

/** Owns the active subtitle blob, selection ordering and its view/session lifetime. */
export function useVideoSubtitles(identity: MaybeRefOrGetter<string>, player: () => ArtplayerInstance | null) {
  const { t } = useI18n()
  const requests = useRequestScope(identity)
  let activeUrl: string | null = null
  let switching: Promise<unknown> = Promise.resolve()
  let selectionSource: string | null = null
  let selected: VideoPlayerSubtitle | null | undefined

  function clear() {
    requests.invalidate()
    const art = player()
    if (art?.subtitle) art.subtitle.show = false
    if (activeUrl) URL.revokeObjectURL(activeUrl)
    activeUrl = null
  }

  async function select(subtitle: VideoPlayerSubtitle, name?: string) {
    selected = subtitle
    clear()
    const request = requests.begin()
    const art = player()
    let url: string | null = null
    try {
      url = await loadSubtitleBlobUrl(subtitle.url, { signal: request.signal })
      const loadedUrl = url
      // Artplayer's own blob parsing has no AbortSignal. Serialize it and recheck ownership
      // on both sides so an older selection cannot finish after the current one.
      const change = switching.catch(() => undefined).then(async () => {
        if (!request.current() || player() !== art || !art?.subtitle) return
        await art.subtitle.switch(loadedUrl, { url: loadedUrl, type: subtitle.type, encoding: 'utf-8', escape: true, ...(name ? { name } : {}) })
        if (!request.current() || player() !== art) {
          art.subtitle.show = false
          return
        }
        art.subtitle.show = true
        activeUrl = loadedUrl
        url = null
      })
      switching = change
      await change
    } catch (failure) {
      if (request.current() && art && player() === art) {
        art.notice.show = t(failure instanceof MediaFileLoadError && failure.reason === 'too-large'
          ? 'video.detail.subtitles.tooLarge'
          : 'video.detail.subtitles.loadFailed')
      }
    } finally {
      if (url) URL.revokeObjectURL(url)
      request.finish()
    }
  }

  function apply(subtitles: VideoPlayerSubtitle[], sourceUrl: string) {
    // Focus/session revalidation must retain the chosen language or explicit off state,
    // while clear() still discards the old authorized blob immediately.
    if (sourceUrl !== selectionSource) {
      selectionSource = sourceUrl
      selected = undefined
    }
    const art = player()
    if (!art?.subtitle || !art.setting) return
    const first = subtitles[0]
    if (!first) {
      selected = undefined
      clear()
      if (art.setting.find('subtitle')) art.setting.remove('subtitle')
      return
    }
    const owner = toValue(identity)
    const labels = subtitles.map(subtitle => escapeHtml(subtitle.label))
    const selectedIndex = selected === null
      ? -1
      : Math.max(0,
          subtitles.findIndex(subtitle => subtitle.url === selected?.url && subtitle.type === selected?.type))
    art.setting.update({
      name: 'subtitle', html: t('video.detail.subtitles.label'),
      tooltip: labels[selectedIndex] ?? t('video.detail.subtitles.off'), width: 240,
      selector: [
        { html: t('video.detail.subtitles.off'), subtitleIndex: -1, default: selectedIndex === -1 },
        ...labels.map((html, index) => ({ html, subtitleIndex: index, default: index === selectedIndex }))
      ],
      onSelect(item: { html: string, subtitleIndex: number }) {
        if (owner !== toValue(identity) || art !== player()) return item.html
        const chosen = subtitles[item.subtitleIndex]
        if (chosen) void select(chosen, labels[item.subtitleIndex])
        else {
          selected = null
          clear()
        }
        return item.html
      }
    })
    const chosen = subtitles[selectedIndex]
    if (chosen) return select(chosen)
    clear()
  }

  watch(() => toValue(identity), clear, { flush: 'sync' })
  if (getCurrentScope()) onScopeDispose(clear)
  return { apply, clear }
}
