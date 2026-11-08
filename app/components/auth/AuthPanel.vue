<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import AuthLoginForm from './AuthLoginForm.vue'
import AuthRegisterForm from './AuthRegisterForm.vue'
import AuthResetPasswordForm from './AuthResetPasswordForm.vue'
import SocialBrandIcon from './SocialBrandIcon.vue'
import { useAuthDialog } from '../../composables/auth/useAuthDialog'
import type { AuthPageMode } from '../../composables/auth/useAuthNavigation'
import { useSiteSettings } from '../../composables/system/useSiteSettings'

/**
 * 登录弹窗的主体（右栏）：标题、副标题、表单、社交登录与模式切换。
 * 三种模式共用一套外框，切换时只换中间的表单，不重新打开弹窗、不换页。
 */
const props = defineProps<{ mode: AuthPageMode }>()

const emit = defineEmits<{ success: [] }>()

const { t } = useI18n()
const config = useRuntimeConfig()
const siteSettings = useSiteSettings()
const { authDialog, switchAuthMode } = useAuthDialog()
const qqLoading = ref(false)

const modeKey = computed(() => props.mode === 'forgot-password' ? 'forgotPassword' : props.mode)
const title = computed(() => t(`auth.modes.${modeKey.value}.title`))
const subtitle = computed(() => t(`auth.modes.${modeKey.value}.subtitle`))
const registrationAllowed = computed(() => siteSettings.settings.value.registration.allowRegistration)
const qqEnabled = computed(() => siteSettings.settings.value?.oauth?.qqEnabled === true)

/**
 * 模式切换的动画：两种表单交叉淡入淡出，同时把容器高度从旧值过渡到新值。
 *
 * 只做淡入不做高度过渡的话，旧内容一离场卡片就先塌到新内容的高度，再被新内容顶回去，
 * 看起来像闪一下。这里在切换前把高度钉在旧值上（此时还没重新渲染，量到的是旧高度），
 * 等新内容真正进了文档流，再用它的自然高度作为终点——中间的插值交给 CSS。
 */
const MODE_HEIGHT_MS = 240

const modeSlot = ref<HTMLElement | null>(null)
const resizing = ref(false)
let heightTimer: ReturnType<typeof setTimeout> | null = null

