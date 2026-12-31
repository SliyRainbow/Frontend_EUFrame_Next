<script setup lang="ts">
/**
 * 标准 OAuth 2.0 授权码 + PKCE（S256）用户授权确认页。
 *
 * 未登录时在当前卡片内直接承载第一方 AuthPanel（支持密码与 QQ 登录且不离开授权上下文）；
 * 登录后立即向后端校验 client_id、PKCE 参数与精确登记的 redirect_uri，非法请求原地阻断绝不执行外部重定向。
 */
import { computed, ref, watch } from 'vue'
import { useI18n, useRoute, useRuntimeConfig } from '#imports'
import AuthPanel from '../../components/auth/AuthPanel.vue'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { parseAuthModeQuery, type AuthMode } from '../../composables/auth/useAuthDialog'
import { useRequestScope } from '../../composables/ui/useRequestScope'
import { useSeo } from '../../composables/ui/useSeo'
import {
  decideOAuthAuthorization,
  inspectOAuthAuthorization,
  isVerifiedOAuthRedirectTarget,
  type OAuthAuthorizationPrompt,
  type OAuthInspectQuery
} from '../../features/user/api/oauthAuthorizations'
import { ApiError } from '../../services/http'
import { resolveErrorMessage } from '../../utils/errorMessage'

const { t } = useI18n()
const route = useRoute()
const apiBase = useRuntimeConfig().public.apiBase as string
const { currentUser, isAuthenticated, bootRefreshPending, sessionKey, logout } = useAuthSession()

const authMode = ref<AuthMode>(parseAuthModeQuery(route.query.auth_mode) ?? 'login')
const inspecting = ref(false)
const submittingDecision = ref<'approve' | 'deny' | null>(null)
const isSubmitting = computed(() => submittingDecision.value !== null)
const prompt = ref<OAuthAuthorizationPrompt | null>(null)
const inspectError = ref('')
const decisionError = ref('')

const reads = useRequestScope(sessionKey)

useSeo({ title: () => t('developer.oauth.pageTitle'), robots: 'noindex,nofollow' })

function queryText(value: unknown, fallback = ''): string {
  const item = Array.isArray(value) ? value[0] : value
  return typeof item === 'string' ? item.trim() : fallback
}

const oauthParams = computed<OAuthInspectQuery & { state?: string }>(() => ({
  clientId: queryText(route.query.client_id),
  redirectUri: queryText(route.query.redirect_uri),
  responseType: queryText(route.query.response_type, 'code'),
  codeChallenge: queryText(route.query.code_challenge),
  codeChallengeMethod: queryText(route.query.code_challenge_method, 'S256'),
  state: queryText(route.query.state) || undefined
}))

const authPanelRedirect = computed(() => {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(route.query)) {
    if (key === 'auth_mode' || value == null) continue
    for (const entry of Array.isArray(value) ? value : [value]) {
      if (typeof entry === 'string') search.append(key, entry)
    }
  }
  const query = search.toString()
  return query ? `${route.path}?${query}` : route.path
})

const callbackTargetLabel = computed(() => {
  const raw = prompt.value?.redirectUri ?? ''
  if (!raw) return ''
  try {
    const parsed = new URL(raw)
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.origin
    }
    return `${parsed.protocol}//${parsed.host || parsed.pathname}`
  } catch {
    return raw
  }
})

async function verifyRequest() {
  if (import.meta.server || bootRefreshPending?.value) {
    return
  }
  if (!isAuthenticated.value) {
    prompt.value = null
    inspectError.value = ''
    inspecting.value = false
    return
  }

  const params = oauthParams.value
  if (!params.clientId || !params.redirectUri || !params.codeChallenge) {
    prompt.value = null
    inspectError.value = t('developer.oauth.invalidRequest')
    inspecting.value = false
    return
  }

  const request = reads.begin(true)
  inspecting.value = true
  inspectError.value = ''
  decisionError.value = ''
  try {
    const verified = await inspectOAuthAuthorization({
      clientId: params.clientId,
      redirectUri: params.redirectUri,
      responseType: params.responseType,
      codeChallenge: params.codeChallenge,
      codeChallengeMethod: params.codeChallengeMethod
    }, { apiBase, signal: request.signal })
    if (request.current()) {
      prompt.value = verified
    }
  } catch (error) {
    if (error instanceof ApiError) error.silent = true
    if (request.current()) {
      prompt.value = null
      inspectError.value = resolveErrorMessage(error, t, 'developer.oauth.invalidRequest')
    }
  } finally {
    if (request.current()) inspecting.value = false
    request.finish()
  }
}

