<script setup lang="ts">
/**
 * 内容分级受限的引导界面（后端 403 + 40331）。
 *
 * 刻意不接收也不渲染任何文章信息（标题/封面/摘要）——后端的 403 响应体本来就不含它们，
 * 这里若从别处（feed 缓存、路由 state）拼出来展示，等于在前端把门禁凿开一条缝。
 * 文案按登录态分两种：游客引导登录（登录后默认分级更高），已登录用户引导去用户中心开通内容通行证。
 */
import { useI18n } from '#imports'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useAuthNavigation } from '../../../composables/auth/useAuthNavigation'

const { t } = useI18n()
const { isAuthenticated } = useAuthSession()
const { goToAuthPage } = useAuthNavigation()
</script>

<template>
  <div
    data-testid="content-rating-gate"
    class="flex w-full max-w-2xl flex-col items-center gap-5 rounded-[var(--md-sys-shape-extra-large)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] px-6 py-14 text-center text-[var(--md-sys-color-on-surface)] sm:px-10 sm:py-16"
  >
    <div class="flex size-14 items-center justify-center rounded-full bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]">
      <UIcon name="i-lucide-shield-alert" class="size-7" />
    </div>
    <div class="space-y-1.5">
      <h2 class="text-lg font-bold text-[var(--md-sys-color-on-surface)]">
        {{ t('ratingGate.title') }}
      </h2>
      <p class="max-w-md text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
        {{ isAuthenticated ? t('ratingGate.memberHint') : t('ratingGate.guestHint') }}
      </p>
    </div>
    <NuxtLink
      v-if="isAuthenticated"
      data-testid="content-rating-gate-pass"
      to="/account/content-pass"
      class="rounded-full bg-[var(--md-sys-color-primary)] px-5 py-2 text-sm font-semibold text-[var(--md-sys-color-on-primary)] transition hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-primary)]"
    >
      {{ t('ratingGate.getPass') }}
    </NuxtLink>
    <button
      v-else
      data-testid="content-rating-gate-login"
      type="button"
      class="rounded-full bg-[var(--md-sys-color-primary)] px-5 py-2 text-sm font-semibold text-[var(--md-sys-color-on-primary)] transition hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-primary)]"
      @click="goToAuthPage('login')"
    >
      {{ t('ratingGate.login') }}
    </button>
  </div>
</template>
