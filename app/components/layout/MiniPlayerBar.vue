<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { useMusicPlayer } from '../../composables/music/useMusicPlayer'
import { safeImageUrl } from '../../composables/ui/useSafeUrl'

/**
 * 全局右侧吸附式迷你播放器（定高纯横向丝滑伸缩胶囊）：
 * - 高度在收缩与展开态严格保持一致（h-11 / h-12），彻底消除果冻式纵向拉伸；
 * - 点击当前曲目信息直接展开全屏沉浸播放层；
 * - 点击右侧折叠按钮可再次收折吸附至右侧。
 */
const { t } = useI18n()
const runtime = useMusicPlayer()
const player = runtime.player
const meta = runtime.meta

const coverFailed = ref(false)
const isDocked = ref(true)
const visible = computed(() => Boolean(meta.value) && runtime.queue.value.length > 0)
const cover = computed(() => (coverFailed.value ? '' : safeImageUrl(meta.value?.coverUrl ?? '')))
const title = computed(() => player.activeTrack.value?.title || meta.value?.title || '')
const subtitle = computed(() => meta.value?.artist ?? '')
const progress = computed(() => {
  const duration = player.duration.value
  if (!duration || !Number.isFinite(duration)) return 0
  return Math.min(100, Math.max(0, (player.currentTime.value / duration) * 100))
})

watch(() => player.activeId.value, () => {
  coverFailed.value = false
})

function openImmersive() {
  runtime.immersiveOpen.value = true
}
</script>

