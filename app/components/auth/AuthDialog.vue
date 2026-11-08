<script setup lang="ts">
import { computed, watch } from 'vue'
import { navigateTo, useI18n, useRoute } from '#imports'
import ModalDialog from '../ui/ModalDialog.vue'
import AuthPanel from './AuthPanel.vue'
import { useAuthDialog } from '../../composables/auth/useAuthDialog'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { safeInternalRoute } from '../../composables/ui/useSafeUrl'

/**
 * 全站唯一的登录弹窗：左图右表单。
 *
 * 三种模式（登录 / 注册 / 找回密码）共用同一个弹窗，只换右侧表单，不重新打开、不换页。
 * 左栏是纯配图，窄屏整栏隐藏，右侧表单占满卡片。
 * 弹窗挂在 app 根，跨路由不卸载；入口只调用 useAuthDialog().openAuthDialog()。
 */
const { t } = useI18n()
const route = useRoute()
const { authDialog, closeAuthDialog } = useAuthDialog()
const { isAuthenticated } = useAuthSession()

const mode = computed(() => authDialog.value.mode)
const modeKey = computed(() => mode.value === 'forgot-password' ? 'forgotPassword' : mode.value)
const title = computed(() => t(`auth.modes.${modeKey.value}.title`))

/** 登录/注册成功后：关掉弹窗，需要时再把用户送到弹窗打开前想去的地方。 */
function finishAuth() {
  if (!authDialog.value.open) return
  const target = safeInternalRoute(authDialog.value.redirect) || '/'
  closeAuthDialog()
  // 弹窗叠在当前页上（大多数入口）时目标地址就是当前地址，不必再跳一次，
  // 页面里的 isAuthenticated 已经是响应式的，内容会自己换成登录后的状态。
  if (target !== route.fullPath) void navigateTo(target, { replace: true })
}

// 弹窗开着的时候会话在别处恢复（启动静默刷新、另一个标签页登录）也直接收尾
watch(isAuthenticated, (authenticated) => {
  if (authenticated) finishAuth()
})
</script>

<template>
  <ModalDialog
    :open="authDialog.open"
    :title="title"
    :header="false"
    :footer="false"
    flush
    closable
    max-width="56rem"
    :close-label="t('auth.close')"
    data-testid="auth-dialog"
    @close="closeAuthDialog()"
  >
    <div class="auth-split">
      <!-- 左栏纯装饰：不给读屏念，也不参与表单语义 -->
      <div class="auth-split__art" aria-hidden="true">
        <img
          data-testid="auth-dialog-art"
          class="auth-split__image dark:brightness-[0.85]"
          src="/auth/panel.webp"
          alt=""
          decoding="async"
        >
      </div>

      <!-- 右栏：标题、副标题与三种模式的表单 -->
      <div class="auth-split__panel">
        <AuthPanel :mode="mode" @success="finishAuth" />
      </div>
    </div>
  </ModalDialog>
</template>

<style scoped>
.auth-split {
  display: grid;
  grid-template-columns: minmax(0, 0.92fr) minmax(0, 1.08fr);
  min-height: 100%;
}

/* 窄屏没有左栏：表单居中，宽度回到单栏弹窗的尺度 */
@media (max-width: 47.999rem) {
  .auth-split {
    grid-template-columns: minmax(0, 1fr);
  }
}

.auth-split__art {
  position: relative;
  display: none;
  overflow: hidden;
  background: var(--md-sys-color-primary-container);
}

.auth-split__image {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

/* 关闭按钮浮在卡片右上角，右栏顶部留出它的高度 */
.auth-split__panel {
  display: flex;
  flex-direction: column;
  /* 登录态的自然高度：比它短的模式（找回密码只填邮箱、改完密码的完成态）
     靠这段最小高度撑住，切换时卡片高度不动；注册比它高，由脚本做高度过渡 */
  min-height: 27rem;
  width: 100%;
  max-width: 28rem;
  margin: 0 auto;
  padding: 3rem 1.5rem 1.75rem;
}

@media (min-width: 48rem) {
  .auth-split__art {
    display: block;
  }

  .auth-split__panel {
    max-width: none;
    padding: 3.25rem 2rem 2rem;
  }
}
</style>
