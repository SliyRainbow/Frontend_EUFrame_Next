<script setup lang="ts">
import { ref, watch } from 'vue'

/**
 * 1:1 复刻网易云音乐黄金比例黑胶唱片与拟物唱针组件。
 * 支持标准版与沉浸全屏放大版（size: 'normal' | 'large'）。
 * 包含顶部金属转轴、流线型银白唱臂与纯白条纹唱头，双状态物理旋转（播放压盘，暂停抬起）。
 */
const props = withDefaults(defineProps<{
  cover: string
  title: string
  playing: boolean
  testid?: string
  size?: 'normal' | 'large'
}>(), {
  size: 'normal',
  testid: 'music-record'
})

const coverFailed = ref(false)
watch(() => props.cover, () => { coverFailed.value = false })
</script>

<template>
  <div
    class="music-disc-stage relative mx-auto flex flex-col items-center w-full select-none"
    :class="size === 'large' ? 'max-w-72 sm:max-w-88 lg:max-w-[24rem]' : 'max-w-52 sm:max-w-60'"
  >
    <!-- 网易云原版独立悬空转轴唱针 -->
    <div
      class="music-tonearm-wrapper pointer-events-none absolute left-1/2 z-20 transition-transform duration-500 ease-[cubic-bezier(0.4,0,0.2,1)] motion-reduce:transition-none"
      :class="[
        size === 'large' ? '-top-12 w-48 sm:w-56 lg:w-64 -translate-x-8 lg:-translate-x-10' : '-top-8 w-36 sm:w-44 -translate-x-6',
        playing ? 'is-playing' : 'is-paused'
      ]"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 200 150"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        class="w-full drop-shadow-[0_10px_20px_rgba(0,0,0,0.65)]"
      >
        <!-- 顶部转轴基座（白色圆盘 + 阴影与轴心） -->
        <circle cx="24" cy="24" r="15" fill="rgba(0,0,0,0.25)" />
        <circle cx="24" cy="24" r="11.5" fill="#FFFFFF" />
        <circle cx="24" cy="24" r="5" fill="#D1D5DB" />
        <circle cx="24" cy="24" r="2.5" fill="#9CA3AF" />

        <!-- 唱臂金属杆（网易云流线弯折银白金属杆） -->
        <path
          d="M 24 24 L 90 90 L 140 102"
          stroke="#FFFFFF"
          stroke-width="5.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
        <path
          d="M 24 24 L 90 90 L 140 102"
          stroke="#F3F4F6"
          stroke-width="2.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        />

        <!-- 唱头主体（纯净白底唱头 + 前端条纹旋钮） -->
        <g transform="translate(140, 93.5)">
          <!-- 唱头底座 -->
          <rect x="0" y="0" width="18" height="15.5" rx="3" fill="#FFFFFF" />
          <rect x="0" y="10.5" width="18" height="5" rx="1.5" fill="#F3F4F6" />
          <!-- 唱头前端带条纹旋钮 (Knurled Knob) -->
          <rect x="18" y="1.2" width="10.5" height="13" rx="2.5" fill="#FFFFFF" />
          <!-- 旋钮防滑槽竖线 -->
          <line x1="21" y1="3.5" x2="21" y2="12" stroke="#D1D5DB" stroke-width="1.2" stroke-linecap="round" />
          <line x1="23.5" y1="3.5" x2="23.5" y2="12" stroke="#D1D5DB" stroke-width="1.2" stroke-linecap="round" />
          <line x1="26" y1="3.5" x2="26" y2="12" stroke="#D1D5DB" stroke-width="1.2" stroke-linecap="round" />
        </g>
      </svg>
    </div>

    <!-- 网易云黑胶唱片外圈半透明底座 (Bezel Ring) -->
    <div
      class="relative w-full aspect-square rounded-full bg-black/30 shadow-2xl shadow-black/85 ring-1 ring-white/10"
      :class="size === 'large' ? 'mt-8 sm:mt-10 lg:mt-12 p-3 sm:p-4' : 'mt-6 sm:mt-7 p-2 sm:p-2.5'"
    >
      <!-- 动态环境柔光 -->
      <div
        class="pointer-events-none absolute inset-0 -z-10 rounded-full blur-2xl transition-opacity duration-700"
        :class="playing ? 'opacity-50' : 'opacity-15'"
        style="background: radial-gradient(circle, var(--music-accent, rgba(255,255,255,0.4)) 0%, transparent 70%);"
        aria-hidden="true"
      />

      <!-- 黑胶唱盘主体 (Vinyl Disc) -->
      <div
    :data-testid="testid"
        class="music-record relative aspect-square w-full overflow-hidden rounded-full bg-[#0e1013] shadow-2xl ring-2 ring-black/90 motion-reduce:animate-none"
        :class="playing ? 'is-playing' : 'is-paused'"
      >
        <!-- 中心专辑封面 (占黑胶约 64% 比例) -->
        <div class="absolute inset-[18%] overflow-hidden rounded-full shadow-inner ring-2 ring-black/60">
          <img
            v-if="cover && !coverFailed"
            :src="cover"
            :alt="title"
            class="h-full w-full object-cover select-none pointer-events-none"
            @error="coverFailed = true"
          >
          <div
            v-else
            class="grid h-full place-items-center bg-[radial-gradient(circle,var(--music-accent-soft,rgba(255,255,255,0.15)),var(--music-bg-end,rgba(0,0,0,0.85)))]"
          >
            <UIcon name="i-lucide-music" class="size-12 text-white/70" />
          </div>
        </div>

        <!-- 黑胶同心细纹刻槽 (Grooves) -->
        <div
          class="pointer-events-none absolute inset-0 rounded-full bg-[repeating-radial-gradient(circle,#000_0,#000_2.5px,#1c1e22_3.5px,#0e1013_4.5px,#000_5.5px)] opacity-90 mix-blend-color-burn"
          aria-hidden="true"
        />

        <!-- 网易云黑胶双向锥形高光反射 (Conic Sheen) -->
        <div
          class="pointer-events-none absolute inset-0 rounded-full bg-[conic-gradient(from_45deg,transparent_0deg,rgba(255,255,255,0.12)_45deg,transparent_90deg,transparent_180deg,rgba(255,255,255,0.12)_225deg,transparent_270deg)] mix-blend-screen"
          aria-hidden="true"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.music-record {
  animation: music-record-spin 20s linear infinite;
  animation-play-state: paused;
}

.music-record.is-playing {
  animation-play-state: running;
}

@keyframes music-record-spin {
  to { transform: rotate(360deg); }
}

/* 唱针转动微动效：转动原点锚定在顶部转轴圆心 (24px, 24px) */
.music-tonearm-wrapper {
  transform-origin: 24px 24px;
}

/* 播放态：紧凑款唱针平滑旋转下压，针头精确落在黑胶右上侧声槽上 */
.music-tonearm-wrapper.is-playing {
  transform: translateX(-1.5rem) rotate(22deg);
}

/* 暂停态：唱针平滑抬起旋出唱盘外 */
.music-tonearm-wrapper.is-paused {
  transform: translateX(-1.5rem) rotate(-6deg);
}

@media (prefers-reduced-motion: reduce) {
  .music-record {
    animation: none !important;
  }
  .music-tonearm-wrapper {
    transition: none !important;
  }
}
</style>