<template>
  <Transition name="mini-dock-slide">
    <div
      v-if="visible"
      data-testid="mini-player-bar"
      class="mini-player-capsule fixed bottom-20 sm:bottom-24 right-0 z-[75] flex h-11 sm:h-12 items-center select-none rounded-l-full border-y border-l border-white/20 bg-slate-950/90 text-white shadow-2xl backdrop-blur-xl ring-1 ring-white/10 transition-[max-width,padding,margin,background-color,border-radius] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]"
      :class="isDocked ? 'is-docked max-w-[4.75rem] pl-2.5 pr-2 hover:pl-3.5 hover:bg-slate-900 cursor-pointer' : 'is-expanded max-w-[calc(100vw-1.5rem)] sm:max-w-md pl-2 pr-2.5 mr-3 sm:mr-6 rounded-r-full border-r border-r-white/20'"
      role="complementary"
      :aria-label="t('musicPlayer.region')"
      @click="isDocked && (isDocked = false)"
    >
      <!-- 顶部贴合胶囊弧度的微光进度条 -->
      <div
        class="absolute inset-x-5 top-0 h-0.5 overflow-hidden rounded-full bg-white/15 transition-opacity duration-300"
        :class="isDocked ? 'opacity-0' : 'opacity-100'"
        aria-hidden="true"
      >
        <div
          data-testid="mini-player-progress"
          class="h-full bg-white transition-[width] duration-300 motion-reduce:transition-none"
          :style="{ width: `${progress}%` }"
        />
      </div>

      <!-- 胶囊内容主体（严格定高并居中对齐） -->
      <div class="flex h-full items-center">
        <!-- 吸附状态下的左滑展开提示箭头 -->
        <div
          class="flex items-center overflow-hidden transition-all duration-300"
          :class="isDocked ? 'w-4 opacity-100 mr-1' : 'w-0 opacity-0 pointer-events-none'"
          aria-hidden="true"
        >
          <UIcon name="i-lucide-chevron-left" class="size-4 text-white/70 animate-pulse" />
        </div>

        <!-- 曲目信息区域：点击直接进入全屏沉浸播放模式 -->
        <button
          type="button"
          data-testid="mini-player-expand"
          class="group flex h-full min-w-0 items-center gap-2 rounded-full px-0.5 text-left transition-colors hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
          :title="isDocked ? '点击展开播放器' : '点击进入全屏播放'"
          :aria-label="t('musicPlayer.expand')"
          @click.stop="openImmersive"
        >
          <!-- 旋转小黑胶唱片封面（收缩与展开严格固定 32px / 34px） -->
          <span class="relative grid size-8 sm:size-8.5 shrink-0 place-items-center overflow-hidden rounded-full bg-slate-800 ring-1 ring-white/25 shadow-sm">
            <img
              v-if="cover"
              :src="cover"
              :alt="title"
              class="size-full object-cover"
              :class="player.playing.value ? 'animate-spin-disc' : ''"
              @error="coverFailed = true"
            >
            <UIcon v-else name="i-lucide-music" class="size-3.5 text-white/70" />
            <span class="absolute size-2 rounded-full border border-white/50 bg-slate-950 shadow-xs" />
          </span>

          <!-- 展开态：歌曲名与歌手（纯横向过渡） -->
          <span
            class="overflow-hidden transition-all duration-300"
            :class="isDocked ? 'max-w-0 opacity-0' : 'max-w-[7rem] sm:max-w-[10.5rem] opacity-100 pl-0.5'"
          >
            <span class="block truncate text-xs sm:text-sm font-bold leading-tight text-white group-hover:text-sky-300 transition-colors">{{ title }}</span>
            <span v-if="subtitle" class="block truncate text-[10px] sm:text-xs leading-tight text-white/60">{{ subtitle }}</span>
            <NuxtLink :to="meta ? `/music/${meta.articleId}` : '#'" class="sr-only">{{ t('musicPlayer.openDetail', { title }) }}</NuxtLink>
          </span>
        </button>

        <!-- 展开态控制器与操作组（纯横向过渡） -->
        <div
          class="flex h-full items-center overflow-hidden transition-all duration-300"
          :class="isDocked ? 'max-w-0 opacity-0 pointer-events-none' : 'max-w-xs opacity-100 pl-1'"
        >
          <!-- 传输控制按键群（上一首、播放/暂停、下一首） -->
          <div class="flex items-center gap-0.5 sm:gap-1">
            <button
              v-if="runtime.queue.value.length > 1"
              type="button"
              data-testid="mini-player-previous"
              class="mini-action-btn size-7 text-white/75 hover:text-white"
              :aria-label="t('music.player.previous')"
              :title="t('music.player.previous')"
              @click.stop="player.previous"
            >
              <UIcon name="i-lucide-skip-back" class="size-3.5" />
            </button>

            <!-- 播放/暂停大钮 -->
            <button
              type="button"
              data-testid="mini-player-toggle"
              class="mini-play-btn size-7.5 sm:size-8 rounded-full grid place-items-center bg-white text-slate-950 shadow-md transition hover:scale-108 active:scale-92"
              :disabled="player.loading.value"
              :aria-label="player.playing.value ? t('music.player.pause') : t('music.player.play')"
              :title="player.playing.value ? t('music.player.pause') : t('music.player.play')"
              @click.stop="player.toggle"
            >
              <UIcon
                :name="player.loading.value ? 'i-lucide-loader-circle' : player.playing.value ? 'i-lucide-pause' : 'i-lucide-play'"
                :class="player.loading.value ? 'animate-spin motion-reduce:animate-none' : ''"
                class="size-4 sm:size-4.5"
              />
            </button>

            <button
              v-if="runtime.queue.value.length > 1"
              type="button"
              data-testid="mini-player-next"
              class="mini-action-btn size-7 text-white/75 hover:text-white"
              :aria-label="t('music.player.next')"
              :title="t('music.player.next')"
              @click.stop="player.next"
            >
              <UIcon name="i-lucide-skip-forward" class="size-3.5" />
            </button>
          </div>

          <!-- 贴边收折与完全关闭 -->
          <div class="flex items-center gap-0.5 border-l border-white/15 pl-1 sm:pl-1.5 ml-1">
            <!-- 一键吸附回右侧 -->
            <button
              type="button"
              class="mini-action-btn size-7 text-white/70 hover:text-white"
              title="吸附收起至右侧"
              aria-label="吸附收起至右侧"
              @click.stop="isDocked = true"
            >
              <UIcon name="i-lucide-chevron-right" class="size-4" />
            </button>

            <!-- 完全停止并关闭 -->
            <button
              type="button"
              data-testid="mini-player-close"
              class="mini-action-btn size-7 text-white/70 hover:text-red-300"
              :aria-label="t('musicPlayer.stopAndClose')"
              :title="t('musicPlayer.stopAndClose')"
              @click.stop="runtime.stop"
            >
              <UIcon name="i-lucide-x" class="size-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.mini-action-btn {
  display: inline-grid;
  place-items: center;
  border-radius: 9999px;
  transition: background-color 150ms ease, transform 150ms ease, color 150ms ease;
}
.mini-action-btn:hover {
  background: rgba(255, 255, 255, 0.12);
  transform: scale(1.08);
}
.mini-action-btn:active {
  transform: scale(0.92);
}
.mini-action-btn:focus-visible {
  outline: 2px solid white;
  outline-offset: 1px;
}

.animate-spin-disc {
  animation: mini-disc-spin 16s linear infinite;
}

@keyframes mini-disc-spin {
  to { transform: rotate(360deg); }
}

.mini-dock-slide-enter-active,
.mini-dock-slide-leave-active {
  transition: opacity 250ms ease, transform 320ms cubic-bezier(0.32, 0.72, 0, 1);
}

.mini-dock-slide-enter-from,
.mini-dock-slide-leave-to {
  opacity: 0;
  transform: translateX(100%);
}

@media (prefers-reduced-motion: reduce) {
  .mini-dock-slide-enter-active,
  .mini-dock-slide-leave-active,
  .mini-player-capsule,
  .animate-spin-disc {
    transition: none !important;
    animation: none !important;
  }
}
</style>
