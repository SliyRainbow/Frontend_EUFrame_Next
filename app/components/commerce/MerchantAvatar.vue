<script setup lang="ts">
/**
 * 店铺头像：商品卡、商品页、购物车、确认订单、订单详情、商户后台共用。
 *
 * <p>用哪张图由后端定（店铺自己设的，否则店主的个人头像），这里只管画：有图画图；
 * 没有图、或者图挂了，就画店名的首字——比千篇一律的店铺图标更认得出是哪家店。</p>
 *
 * <p>纯装饰（aria-hidden）：用到它的地方旁边都写着店名，读屏再念一遍只是噪音。</p>
 */
import { computed, onMounted, ref, watch } from 'vue'
import { safeImageUrl } from '../../composables/ui/useSafeUrl'

const props = withDefaults(defineProps<{
  src: string | null | undefined
  name: string | null | undefined
  size?: 'xs' | 'sm' | 'md' | 'lg'
}>(), {
  size: 'sm'
})

const SIZE_CLASSES = {
  xs: 'size-4 text-[9px]',
  sm: 'size-5 text-[11px]',
  md: 'size-10 text-base',
  lg: 'size-18 text-2xl'
} as const

const failed = ref(false)
const image = ref<HTMLImageElement | null>(null)
watch(() => props.src, () => { failed.value = false })

// 服务端渲染出来的图若在水合前就加载失败，error 事件早已错过：挂载时补查一次
onMounted(() => {
  if (image.value?.complete && image.value.naturalWidth === 0) failed.value = true
})

const imageUrl = computed(() => (failed.value ? '' : safeImageUrl(props.src)))

/** 首字：按码点取第一个字（汉字、emoji 都不会被劈成半个），字母转大写。 */
const initial = computed(() => Array.from((props.name ?? '').trim())[0]?.toLocaleUpperCase() ?? '')
</script>

<template>
  <span
    class="inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-[var(--md-sys-color-primary-container)] font-semibold leading-none text-[var(--md-sys-color-on-primary-container)]"
    :class="SIZE_CLASSES[size]"
    aria-hidden="true"
    data-testid="merchant-avatar"
  >
    <img
      v-if="imageUrl"
      ref="image"
      :src="imageUrl"
      alt=""
      loading="lazy"
      decoding="async"
      class="size-full object-cover"
      @error="failed = true"
    >
    <span v-else-if="initial">{{ initial }}</span>
    <UIcon v-else name="i-lucide-store" class="size-3/5" />
  </span>
</template>
