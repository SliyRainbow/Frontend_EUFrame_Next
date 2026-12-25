<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { preloadRouteComponents, useI18n, useRoute, useRouter } from '#imports'
import type { AppShellMode, LocaleCode, ThemeMode } from '../../types/layout'
import { useAuthDialog } from '../../composables/auth/useAuthDialog'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useMerchantWorkspace } from '../../composables/commerce/useMerchantWorkspace'
import { useForumModeration } from '../../composables/forum/useForumModeration'
import { useSiteSettings } from '../../composables/system/useSiteSettings'
import { useThemeEditor } from '../../composables/theme/useThemeEditor'
import { useCurrentUserProfile } from '../../composables/user/useCurrentUserProfile'
import { useFeedback } from '../../composables/ui/useFeedback'
import { safeImageUrl } from '../../utils/safeUrl'

const props = withDefaults(defineProps<{
  collapsed: boolean
  locale: LocaleCode
  theme: ThemeMode
  mode?: AppShellMode
}>(), {
  mode: 'public'
})

const emit = defineEmits<{
  changeLocale: [locale: LocaleCode]
  changeTheme: [theme: ThemeMode]
  navigate: []
}>()

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const open = ref(false)
const rootRef = ref<HTMLElement | null>(null)
const triggerRef = ref<HTMLButtonElement | null>(null)
const panelId = `user-menu-panel-${useId()}`
const { currentUser, isAuthenticated, isBackoffice, isAdministrator, logout } = useAuthSession()
const { profile } = useCurrentUserProfile()
const { openAuthDialog } = useAuthDialog()
const merchantWorkspace = useMerchantWorkspace()
const forumModeration = useForumModeration()
const siteSettings = useSiteSettings()
const feedback = useFeedback()
const themeEditor = useThemeEditor()

/**
 * 头像 URL：优先用 useCurrentUserProfile 的完整资料里的 avatar
 * （账号页改头像后能立即同步到侧栏），fallback 到 useAuthSession 的轻量字段。
 */
const avatarUrl = computed(() => safeImageUrl(profile.value?.avatar ?? currentUser.value?.avatarUrl ?? ''))

const canCustomizeTheme = computed(() =>
  props.mode !== 'admin' && props.mode !== 'merchant' && siteSettings.isModuleEnabled('userTheme'))
const showAdminConsole = computed(() => isAuthenticated.value && isAdministrator.value && props.mode !== 'admin')
const showReviewConsole = computed(() => isAuthenticated.value && isBackoffice.value && !isAdministrator.value && props.mode !== 'admin')
const showForumModeration = computed(() =>
  isAuthenticated.value && !isBackoffice.value && siteSettings.isModuleEnabled('community') && forumModeration.hasAnyAuthority.value)
const showMerchantConsole = computed(() =>
  isAuthenticated.value && siteSettings.isModuleEnabled('market') && merchantWorkspace.isMerchant.value && props.mode !== 'merchant')

function probeCapabilities(forceIfUnapproved = false) {
  if (!isAuthenticated.value) return
  if (siteSettings.isModuleEnabled('market')) {
    if (forceIfUnapproved && !merchantWorkspace.isMerchant.value) {
      void merchantWorkspace.refresh()
    } else {
      void merchantWorkspace.ensureLoaded()
    }
  }
  if (!isBackoffice.value && siteSettings.isModuleEnabled('community')) {
    void forumModeration.load()
  }
}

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
  probeCapabilities()
  document.addEventListener('pointerdown', handleDocumentPointerDown)
  document.addEventListener('keydown', handleDocumentKeydown)
})

watch(isAuthenticated, (signedIn) => {
  if (signedIn) probeCapabilities()
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', handleDocumentPointerDown)
  document.removeEventListener('keydown', handleDocumentKeydown)
})

// A desktop collapse transition changes the flyout's positioning context; close it deterministically.
watch(() => props.collapsed, () => closeMenu())

function prefetchMenuDestinations() {
  if (!isAuthenticated.value) return
  const targets = ['/account/wallet']
  if (props.mode !== 'public') targets.push('/')
  if (showAdminConsole.value || showReviewConsole.value) targets.push('/admin')
  else if (showForumModeration.value) targets.push('/community/moderation')
  if (showMerchantConsole.value) targets.push('/merchant')
  for (const target of targets) {
    void preloadRouteComponents(target).catch(() => {})
  }
}

