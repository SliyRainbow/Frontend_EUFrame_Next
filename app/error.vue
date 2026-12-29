<script setup lang="ts">
import type { NuxtError } from 'nuxt/app'
import { computed, ref } from 'vue'
import { clearError, useHead, useI18n } from '#imports'
import UIcon from './components/ui/UIcon.vue'

type ErrorCategory = 'notFound' | 'forbidden' | 'serverError' | 'generic'
type SupportedLocale = 'zh-CN' | 'en-US'

interface ErrorCategoryCopy {
  eyebrow: string
  title: string
  description: string
  hint: string
}

interface ErrorPageFallbackCopy {
  brandName: string
  statusLabel: string
  notFound: ErrorCategoryCopy
  forbidden: ErrorCategoryCopy
  serverError: ErrorCategoryCopy
  generic: ErrorCategoryCopy
  actions: {
    returnHome: string
    tryAgain: string
    search: string
    helpCenter: string
  }
}

const FALLBACK_COPY: Record<SupportedLocale, ErrorPageFallbackCopy> = {
  'zh-CN': {
    brandName: 'EUFrame NEXT',
    statusLabel: '错误代码 {code}',
    notFound: {
      eyebrow: '页面未找到',
      title: '这里似乎走偏了方向',
      description: '您访问的页面不存在、已被移动，或链接地址有误。',
      hint: '可以返回首页继续浏览，或通过搜索与帮助中心快速找到目标内容。'
    },
    forbidden: {
      eyebrow: '访问受限',
      title: '您暂时无权访问此页面',
      description: '当前账号缺少访问该页面或资源所需的权限。',
      hint: '如果这是您的专属内容，请确认登录状态，或前往帮助中心了解访问规则。'
    },
    serverError: {
      eyebrow: '服务暂时不可用',
      title: '服务器开了一会儿小差',
      description: '页面暂时无法响应，我们正在处理问题。请稍后重试。',
      hint: '若多次重试仍无法恢复，可以先返回首页或查看帮助中心获取支持。'
    },
    generic: {
      eyebrow: '请求异常',
      title: '当前页面暂时无法打开',
      description: '处理您的请求时遇到意外情况，请稍后再试。',
      hint: '您可以尝试重新加载当前页面，或返回首页重新进入。'
    },
    actions: {
      returnHome: '返回首页',
      tryAgain: '重试',
      search: '搜索内容',
      helpCenter: '帮助中心'
    }
  },
  'en-US': {
    brandName: 'EUFrame NEXT',
    statusLabel: 'Error {code}',
    notFound: {
      eyebrow: 'Page not found',
      title: 'We could not find that page',
      description: 'The page you are looking for does not exist, was moved, or the link may be outdated.',
      hint: 'Head back home to keep exploring, or jump straight into Search or the Help Center.'
    },
    forbidden: {
      eyebrow: 'Access restricted',
      title: 'You do not have permission to view this page',
      description: 'Your current account does not have access to this page or resource.',
      hint: 'Check that you are signed in with the right account, or visit the Help Center for guidance.'
    },
    serverError: {
      eyebrow: 'Service temporarily unavailable',
      title: 'Something went wrong on our side',
      description: 'We ran into a temporary server issue while loading this page. Please try again shortly.',
      hint: 'If retrying does not resolve it, you can return home or check the Help Center.'
    },
    generic: {
      eyebrow: 'Request error',
      title: 'Unable to open this page right now',
      description: 'An unexpected error occurred while handling your request. Please try again.',
      hint: 'Try reloading this page, or return home to navigate from the start.'
    },
    actions: {
      returnHome: 'Return Home',
      tryAgain: 'Try Again',
      search: 'Search',
      helpCenter: 'Help Center'
    }
  }
}

const props = defineProps<{
  error?: Partial<NuxtError> | null
}>()

// Use i18n when hydrated, but never let a broken or uninitialized i18n context
// trigger a secondary error inside the error boundary.
let i18nContext: ReturnType<typeof useI18n> | null = null
try {
  i18nContext = useI18n()
} catch {
  i18nContext = null
}

function detectFallbackLocale(): SupportedLocale {
  const rawLocale = i18nContext?.locale?.value
    ?? (typeof document !== 'undefined' ? document.documentElement.lang : '')
    ?? (typeof navigator !== 'undefined' ? navigator.language : '')
  return typeof rawLocale === 'string' && rawLocale.toLowerCase().startsWith('en') ? 'en-US' : 'zh-CN'
}

