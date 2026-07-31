import type { VideoDanmakuDTO, VideoPlayerDTO } from '../../features/content/model/video-detail'

export interface VideoPlayerPanelProps {
  player: VideoPlayerDTO
  danmaku?: VideoDanmakuDTO[]
  watching?: number
  canSendDanmaku?: boolean
  registrationAllowed?: boolean
}

export interface VideoPlayerPanelEmit {
  (event: 'danmaku-send', payload: { text: string; color: string; mode: 0 | 1 | 2 }): void
  (event: 'request-auth', mode: 'login' | 'register'): void
}

export interface DanmukuPluginInstance {
  emit?: (item: { text: string; color?: string; mode?: 0 | 1 | 2; time?: number }) => void
  load?: (danmuku?: Array<{ text: string; color?: string; mode?: 0 | 1 | 2; time?: number }>) => Promise<unknown>
}

export interface ArtplayerInstance {
  destroy?: (removeHTML?: boolean) => void
  on?: (event: string, handler: (...args: unknown[]) => void) => void
  currentTime?: number
  plugins?: Record<string, unknown>
  fullscreen?: boolean
  fullscreenWeb?: boolean
  switchUrl?: (url: string, name?: string) => Promise<void>
}
