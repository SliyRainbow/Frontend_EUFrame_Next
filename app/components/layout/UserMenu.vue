<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { useI18n, useRouter } from '#imports'
import type { LocaleCode, ThemeMode } from '../../types/layout'
import { useAuthNavigation } from '../../composables/auth/useAuthNavigation'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useThemeEditor } from '../../composables/theme/useThemeEditor'
import { useCurrentUserProfile } from '../../composables/user/useCurrentUserProfile'
import { useFeedback } from '../../composables/ui/useFeedback'
import { safeImageUrl } from '../../composables/ui/useSafeUrl'

const props = defineProps<{
  collapsed: boolean
  locale: LocaleCode
  theme: ThemeMode
}>()

const emit = defineEmits<{
  changeLocale: [locale: LocaleCode]
  changeTheme: [theme: ThemeMode]
}>()

const { t } = useI18n()
const router = useRouter()
const open = ref(false)
const rootRef = ref<HTMLElement | null>(null)
const triggerRef = ref<HTMLButtonElement | null>(null)
const panelId = `user-menu-panel-${useId()}`
const { currentUser, isAuthenticated, logout } = useAuthSession()
const { profile } = useCurrentUserProfile()
const { goToAuthPage } = useAuthNavigation()
const feedback = useFeedback()
const themeEditor = useThemeEditor()

/**
 * 头像 URL：优先用 useCurrentUserProfile 的完整资料里的 avatar
 * （账号页改头像后能立即同步到侧栏），fallback 到 useAuthSession 的轻量字段。
 */
const avatarUrl = computed(() => safeImageUrl(profile.value?.avatar ?? currentUser.value?.avatarUrl ?? ''))

function closeMenu({ restoreFocus = false } = {}) {
  if (!open.value) return
  open.value = false
  if (restoreFocus) triggerRef.value?.focus()
}

function handleDocumentPointerDown(event: PointerEvent) {
  if (open.value && !rootRef.value?.contains(event.target as Node)) closeMenu()
}

function handleDocumentKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape' || !open.value) return
  event.preventDefault()
  closeMenu({ restoreFocus: true })
}

onMounted(() => {
  document.addEventListener('pointerdown', handleDocumentPointerDown)
  document.addEventListener('keydown', handleDocumentKeydown)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', handleDocumentPointerDown)
  document.removeEventListener('keydown', handleDocumentKeydown)
})

// A desktop collapse transition changes the flyout's positioning context; close it deterministically.
watch(() => props.collapsed, () => closeMenu())

function editTheme() {
  open.value = false
  void themeEditor.start()
}

function goAccount() {
  open.value = false
  // 用户中心默认页指向"我的资产"（钱包），跟桌面端 AccountShell 的默认重定向对齐。
  // 资料设置等其它栏目通过左侧菜单切换。
  void router.push('/account/wallet')
}

const localeOptions: { value: LocaleCode; label: string }[] = [
  { value: 'zh-CN', label: '中文' },
  { value: 'en-US', label: 'EN' }
]

const themeOptions: { value: ThemeMode; icon: string; labelKey: string }[] = [
  { value: 'light', icon: 'i-lucide-sun', labelKey: 'userMenu.light' },
  { value: 'dark', icon: 'i-lucide-moon', labelKey: 'userMenu.dark' },
  { value: 'system', icon: 'i-lucide-monitor', labelKey: 'userMenu.system' }
]

function showAuth(mode: 'login' | 'register') {
  open.value = false
  void goToAuthPage(mode)
}

async function signOut() {
  open.value = false
  if (await logout()) feedback.success(t('feedback.actions.loggedOut'))
}
</script>