function canAnimateHeight() {
  return typeof window !== 'undefined' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

watch(() => props.mode, async (next) => {
  const slot = modeSlot.value
  if (!slot || !canAnimateHeight()) return

  // 还没重新渲染：量到的是旧表单的高度。先钉住它，并让浏览器认可这个起点，
  // 否则新表单进场那一刻卡片会先塌到新高度、再被过渡拉回去。
  const from = slot.getBoundingClientRect().height
  if (from <= 0) return
  slot.style.height = `${from}px`
  void slot.offsetHeight
  resizing.value = true

  await nextTick()

  // 新表单这时已经在文档流里（旧表单在离场过渡中脱离文档流），用它的自然高度当终点
  const incoming = slot.querySelector<HTMLElement>(`[data-auth-mode="${next}"]`)
  const target = incoming?.getBoundingClientRect().height ?? 0
  if (target <= 0) {
    slot.style.height = ''
    resizing.value = false
    return
  }

  slot.style.height = `${target}px`
  if (heightTimer) clearTimeout(heightTimer)
  heightTimer = setTimeout(() => {
    // 交还给自动高度：后面表单内部报错文案增减时卡片仍会自己长，不再被钉死
    slot.style.height = ''
    resizing.value = false
  }, MODE_HEIGHT_MS + 60)
})

onBeforeUnmount(() => {
  if (heightTimer) clearTimeout(heightTimer)
})

function startQqLogin() {
  if (!qqEnabled.value || qqLoading.value || typeof window === 'undefined') return
  qqLoading.value = true
  const base = String(config.public.apiBase ?? '').replace(/\/$/, '')
  const redirect = authDialog.value.redirect || '/'
  window.location.assign(`${base}/api/auth/qq/start?returnTo=${encodeURIComponent(redirect)}`)
}
</script>

<template>
  <div data-testid="auth-panel" class="auth-panel">
    <header class="auth-panel__header">
      <h2 data-testid="auth-panel-title" class="auth-panel__title">{{ title }}</h2>
      <p data-testid="auth-panel-subtitle" class="auth-panel__subtitle">{{ subtitle }}</p>
    </header>

    <!-- 三种模式在同一个槽里交叉淡入淡出；槽的高度由脚本量出来做过渡，卡片不会跳动 -->
    <div ref="modeSlot" class="auth-mode-slot" :class="{ 'auth-mode-slot--resizing': resizing }">
      <Transition name="auth-mode">
        <div v-if="mode === 'login'" key="login" data-auth-mode="login" data-testid="auth-panel-form">
          <AuthLoginForm @success="emit('success')" />

          <div class="mt-5 flex items-center gap-3 text-xs text-[var(--md-sys-color-outline)]">
            <span class="h-px flex-1 bg-[var(--md-sys-color-outline-variant)]" />
            <span>{{ t('auth.login.socialDivider') }}</span>
            <span class="h-px flex-1 bg-[var(--md-sys-color-outline-variant)]" />
          </div>

          <div class="mt-5 grid grid-cols-2 gap-2">
            <button data-testid="auth-social-qq" type="button" :disabled="!qqEnabled || qqLoading" class="flex h-11 items-center justify-center gap-2 rounded-lg bg-[var(--md-sys-color-surface-container)] text-sm font-semibold text-[var(--md-sys-color-primary)] transition hover:bg-[var(--md-sys-color-surface-container-lowest)] disabled:cursor-not-allowed disabled:text-[var(--md-sys-color-outline)]" @click="startQqLogin">
              <SocialBrandIcon brand="qq" /><span>{{ qqLoading ? t('common.loading') : t('auth.socials.qq') }}</span>
            </button>
            <button v-for="brand in (['wechat', 'weibo', 'github'] as const)" :key="brand" :data-testid="`auth-social-${brand}`" type="button" disabled :aria-label="t('auth.socials.unavailable', { brand: t(`auth.socials.${brand}`) })" class="flex h-11 cursor-not-allowed items-center justify-center gap-2 rounded-lg bg-[var(--md-sys-color-surface-container)] text-sm font-semibold text-[var(--md-sys-color-outline)]">
              <SocialBrandIcon :brand="brand" /><span>{{ t(`auth.socials.${brand}`) }}</span>
            </button>
          </div>
        </div>

        <div v-else-if="mode === 'register'" key="register" data-auth-mode="register" data-testid="auth-panel-form">
          <template v-if="registrationAllowed">
            <AuthRegisterForm @success="emit('success')" />
          </template>
          <p v-else data-testid="auth-registration-closed" class="rounded-[12px] bg-[var(--md-sys-color-surface-container)] px-4 py-3 text-sm font-medium text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('auth.registrationClosed') }}
          </p>
        </div>

        <div v-else key="forgot-password" data-auth-mode="forgot-password" data-testid="auth-panel-form">
          <AuthResetPasswordForm />
        </div>
      </Transition>
    </div>

    <p data-testid="auth-panel-terms" class="auth-panel__terms">
      {{ t('auth.terms.prefix') }}
      <span class="font-semibold text-[var(--md-sys-color-on-surface-variant)]">{{ t('auth.terms.userAgreement') }}</span>
      {{ t('auth.terms.connector') }}
      <span class="font-semibold text-[var(--md-sys-color-on-surface-variant)]">{{ t('auth.terms.privacyPolicy') }}</span>
    </p>

    <nav class="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-[var(--md-sys-color-on-surface-variant)]">
      <template v-if="mode === 'login'">
        <span>{{ t('auth.login.noAccount') }}</span>
        <button v-if="registrationAllowed" data-testid="auth-link-register" type="button" class="font-bold text-[var(--md-sys-color-primary)] hover:underline" @click="switchAuthMode('register')">
          {{ t('auth.login.registerLink') }}
        </button>
        <span v-else>{{ t('auth.registrationClosed') }}</span>
      </template>
      <button v-else data-testid="auth-link-login" type="button" class="font-semibold text-[var(--md-sys-color-primary)] hover:underline" @click="switchAuthMode('login')">
        {{ t('auth.switches.login') }}
      </button>
      <button v-if="mode === 'forgot-password' && registrationAllowed" data-testid="auth-link-register" type="button" class="font-semibold text-[var(--md-sys-color-primary)] hover:underline" @click="switchAuthMode('register')">
        {{ t('auth.switches.register') }}
      </button>
      <button v-if="mode !== 'forgot-password'" data-testid="auth-link-forgot-password" type="button" class="font-semibold text-[var(--md-sys-color-outline)] hover:text-[var(--md-sys-color-primary)]" @click="switchAuthMode('forgot-password')">
        {{ t('auth.login.forgotPassword') }}
      </button>
    </nav>
  </div>
</template>

<style scoped>
/* 撑满右栏（右栏有最小高度）：表单区吃掉多余空间，协议与链接被压到底部，
   短模式（比如找回密码只填邮箱）切换过来时卡片高度不变 */
.auth-panel {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}
.auth-panel__title {
  margin: 0;
  font-size: 1.5rem;
  font-weight: 900;
  line-height: 1.2;
  letter-spacing: -0.035em;
  color: var(--md-sys-color-on-surface);
}
.auth-panel__subtitle {
  margin: 0.375rem 0 0;
  font-size: 0.875rem;
  line-height: 1.45;
  color: var(--md-sys-color-on-surface-variant);
}

.auth-panel__terms {
  margin: auto 0 0;
  padding-top: 1.25rem;
  text-align: center;
  font-size: 0.6875rem;
  line-height: 1.25rem;
  color: var(--md-sys-color-outline);
}
/* 表单区：内含三种模式，高度由脚本在切换时插值，平时保持自动高度 */
.auth-mode-slot {
  position: relative;
  flex: none;
  margin-top: 1.25rem;
  transition: height 240ms var(--md-motion-emphasized);
}
/* 高度变化过程中裁掉溢出，避免旧表单在收缩时压到下方的协议与链接 */
.auth-mode-slot--resizing {
  overflow: hidden;
}

/* 旧表单原地淡出（脱离文档流，让槽的高度只听新表单的）→ 新表单淡入并轻微上浮 */
.auth-mode-leave-active {
  position: absolute;
  top: 0;
  right: 0;
  left: 0;
  transition: opacity 140ms var(--md-motion-emphasized-accelerate);
}
.auth-mode-leave-to {
  opacity: 0;
}
.auth-mode-enter-active {
  transition:
    opacity 240ms var(--md-motion-emphasized-decelerate),
    transform 240ms var(--md-motion-emphasized-decelerate);
}
.auth-mode-enter-from {
  opacity: 0;
  transform: translateY(0.375rem);
}

@media (prefers-reduced-motion: reduce) {
  .auth-mode-slot,
  .auth-mode-enter-active,
  .auth-mode-leave-active {
    transition: none;
  }

  .auth-mode-enter-from {
    transform: none;
  }
}
</style>
