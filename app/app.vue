<script setup lang="ts">
import { takePendingScroll } from './utils/page-scroll-buffer'
import { scrollMainToWithCalibration } from './utils/scroll-calibration'
import { useRoute } from '#imports'

/**
 * 全局页面过渡：与 nuxt.config.ts app.pageTransition 配置形式相同（name/mode），
 * 但额外挂上 onBeforeEnter 钩子——这是 mode:'out-in' 下唯一对用户视觉不可见的
 * scrollTop 修改时机：旧页面已 unmount，新页面已挂载但仍处于 enter-from（opacity:0）。
 *
 * 滚动目标由 router.options.ts 的 scrollBehavior 写进 page-scroll-buffer，
 * 这里取出并应用到 [data-testid="app-content"] 主滚动容器。
 *
 * 为什么不能在 nuxt.config.ts 里写 onBeforeEnter：app.pageTransition 只接受可序列化
 * 的配置（string/boolean），函数会被丢弃。<NuxtPage :transition> 接受运行时函数。
 */

const SCROLL_CONTAINER = '[data-testid="app-content"]'
const route = useRoute()

function getMain(): HTMLElement | null {
  if (typeof document === 'undefined') return null
  return document.querySelector<HTMLElement>(SCROLL_CONTAINER)
}

function applyPendingScroll() {
  const pending = takePendingScroll()
  if (!pending) return
  const main = getMain()
  if (!main) return

  // hash 跳转：scrollBehavior 把 top 留为 null，在这里按 hash 选择器算偏移
  if (pending.top === null && route.hash) {
    const target = document.querySelector<HTMLElement>(route.hash)
    if (target) {
      const top = target.offsetTop - main.offsetTop
      main.scrollTo({ top })
    }
    return
  }

  if (pending.top === null) return

  if (pending.calibrate) {
    scrollMainToWithCalibration(main, pending.top)
  } else {
    main.scrollTop = pending.top
  }
}

const pageTransition = {
  name: 'page',
  mode: 'out-in' as const,
  onBeforeEnter: applyPendingScroll
}
</script>

<template>
  <NuxtRouteAnnouncer />
  <NuxtLayout>
    <NuxtPage :transition="pageTransition" />
  </NuxtLayout>
  <!-- 全局 toast 出口：useFeedback / 全局错误钩子最终都喂到这一个 UToaster。
       挂在 app 根防止跨布局重复实例化。 -->
  <UToaster />
</template>