<template>
  <div ref="rootRef" class="relative bg-[var(--md-sys-color-surface-container-low)] p-3 text-[var(--md-sys-color-on-surface)]">
    <Transition name="user-panel">
      <div
        v-if="open"
        :id="panelId"
        data-testid="user-menu-panel"
        :class="[
          'user-menu-panel absolute bottom-[calc(100%+0.5rem)] z-[70] rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-high)] p-2 text-[var(--md-sys-color-on-surface)]',
          // 展开态：左右钉在容器内边距上，面板与触发按钮同宽对齐，不超出侧栏；
          // 折叠态：从图标栏右侧飞出（left-full），固定宽度。
          collapsed ? 'left-full ml-2 w-60' : 'left-3 right-3'
        ]"
      >
        <!-- 未登录：登录/注册入口 -->
        <div v-if="!isAuthenticated" class="mb-1 border-b border-slate-100 pb-2 dark:border-slate-800">
          <button
            data-testid="user-menu-login"
            type="button"
            class="relative flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-sm font-semibold text-blue-600 transition hover:bg-blue-50 dark:text-blue-300 dark:hover:bg-slate-800"
            @click="showAuth('login')"
          >
            <md-ripple />
            <UIcon name="i-lucide-log-in" class="size-4" />
            {{ t('userMenu.signInRegister') }}
          </button>
        </div>

        <!-- 已登录：个人中心入口 -->
        <button
          v-if="isAuthenticated"
          data-testid="user-menu-account"
          type="button"
          class="relative mb-2 flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-sm font-semibold text-slate-700 transition hover:bg-blue-50 hover:text-blue-600 dark:text-slate-100 dark:hover:bg-slate-800"
          @click="goAccount"
        >
          <md-ripple />
          <UIcon name="i-lucide-user-cog" class="size-4 text-blue-600 dark:text-blue-300" />
          {{ t('userMenu.profile') }}
        </button>

        <!-- 已登录：自定义主题（在当前页面上打开编辑器，改的时候整站实时跟着变） -->
        <button
          v-if="isAuthenticated"
          data-testid="user-menu-theme"
          type="button"
          class="relative mb-2 flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-sm font-semibold text-slate-700 transition hover:bg-blue-50 hover:text-blue-600 dark:text-slate-100 dark:hover:bg-slate-800"
          @click="editTheme"
        >
          <md-ripple />
          <UIcon name="i-lucide-palette" class="size-4 text-blue-600 dark:text-blue-300" />
          {{ t('userMenu.customizeTheme') }}
        </button>

        <!-- 语言切换：分段控件（无 label，自解释） -->
        <div class="border-t border-slate-100 pt-2 dark:border-slate-800">
          <div class="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800" role="group" aria-label="语言">
            <button
              v-for="opt in localeOptions"
              :key="opt.value"
              :data-testid="`locale-${opt.value}`"
              type="button"
              :class="[
                'relative h-7 rounded-md text-xs font-semibold transition',
                locale === opt.value
                  ? 'bg-white text-blue-600 shadow-sm dark:bg-slate-900 dark:text-blue-300'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              ]"
              @click="emit('changeLocale', opt.value)"
            >
              <md-ripple />
              {{ opt.label }}
            </button>
          </div>
        </div>

        <!-- 主题切换：图标分段控件（grid 三等分，任意语言下都单行） -->
        <div class="mt-1.5">
          <div class="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800" role="group" aria-label="主题">
            <button
              v-for="opt in themeOptions"
              :key="opt.value"
              :data-testid="`theme-${opt.value}`"
              type="button"
              :title="t(opt.labelKey)"
              :aria-label="t(opt.labelKey)"
              :aria-pressed="theme === opt.value"
              :class="[
                'relative flex h-7 items-center justify-center rounded-md transition',
                theme === opt.value
                  ? 'bg-white text-amber-600 shadow-sm dark:bg-slate-900 dark:text-amber-300'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              ]"
              @click="emit('changeTheme', opt.value)"
            >
              <md-ripple />
              <UIcon :name="opt.icon" class="size-3.5" />
            </button>
          </div>
        </div>

        <!-- 已登录：登出 -->
        <div v-if="isAuthenticated" class="mt-2 border-t border-slate-100 pt-1 dark:border-slate-800">
          <button
            data-testid="user-menu-logout"
            type="button"
            class="relative flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-sm text-slate-600 hover:bg-red-50 hover:text-red-600 dark:text-slate-300 dark:hover:bg-red-950/40 dark:hover:text-red-300"
            @click="signOut"
          >
            <md-ripple />
            <UIcon name="i-lucide-log-out" class="size-4" />
            {{ t('userMenu.logout') }}
          </button>
        </div>
      </div>
    </Transition>

    <!-- 触发按钮：头像 + 用户名 -->
    <button
      ref="triggerRef"
      data-testid="user-menu-trigger"
      type="button"
      class="user-menu-trigger w-full"
      :data-collapsed="String(collapsed)"
      :class="[
        'relative flex h-12 items-center justify-center rounded-full bg-transparent text-left text-[0.9375rem] text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-secondary-container)] hover:text-[var(--md-sys-color-on-secondary-container)]',
        collapsed ? 'gap-0 px-0' : 'gap-3 px-3'
      ]"
      :aria-label="isAuthenticated ? t('userMenu.account') : t('userMenu.signInRegister')"
      :aria-expanded="open"
      :aria-controls="panelId"
      @click="open = !open"
    >
      <md-ripple />
      <span
        data-testid="user-menu-avatar"
        class="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]"
      >
        <!-- 优先头像图片；缺失时显示占位 i-lucide-user 图标 -->
        <img
          v-if="isAuthenticated && avatarUrl"
          :src="avatarUrl"
          :alt="currentUser?.nickname"
          class="size-full object-cover"
        >
        <UIcon
          v-else
          :name="isAuthenticated ? 'i-lucide-user' : 'i-lucide-log-in'"
          class="size-4"
        />
      </span>
      <span
        :aria-hidden="collapsed ? 'true' : undefined"
        class="user-menu__detail min-w-0 flex-1"
        :class="{ 'user-menu__detail--rail': collapsed }"
      >
        <span class="block truncate font-semibold text-[var(--md-sys-color-on-surface)]">{{ isAuthenticated ? currentUser?.nickname : t('userMenu.signInRegister') }}</span>
        <span class="block truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ isAuthenticated ? `ID: ${currentUser?.id}` : t('userMenu.signedOutSubtitle') }}</span>
      </span>
      <UIcon
        :aria-hidden="collapsed ? 'true' : undefined"
        name="i-lucide-chevron-down"
        class="user-menu__chevron size-4 shrink-0 text-slate-400"
        :class="[open ? 'rotate-180' : '', collapsed ? 'user-menu__chevron--rail' : '']"
      />
    </button>
  </div>