function resolveFallbackText(key: string, values?: Record<string, string | number>): string {
  const locale = detectFallbackLocale()
  const path = key.replace(/^errorPage\./, '').split('.')
  let current: unknown = FALLBACK_COPY[locale]
  for (const segment of path) {
    if (!current || typeof current !== 'object') {
      current = undefined
      break
    }
    current = (current as Record<string, unknown>)[segment]
  }
  const template = typeof current === 'string' ? current : key
  if (!values) return template
  return template.replace(/\{(\w+)\}/g, (_, token: string) =>
    values[token] === undefined ? `{${token}}` : String(values[token])
  )
}

function safeTranslate(key: string, values?: Record<string, string | number>): string {
  if (i18nContext) {
    try {
      const exists = typeof i18nContext.te === 'function' ? i18nContext.te(key) : true
      if (exists) {
        const translated = values ? i18nContext.t(key, values) : i18nContext.t(key)
        if (typeof translated === 'string' && translated && translated !== key) {
          return translated
        }
      }
    } catch {
      // Fall back to bundled safe copy below.
    }
  }
  return resolveFallbackText(key, values)
}

const statusCode = computed<number>(() => {
  const raw = props.error?.statusCode ?? props.error?.status
  const parsed = typeof raw === 'number' ? raw : Number(raw)
  if (Number.isInteger(parsed) && parsed >= 400 && parsed <= 599) {
    return parsed
  }
  return 500
})

const errorCategory = computed<ErrorCategory>(() => {
  if (statusCode.value === 404) return 'notFound'
  if (statusCode.value === 403) return 'forbidden'
  if (statusCode.value >= 500) return 'serverError'
  return 'generic'
})

const categoryVisual = computed(() => {
  switch (errorCategory.value) {
    case 'notFound':
      return {
        icon: 'i-lucide-compass',
        badgeClass: 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]',
        codeClass: 'text-[var(--md-sys-color-primary)]'
      }
    case 'forbidden':
      return {
        icon: 'i-lucide-lock-keyhole',
        badgeClass: 'bg-[var(--md-sys-color-tertiary-container)] text-[var(--md-sys-color-on-tertiary-container)]',
        codeClass: 'text-[var(--md-sys-color-tertiary)]'
      }
    case 'serverError':
      return {
        icon: 'i-lucide-triangle-alert',
        badgeClass: 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]',
        codeClass: 'text-[var(--md-sys-color-error)]'
      }
    default:
      return {
        icon: 'i-lucide-circle-alert',
        badgeClass: 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]',
        codeClass: 'text-[var(--md-sys-color-secondary)]'
      }
  }
})

const copy = computed(() => {
  const category = errorCategory.value
  return {
    brandName: safeTranslate('errorPage.brandName'),
    statusLabel: safeTranslate('errorPage.statusLabel', { code: statusCode.value }),
    eyebrow: safeTranslate(`errorPage.${category}.eyebrow`),
    title: safeTranslate(`errorPage.${category}.title`),
    description: safeTranslate(`errorPage.${category}.description`),
    hint: safeTranslate(`errorPage.${category}.hint`),
    returnHome: safeTranslate('errorPage.actions.returnHome'),
    tryAgain: safeTranslate('errorPage.actions.tryAgain'),
    search: safeTranslate('errorPage.actions.search'),
    helpCenter: safeTranslate('errorPage.actions.helpCenter')
  }
})

try {
  useHead({
    title: computed(() => `${statusCode.value} · ${copy.value.title} - ${copy.value.brandName}`)
  })
} catch {
  // Ignore head failures inside the error boundary so rendering still succeeds.
}

const logoLoadFailed = ref(false)
const recovering = ref(false)

async function handleReturnHome() {
  if (recovering.value) return
  recovering.value = true
  try {
    await clearError({ redirect: '/' })
  } finally {
    recovering.value = false
  }
}

async function handleTryAgain() {
  if (recovering.value) return
  recovering.value = true
  try {
    await clearError()
  } finally {
    recovering.value = false
  }
}

async function handleNavigate(redirect: string) {
  if (recovering.value) return
  recovering.value = true
  try {
    await clearError({ redirect })
  } finally {
    recovering.value = false
  }
}
</script>