async function submitDecision(approved: boolean) {
  if (submittingDecision.value !== null || !prompt.value) return
  submittingDecision.value = approved ? 'approve' : 'deny'
  decisionError.value = ''
  try {
    const expectedRedirectUri = prompt.value.redirectUri
    const params = oauthParams.value
    const result = await decideOAuthAuthorization({
      clientId: params.clientId,
      redirectUri: params.redirectUri,
      responseType: params.responseType,
      codeChallenge: params.codeChallenge,
      codeChallengeMethod: params.codeChallengeMethod,
      state: params.state,
      approved
    }, { apiBase })
    if (result.redirectTo) {
      if (!isVerifiedOAuthRedirectTarget(result.redirectTo, expectedRedirectUri)) {
        decisionError.value = t('developer.oauth.invalidRequest')
        submittingDecision.value = null
        return
      }
      if (typeof window !== 'undefined') {
        window.location.assign(result.redirectTo)
      }
      return
    }
    submittingDecision.value = null
  } catch (error) {
    if (error instanceof ApiError) error.silent = true
    decisionError.value = resolveErrorMessage(error, t, 'developer.oauth.decisionFailed')
    submittingDecision.value = null
  }
}

async function handleSwitchAccount() {
  if (submittingDecision.value !== null) return
  await logout()
  authMode.value = 'login'
}

watch(() => route.query.auth_mode, (value) => {
  authMode.value = parseAuthModeQuery(value) ?? 'login'
})

watch(
  [isAuthenticated, () => Boolean(bootRefreshPending?.value), sessionKey, () => route.fullPath],
  () => {
    if (!import.meta.server && !bootRefreshPending?.value) {
      void verifyRequest()
    }
  },
  { immediate: true }
)
</script>

