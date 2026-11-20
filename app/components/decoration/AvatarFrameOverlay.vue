<script setup lang="ts">
/**
 * 头像框：盖在头像外圈的挂件图。
 *
 * 父元素要 relative、与头像同大且不裁切（不能 overflow-hidden）：挂件比头像大一圈，四周各出 18%，
 * 即挂件图里头像占中间约 74%（后台上传时按这个比例画）。
 * 纯装饰——不挡点击、不进无障碍树。没穿头像框（src 为空）时什么都不画。
 */
defineProps<{ src: string | null | undefined }>()
</script>

<template>
  <img
    v-if="src"
    decoding="async"
    data-testid="avatar-frame"
    :src="src"
    alt=""
    aria-hidden="true"
    draggable="false"
    loading="lazy"
    class="avatar-frame pointer-events-none absolute z-10 max-w-none select-none object-contain"
  >
</template>

<style scoped>
.avatar-frame {
  top: -18%;
  left: -18%;
  width: 136%;
  height: 136%;
}
</style>
