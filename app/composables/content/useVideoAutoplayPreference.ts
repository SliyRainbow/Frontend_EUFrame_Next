import { onMounted } from 'vue'
import { useState } from '#imports'

export const VIDEO_AUTOPLAY_NEXT_STORAGE_KEY = 'euframe_video_autoplay_next_v1'

function readAutoplayPreference(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(VIDEO_AUTOPLAY_NEXT_STORAGE_KEY) === 'true'
  } catch {
    return false
  }
}

function writeAutoplayPreference(enabled: boolean): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(VIDEO_AUTOPLAY_NEXT_STORAGE_KEY, enabled ? 'true' : 'false')
  } catch {
    // Fallback to in-memory session state if storage is unavailable.
  }
}

/**
 * Locally persisted autoplay-next-episode preference shared between VideoEpisodeList
 * instances (desktop/mobile) and useVideoDetailPage.
 */
export function useVideoAutoplayPreference() {
  const autoplayNext = useState<boolean>('video-autoplay-next', () => false)

  onMounted(() => {
    autoplayNext.value = readAutoplayPreference()
  })

  function setAutoplayNext(enabled: boolean) {
    autoplayNext.value = enabled
    writeAutoplayPreference(enabled)
  }

  function toggleAutoplayNext() {
    setAutoplayNext(!autoplayNext.value)
  }

  return {
    autoplayNext,
    setAutoplayNext,
    toggleAutoplayNext
  }
}
