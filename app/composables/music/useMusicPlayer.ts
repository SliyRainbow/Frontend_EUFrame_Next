import { getCurrentInstance, onMounted } from 'vue'
import { createMusicPlayerRuntime, useMusicPlayerClientRuntime, type MusicPlayerRuntime } from '../../runtime/music-player.client'

/**
 * 全局音乐播放器门面。
 *
 * 客户端返回运行时单例（音频跨路由存活），并在组件挂载完成后恢复本地持久化的音量与循环偏好，
 * 确保 SSR 首屏水合阶段不产生属性不一致警告；服务端每次调用返回隔离的无音频实例。
 */
export function useMusicPlayer(): MusicPlayerRuntime {
  if (typeof window !== 'undefined') {
    const runtime = useMusicPlayerClientRuntime()
    if (getCurrentInstance()) {
      onMounted(() => runtime.hydratePrefs())
    }
    return runtime
  }
  return createMusicPlayerRuntime(() => null, { deferPrefs: true })
}

export type { MusicPlayerRuntime, MusicPlayerQueueMeta } from '../../runtime/music-player.client'