</template>

<style scoped>
/*
 * md-ripple 未升级成自定义元素前只是个普通 inline 元素，在 flex 行里会被当成
 * 一个 0 宽子项、多吃一份 gap，水合瞬间文字会跳一下。先按它升级后的几何定住：
 * 绝对定位、铺满父级（父子都带圆角，涟漪自然裁成胶囊形）。
 */
md-ripple {
  position: absolute;
  inset: 0;
}

.user-menu-panel {
  box-shadow: 0 4px 8px 3px rgb(0 0 0 / 0.15), 0 1px 3px rgb(0 0 0 / 0.3);
}

/* Match sidebar sizing transitions while retaining a stable avatar element. */
.user-menu-trigger {
  transition:
    padding 300ms var(--md-motion-emphasized),
    gap 300ms var(--md-motion-emphasized),
    background-color 300ms ease-out,
    color 300ms ease-out;
}

.user-menu__detail {
  max-width: 100%;
  transition:
    max-width 300ms var(--md-motion-emphasized),
    opacity 200ms linear;
}

.user-menu__detail--rail {
  max-width: 0;
  opacity: 0;
}

.user-menu__chevron {
  transition:
    width 300ms var(--md-motion-emphasized),
    opacity 200ms linear,
    transform 300ms var(--md-motion-emphasized);
  overflow: hidden;
}

.user-menu__chevron--rail {
  width: 0;
  opacity: 0;
}

/* 弹窗：从下方向上划入（translateY 正值 → 0）+ 淡入，关闭时反向 */
.user-panel-enter-active,
.user-panel-leave-active {
  transition: opacity 200ms ease, transform 260ms cubic-bezier(0.32, 0.72, 0, 1);
}

.user-panel-enter-from,
.user-panel-leave-to {
  opacity: 0;
  transform: translateY(0.5rem);
}

@media (prefers-reduced-motion: reduce) {
  .user-panel-enter-active,
  .user-panel-leave-active,
  .user-menu-trigger,
  .user-menu__detail,
  .user-menu__chevron {
    transition: none;
  }
}
</style>
