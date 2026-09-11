import { createMusicPlayerRuntime, useMusicPlayerClientRuntime, type MusicPlayerRuntime } from '../../runtime/music-player.client'

/**
 * 全局音乐播放器门面。
 *
 * 客户端返回运行时单例（音频跨路由存活）；服务端返回每次调用新建的惰性实例，
 * 避免模块级单例在 SSR 请求间泄漏状态——服务端实例没有 Audio（factory 返回
 * null），渲染出的也是空队列状态，与客户端首屏水合前的空状态一致。
 */
export function useMusicPlayer(): MusicPlayerRuntime {
  if (typeof window !== 'undefined') return useMusicPlayerClientRuntime()
  return createMusicPlayerRuntime(() => null)
}

export type { MusicPlayerRuntime, MusicPlayerQueueMeta } from '../../runtime/music-player.client'