function toggleMenu() {
  open.value = !open.value
  if (open.value) {
    probeCapabilities(true)
    prefetchMenuDestinations()
  }
}

function navigateToRoute(path: string) {
  open.value = false
  emit('navigate')
  void router.push(path)
}

function editTheme() {
  open.value = false
  void themeEditor.start()
}

function goAccount() {
  // 用户中心默认页指向"我的资产"（钱包），跟桌面端 AccountShell 的默认重定向对齐。
  navigateToRoute('/account/wallet')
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
  openAuthDialog(mode)
}

function isProtectedUserRoute(path: string): boolean {
  return props.mode !== 'public'
    || path === '/account'
    || path.startsWith('/account/')
    || path === '/market/cart'
    || path === '/market/checkout'
    || path === '/market/orders'
    || path.startsWith('/market/orders/')
}

async function signOut() {
  open.value = false
  if (await logout()) {
    feedback.success(t('feedback.actions.loggedOut'))
    if (isProtectedUserRoute(route.path)) {
      await router.replace('/')
    }
  }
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
          'user-menu-panel absolute bottom-[calc(100%+0.5rem)] z-[70] rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)] p-2 text-[var(--md-sys-color-on-surface)]',
          // 展开态：左右钉在容器内边距上，面板与触发按钮同宽对齐，不超出侧栏；
          // 折叠态：从图标栏右侧飞出（left-full），固定宽度。
          collapsed ? 'left-full ml-2 w-60' : 'left-3 right-3'
        ]"
      >
        <!-- 未登录：登录/注册入口 -->
        <div v-if="!isAuthenticated" class="mb-1.5 border-b border-[var(--md-sys-color-outline-variant)] pb-2">
          <button
            data-testid="user-menu-login"
            type="button"
            class="user-menu-entry text-[var(--md-sys-color-primary)]"
            @click="showAuth('login')"
          >
            <md-ripple />
            <UIcon name="i-lucide-log-in" class="size-4 shrink-0" />
            <span class="truncate">{{ t('userMenu.signInRegister') }}</span>
          </button>
        </div>

        <!-- 已登录：工作台返回、个人中心与角色权限入口 -->
        <div v-if="isAuthenticated" class="mb-1.5 space-y-1">
          <button
            v-if="mode !== 'public'"
            data-testid="user-menu-return-home"
            type="button"
            class="user-menu-entry"
            @click="navigateToRoute('/')"
          >
            <md-ripple />
            <UIcon name="i-lucide-house" class="size-4 shrink-0 text-[var(--md-sys-color-primary)]" />
            <span class="truncate">{{ t('topbar.returnHome') }}</span>
          </button>

          <button
            data-testid="user-menu-account"
            type="button"
            class="user-menu-entry"
            @click="goAccount"
          >
            <md-ripple />
            <UIcon name="i-lucide-user-cog" class="size-4 shrink-0 text-[var(--md-sys-color-primary)]" />
            <span class="truncate">{{ t('userMenu.profile') }}</span>
          </button>

          <button
            v-if="showAdminConsole"
            data-testid="user-menu-admin"
            type="button"
            class="user-menu-entry"
            @click="navigateToRoute('/admin')"
          >
            <md-ripple />
            <UIcon name="i-lucide-shield-check" class="size-4 shrink-0 text-[var(--md-sys-color-primary)]" />
            <span class="truncate">{{ t('userMenu.adminConsole') }}</span>
          </button>

          <button
            v-else-if="showReviewConsole"
            data-testid="user-menu-review"
            type="button"
            class="user-menu-entry"
            @click="navigateToRoute('/admin')"
          >
            <md-ripple />
            <UIcon name="i-lucide-file-check" class="size-4 shrink-0 text-[var(--md-sys-color-primary)]" />
            <span class="truncate">{{ t('userMenu.reviewConsole') }}</span>
          </button>

          <button
            v-else-if="showForumModeration"
            data-testid="user-menu-moderation"
            type="button"
            class="user-menu-entry"
            @click="navigateToRoute('/community/moderation')"
          >
            <md-ripple />
            <UIcon name="i-lucide-clipboard-check" class="size-4 shrink-0 text-[var(--md-sys-color-primary)]" />
            <span class="truncate">{{ t('userMenu.forumModeration') }}</span>
          </button>

          <button
            v-if="showMerchantConsole"
            data-testid="user-menu-merchant"
            type="button"
            class="user-menu-entry"
            @click="navigateToRoute('/merchant')"
          >
            <md-ripple />
            <UIcon name="i-lucide-store" class="size-4 shrink-0 text-[var(--md-sys-color-primary)]" />
            <span class="truncate">{{ t('userMenu.merchantConsole') }}</span>
          </button>

          <button
            v-if="canCustomizeTheme"
            data-testid="user-menu-theme"
            type="button"
            class="user-menu-entry"
            @click="editTheme"
          >
            <md-ripple />
            <UIcon name="i-lucide-palette" class="size-4 shrink-0 text-[var(--md-sys-color-primary)]" />
            <span class="truncate">{{ t('userMenu.customizeTheme') }}</span>
          </button>
        </div>

        <!-- 语言切换：分段控件 -->
        <div :class="isAuthenticated ? 'border-t border-[var(--md-sys-color-outline-variant)] pt-2' : ''">
          <div class="grid grid-cols-2 gap-1 rounded-lg bg-[var(--md-sys-color-surface-container-highest)] p-0.5" role="group" :aria-label="t('userMenu.language')">
            <button
              v-for="opt in localeOptions"
              :key="opt.value"
              :data-testid="`locale-${opt.value}`"
              type="button"
              :class="[
                'relative h-7 rounded-md text-xs font-semibold transition',
                locale === opt.value
                  ? 'bg-[var(--md-sys-color-surface)] text-[var(--md-sys-color-primary)] shadow-sm'
                  : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
              ]"
              @click="emit('changeLocale', opt.value)"
            >
              <md-ripple />
              {{ opt.label }}
            </button>
          </div>
        </div>

        <!-- 主题切换：图标分段控件 -->
        <div class="mt-1.5">
          <div class="grid grid-cols-3 gap-1 rounded-lg bg-[var(--md-sys-color-surface-container-highest)] p-0.5" role="group" :aria-label="t('userMenu.theme')">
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
                  ? 'bg-[var(--md-sys-color-surface)] text-[var(--md-custom-color-warning)] shadow-sm'
                  : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
              ]"
              @click="emit('changeTheme', opt.value)"
            >
              <md-ripple />
              <UIcon :name="opt.icon" class="size-3.5" />
            </button>
          </div>
        </div>

        <!-- 已登录：登出 -->
        <div v-if="isAuthenticated" class="mt-2 border-t border-[var(--md-sys-color-outline-variant)] pt-1">
          <button
            data-testid="user-menu-logout"
            type="button"
            class="user-menu-entry user-menu-entry--danger"
            @click="signOut"
          >
            <md-ripple />
            <UIcon name="i-lucide-log-out" class="size-4 shrink-0" />
            <span class="truncate">{{ t('userMenu.logout') }}</span>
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
      @click="toggleMenu"
    >
      <md-ripple />
      <span
        data-testid="user-menu-avatar"
        class="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]"
      >
        <img
          v-if="isAuthenticated && avatarUrl"
          loading="lazy"
          decoding="async"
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
        class="user-menu__chevron size-4 shrink-0 text-[var(--md-sys-color-on-surface-variant)]"
        :class="[open ? 'rotate-180' : '', collapsed ? 'user-menu__chevron--rail' : '']"
      />
    </button>
  </div>
</template>

<style scoped>
.user-menu-panel {
  box-shadow: 0 4px 8px 3px rgb(0 0 0 / 0.15), 0 1px 3px rgb(0 0 0 / 0.3);
}

.user-menu-entry {
  position: relative;
  display: flex;
  height: 2.25rem;
  width: 100%;
  align-items: center;
  gap: 0.5rem;
  border-radius: var(--md-sys-shape-small);
  padding: 0 0.625rem;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--md-sys-color-on-surface);
  transition: background-color 160ms ease, color 160ms ease;
}

.user-menu-entry:hover {
  background-color: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
}

.user-menu-entry--danger {
  font-weight: 500;
  color: var(--md-sys-color-on-surface-variant);
}

.user-menu-entry--danger:hover {
  background-color: var(--md-sys-color-error-container) !important;
  color: var(--md-sys-color-on-error-container) !important;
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