<template>
  <div
    data-testid="branded-error-page"
    :data-error-status="statusCode"
    :data-error-category="errorCategory"
    class="ef-error-page min-h-screen w-full flex flex-col bg-[var(--md-sys-color-surface)] text-[var(--md-sys-color-on-surface)]"
  >
    <header class="w-full max-w-4xl mx-auto px-5 sm:px-8 pt-6 pb-2 flex items-center justify-between gap-4">
      <a
        href="/"
        data-testid="error-brand-link"
        class="inline-flex items-center gap-2.5 rounded-full py-1.5 px-2 -mx-2 text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-primary)] transition-colors"
        @click.prevent="handleReturnHome"
      >
        <img
          v-if="!logoLoadFailed"
          src="/logo.svg"
          :alt="copy.brandName"
          class="h-7 w-auto max-w-[9rem] object-contain"
          @error="logoLoadFailed = true"
        >
        <span
          v-else
          class="inline-flex size-8 items-center justify-center rounded-full bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]"
          aria-hidden="true"
        >
          <UIcon name="i-lucide-sparkles" class="size-4" />
        </span>
        <span class="text-sm font-semibold tracking-wide text-[var(--md-sys-color-on-surface)]">
          {{ copy.brandName }}
        </span>
      </a>

      <span
        data-testid="error-status-pill"
        class="inline-flex items-center rounded-full px-3 py-1 text-xs font-medium tracking-wide"
        :class="categoryVisual.badgeClass"
      >
        {{ copy.statusLabel }}
      </span>
    </header>

    <main class="flex-1 w-full max-w-4xl mx-auto px-5 sm:px-8 py-8 sm:py-12 flex items-center justify-center">
      <section
        role="alert"
        aria-live="polite"
        class="w-full max-w-xl rounded-[var(--md-sys-shape-extra-large)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] dark:bg-[var(--md-sys-color-surface-container-low)] px-6 py-8 sm:px-10 sm:py-10 text-center"
      >
        <div class="flex flex-col items-center gap-4">
          <div
            class="inline-flex size-16 items-center justify-center rounded-full"
            :class="categoryVisual.badgeClass"
            aria-hidden="true"
          >
            <UIcon :name="categoryVisual.icon" class="size-8" />
          </div>

          <div class="flex flex-col items-center gap-1.5">
            <p
              data-testid="error-status-code"
              class="text-5xl sm:text-6xl font-bold tracking-tight tabular-nums leading-none"
              :class="categoryVisual.codeClass"
            >
              {{ statusCode }}
            </p>
            <p class="text-xs font-semibold uppercase tracking-widest text-[var(--md-sys-color-on-surface-variant)]">
              {{ copy.eyebrow }}
            </p>
          </div>

          <div class="max-w-md space-y-2.5">
            <h1
              data-testid="error-title"
              class="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--md-sys-color-on-surface)]"
            >
              {{ copy.title }}
            </h1>
            <p
              data-testid="error-description"
              class="text-sm sm:text-base leading-6 text-[var(--md-sys-color-on-surface-variant)]"
            >
              {{ copy.description }}
            </p>
            <p class="text-xs sm:text-sm leading-5 text-[var(--md-sys-color-on-surface-variant)]/85">
              {{ copy.hint }}
            </p>
          </div>
        </div>

        <div class="mt-8 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            data-testid="error-action-home"
            :disabled="recovering"
            class="ui-action ui-action--filled px-5"
            @click="handleReturnHome"
          >
            <UIcon name="i-lucide-house" class="size-4" aria-hidden="true" />
            <span>{{ copy.returnHome }}</span>
          </button>

          <button
            type="button"
            data-testid="error-action-retry"
            :disabled="recovering"
            class="ui-action ui-action--tonal px-5"
            @click="handleTryAgain"
          >
            <UIcon name="i-lucide-refresh-cw" class="size-4" aria-hidden="true" />
            <span>{{ copy.tryAgain }}</span>
          </button>
        </div>

        <nav
          aria-label="Recovery links"
          class="mt-8 pt-6 border-t border-[var(--md-sys-color-outline-variant)]/70 flex flex-wrap items-center justify-center gap-2 sm:gap-3"
        >
          <a
            href="/search"
            data-testid="error-link-search"
            class="ui-action ui-action--text"
            @click.prevent="handleNavigate('/search')"
          >
            <UIcon name="i-lucide-search" class="size-4" aria-hidden="true" />
            <span>{{ copy.search }}</span>
          </a>

          <a
            href="/docs"
            data-testid="error-link-docs"
            class="ui-action ui-action--text"
            @click.prevent="handleNavigate('/docs')"
          >
            <UIcon name="i-lucide-book-open-text" class="size-4" aria-hidden="true" />
            <span>{{ copy.helpCenter }}</span>
          </a>
        </nav>
      </section>
    </main>
  </div>
</template>

<style scoped>
.ef-error-page {
  background-image:
    radial-gradient(
      42rem 26rem at 15% 0%,
      color-mix(in srgb, var(--md-sys-color-primary) 10%, transparent),
      transparent 70%
    ),
    radial-gradient(
      36rem 24rem at 88% 100%,
      color-mix(in srgb, var(--md-sys-color-tertiary) 9%, transparent),
      transparent 72%
    );
}
</style>
