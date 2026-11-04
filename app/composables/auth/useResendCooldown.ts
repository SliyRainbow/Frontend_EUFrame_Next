import { computed, onBeforeUnmount, ref } from 'vue'

/**
 * 验证码「重新获取」的倒计时：与后端「同一邮箱一分钟只发一次」对齐，倒计时里按钮不可点，
 * 省得用户连点换来一串 429。
 *
 * 倒计时只管刚发过的那个邮箱：改了邮箱就 {@link reset}，填错地址的人不必干等一分钟；
 * 同一 IP 的总量由后端另外限着。
 */
export function useResendCooldown(seconds = 60) {
  const remaining = ref(0)
  let timer: ReturnType<typeof setInterval> | null = null

  function stop() {
    if (timer) clearInterval(timer)
    timer = null
  }

  function start() {
    stop()
    remaining.value = seconds
    timer = setInterval(() => {
      remaining.value = Math.max(0, remaining.value - 1)
      if (remaining.value === 0) stop()
    }, 1000)
  }

  function reset() {
    stop()
    remaining.value = 0
  }

  onBeforeUnmount(stop)

  return { remaining, cooling: computed(() => remaining.value > 0), start, reset }
}