<template>
  <div class="mx-auto flex min-h-[calc(100dvh-9rem)] w-full max-w-lg items-center justify-center px-4 py-8">
    <section
      data-testid="oauth-authorize-card"
      class="w-full rounded-[var(--md-sys-shape-extra-large)] border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-low)] p-6 shadow-sm sm:p-8"
    >
      <div
        v-if="bootRefreshPending || inspecting || (isAuthenticated && !prompt && !inspectError)"
        data-testid="oauth-authorize-loading"
        class="flex flex-col items-center justify-center gap-3 py-10 text-center"
        role="status"
      >
        <span class="size-8 animate-spin rounded-full border-2 border-[var(--md-sys-color-primary)] border-t-transparent" />
        <p class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('developer.oauth.validating') }}
        </p>
      </div>

      <div v-else-if="!isAuthenticated" class="space-y-5">
        <div class="flex items-start gap-3 rounded-2xl bg-[var(--md-sys-color-secondary-container)]/75 p-4 text-xs leading-relaxed text-[var(--md-sys-color-on-secondary-container)]">
          <UIcon name="i-lucide-shield-check" class="mt-0.5 size-4 shrink-0 text-[var(--md-sys-color-primary)]" />
          <p>{{ t('developer.oauth.signInPrompt') }}</p>
        </div>

        <AuthPanel
          :mode="authMode"
          :redirect="authPanelRedirect"
          @mode-change="authMode = $event"
        />
      </div>

      <div
        v-else-if="inspectError || !prompt"
        data-testid="oauth-authorize-error"
        class="space-y-4 text-center"
        role="alert"
      >
        <div class="mx-auto grid size-12 place-items-center rounded-2xl bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]">
          <UIcon name="i-lucide-shield-alert" class="size-6" />
        </div>
        <div class="space-y-1.5">
          <h1 class="text-lg font-bold text-[var(--md-sys-color-on-surface)]">
            {{ t('developer.oauth.invalidTitle') }}
          </h1>
          <p class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
            {{ inspectError || t('developer.oauth.invalidRequest') }}
          </p>
        </div>
        <div class="pt-2">
          <NuxtLink
            to="/"
            class="inline-flex h-10 items-center justify-center rounded-full bg-[var(--md-sys-color-secondary-container)] px-5 text-sm font-semibold text-[var(--md-sys-color-on-secondary-container)] transition hover:opacity-90"
          >
            {{ t('developer.oauth.backHome') }}
          </NuxtLink>
        </div>
      </div>

      <div v-else data-testid="oauth-authorize-consent" class="space-y-5">
        <header class="space-y-2 text-center">
          <div class="mx-auto grid size-12 place-items-center rounded-2xl bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]">
            <UIcon name="i-lucide-key-round" class="size-6" />
          </div>
          <h1 class="text-xl font-bold leading-snug text-[var(--md-sys-color-on-surface)]">
            {{ t('developer.oauth.requestHeading', { app: prompt.applicationName }) }}
          </h1>
          <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('developer.oauth.developerLabel', { owner: prompt.ownerNickname || prompt.ownerUsername }) }}
          </p>
        </header>

        <div class="flex items-center justify-between gap-3 rounded-2xl bg-[var(--md-sys-color-surface-container)] px-4 py-3">
          <div class="min-w-0">
            <p class="text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('developer.oauth.currentAccount') }}
            </p>
            <p class="truncate text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
              {{ currentUser?.nickname || currentUser?.username }}
            </p>
          </div>
          <md-text-button type="button" :disabled="isSubmitting" @click="handleSwitchAccount">
            {{ t('developer.oauth.switchAccount') }}
          </md-text-button>
        </div>

        <div class="space-y-3 rounded-2xl bg-[var(--md-sys-color-surface-container-lowest)] p-4 ring-1 ring-[var(--md-sys-color-outline-variant)]/50">
          <div class="space-y-1.5">
            <p class="text-xs font-semibold text-[var(--md-sys-color-on-surface)]">
              {{ t('developer.oauth.permissionsTitle') }}
            </p>
            <div class="flex items-start gap-2 text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
              <UIcon name="i-lucide-check-circle-2" class="mt-0.5 size-4 shrink-0 text-[var(--md-sys-color-primary)]" />
              <span>{{ t('developer.oauth.allowProfileAndContent') }}</span>
            </div>
          </div>

          <div class="space-y-1.5 border-t border-[var(--md-sys-color-outline-variant)]/40 pt-3">
            <p class="text-xs font-semibold text-[var(--md-sys-color-on-surface)]">
              {{ t('developer.oauth.boundariesTitle') }}
            </p>
            <ul class="space-y-1.5 text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
              <li class="flex items-start gap-2">
                <UIcon name="i-lucide-lock" class="mt-0.5 size-4 shrink-0 text-[var(--md-sys-color-on-surface-variant)]" />
                <span>{{ t('developer.oauth.denyPasswordAndEmail') }}</span>
              </li>
              <li class="flex items-start gap-2">
                <UIcon name="i-lucide-lock" class="mt-0.5 size-4 shrink-0 text-[var(--md-sys-color-on-surface-variant)]" />
                <span>{{ t('developer.oauth.denyAdminAndTokens') }}</span>
              </li>
            </ul>
          </div>
        </div>

        <div class="space-y-1 text-center text-xs text-[var(--md-sys-color-on-surface-variant)]">
          <p class="break-all font-mono">
            {{ t('developer.oauth.callbackOrigin', { target: callbackTargetLabel }) }}
          </p>
          <p v-if="prompt.previouslyAuthorized" class="text-[var(--md-sys-color-primary)]">
            {{ t('developer.oauth.previouslyAuthorized') }}
          </p>
        </div>

        <p
          v-if="decisionError"
          role="alert"
          class="rounded-xl bg-[var(--md-sys-color-error-container)] px-4 py-2.5 text-xs text-[var(--md-sys-color-on-error-container)]"
        >
          {{ decisionError }}
        </p>

        <div class="grid grid-cols-2 gap-3 pt-1">
          <md-outlined-button
            data-testid="oauth-deny-btn"
            type="button"
            :disabled="isSubmitting"
            @click="submitDecision(false)"
          >
            {{ submittingDecision === 'deny' ? t('developer.oauth.denying') : t('developer.oauth.deny') }}
          </md-outlined-button>

          <md-filled-button
            data-testid="oauth-approve-btn"
            type="button"
            :disabled="isSubmitting"
            @click="submitDecision(true)"
          >
            {{ submittingDecision === 'approve' ? t('developer.oauth.approving') : t('developer.oauth.approve') }}
          </md-filled-button>
        </div>
      </div>
    </section>
  </div>
</template>
