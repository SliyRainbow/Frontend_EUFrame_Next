import type { VideoDanmakuDTO, VideoPlayerDTO } from '../../features/content/model/videoDetail'

export interface VideoPlayerPanelProps {
  player: VideoPlayerDTO
  /** 资源（文章）ID，用于按视频与分集维度持久化播放进度 */
  resourceId?: string
  /** 当前分集/分P ID，用于按分集维度持久化播放进度 */
  episodeId?: string
  danmaku?: VideoDanmakuDTO[]
  watching?: number | null
  canSendDanmaku?: boolean
  registrationAllowed?: boolean
  /** 审核台等预览：只放视频与字幕，不带弹幕与在线人数，也不接着上次的位置播 */
  preview?: boolean
  /** 播放区的最大高度（CSS 长度）：撑满很宽的栏时不超出屏幕，多出来的宽度由播放器加黑边 */
  maxHeight?: string
}

export interface VideoResumeNotice {
  seconds: number
  formattedTime: string
}

export interface VideoPlayerPanelEmit {
  (event: 'time-change', seconds: number): void
  (event: 'danmaku-send', payload: { text: string; color: string; mode: 0 | 1 | 2 }): void
  (event: 'request-auth', mode: 'login' | 'register'): void
  (event: 'ended'): void
}

export interface DanmukuPluginInstance {
  emit?: (item: { text: string; color?: string; mode?: 0 | 1 | 2; time?: number }) => void
  load?: (danmuku?: Array<{ text: string; color?: string; mode?: 0 | 1 | 2; time?: number }>) => Promise<unknown>
  config?: (option: Record<string, unknown>) => unknown
}

/** ArtPlayer 字幕参数里用到的部分 */
export interface ArtplayerSubtitleOption {
  url?: string
  type?: string
  /** 设了才会弹「切换字幕」提示；会按 HTML 显示，必须先转义 */
  name?: string
  encoding?: string
  escape?: boolean
}

export interface ArtplayerPlayback {
  readonly playing: boolean
  play(): Promise<void>
  pause(): void
  switchUrl(url: string): Promise<void>
}

export interface ArtplayerInstance extends ArtplayerPlayback {
  readonly video?: HTMLVideoElement
  notice: { show: string }
  destroy?: (removeHTML?: boolean) => void
  on?: (event: string, handler: (...args: unknown[]) => void) => void
  currentTime?: number
  readonly duration?: number
  plugins?: Record<string, unknown>
  fullscreen?: boolean
  fullscreenWeb?: boolean
  poster?: string
  /** artplayer 自己的元素表：$player 是播放器元素（网页全屏时会被挪到 body 里） */
  template?: { $player?: HTMLElement }
  subtitle?: {
    show: boolean
    switch: (url: string, option?: ArtplayerSubtitleOption) => Promise<unknown>
  }
  setting?: {
    find: (name: string) => unknown
    /** 按 name 找到就替换，找不到就加上 */
    update: (setting: Record<string, unknown>) => unknown
    /** 找不到会抛错，先 find */
    remove: (name: string) => unknown
  }
}
