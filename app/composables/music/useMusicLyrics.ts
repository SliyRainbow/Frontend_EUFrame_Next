import { computed, onMounted, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'
import type { MusicLyricsSource } from '../../types/music'
import { fetchMusicLyrics, MediaFileLoadError } from '../../features/media/api/files'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'

/** Remote lyrics belong to the mounted track and session; every load checks access again. */
export function useMusicLyrics(trackId: MaybeRefOrGetter<string>, source: MaybeRefOrGetter<MusicLyricsSource | null>) {
  const { sessionKey } = useAuthSession()
  const identity = computed(() => JSON.stringify([sessionKey.value, toValue(trackId), toValue(source)]))
  const requests = useRequestScope(identity)
  const content = ref('')
  const loading = ref(false)
  const error = ref<'too-large' | 'unavailable' | null>(null)
  let mounted = false

  async function load() {
    const request = requests.begin(true)
    content.value = ''
    error.value = null
    loading.value = false
    const current = toValue(source)
    if (!mounted || !request.current() || !current?.url || current.content) {
      request.finish()
      return
    }
    loading.value = true
    try {
      const text = await fetchMusicLyrics(current.url, { signal: request.signal })
      if (request.current()) content.value = text
    } catch (failure) {
      if (request.current()) error.value = failure instanceof MediaFileLoadError && failure.reason === 'too-large'
        ? 'too-large'
        : 'unavailable'
    } finally {
      if (request.current()) loading.value = false
      request.finish()
    }
  }

  watch(identity, () => { void load() }, { flush: 'sync' })
  onMounted(() => { mounted = true; void load() })
  return { content, loading, error, load }
}
