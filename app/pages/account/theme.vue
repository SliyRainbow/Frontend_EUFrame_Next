<script setup lang="ts">
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
/**
 * 我的主题：一个只给自己看的整站外观——配色、字体、背景，以及侧栏、顶栏和首页怎么排。
 * 别人看自己的主页，仍是站点默认的样子。
 *
 * 编辑在右边的抽屉里进行，整站实时跟着变；这一页看现在用的是什么，暂停或继续使用，导出成文件备份，
 * 从文件导入（进编辑器，保存才生效），或者删掉、回到站点默认。
 */
import { onMounted, ref, watch } from 'vue'
import { definePageMeta, useI18n, useRuntimeConfig } from '#imports'
import ModalDialog from '../../components/ui/ModalDialog.vue'
import ThemeSummaryCard from '../../components/theme/ThemeSummaryCard.vue'
import { useThemeEditor } from '../../composables/theme/useThemeEditor'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useCurrentUserProfile } from '../../composables/user/useCurrentUserProfile'
import { useSeo } from '../../composables/ui/useSeo'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useRequestScope } from '../../composables/ui/useRequestScope'
import { ApiError } from '../../services/http'
import { fetchMyTheme, resetMyTheme, saveMyTheme, type MyTheme } from '../../features/theme/api/theme'
import { parseThemeFile, THEME_FILE_MAX_BYTES, THEME_FILE_NAME, themeFileOf } from '../../features/theme/model/file'

definePageMeta({ middleware: 'auth' })

const { t } = useI18n()
const apiBase = useRuntimeConfig().public.apiBase as string | undefined
const feedback = useFeedback()
const profile = useCurrentUserProfile()
const editor = useThemeEditor()
const { sessionKey, isAuthenticated } = useAuthSession()
const reads = useRequestScope(sessionKey)
const writes = useRequestScope(sessionKey)
const imports = useRequestScope(sessionKey)

useSeo({ title: () => t('theme.page.title'), robots: 'noindex,nofollow' })

const mine = ref<MyTheme | null>(null)
const loaded = ref(false)
const loading = ref(false)
const failed = ref(false)
const busy = ref(false)
const confirmingReset = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)
watch(sessionKey, () => {
  mine.value = null
  loaded.value = loading.value = failed.value = busy.value = confirmingReset.value = false
}, { flush: 'sync' })
watch(sessionKey, () => { if (isAuthenticated.value) void load() })

async function load() {
  const request = reads.begin(true)
  if (!request.current()) return
  loading.value = true
  failed.value = false
  try {
    const result = await fetchMyTheme({ apiBase, signal: request.signal })
    if (!request.current()) return
    mine.value = result
    loaded.value = true
  } catch (error) {
    if (request.current()) failed.value = true
    else if (error instanceof ApiError) error.silent = true
  } finally {
    if (request.current()) loading.value = false
    request.finish()
  }
}

/** 暂停：设置留着，整站回到站点默认；继续：再用起来。 */
async function setEnabled(enabled: boolean) {
  if (!mine.value || busy.value) return
  const request = writes.begin()
  if (!request.current()) return
  busy.value = true
  try {
    const result = await saveMyTheme({ enabled, settings: mine.value.settings }, { apiBase, signal: request.signal })
    if (!request.current()) return
    reads.invalidate()
    mine.value = result
    profile.setTheme(enabled ? mine.value.settings : null)
    feedback.success(t(enabled ? 'theme.page.resumed' : 'theme.page.paused'))
  } catch (error) {
    // 全局错误钩子已提示
    if (!request.current() && error instanceof ApiError) error.silent = true
  } finally {
    if (request.current()) busy.value = false
    request.finish()
  }
}

async function reset() {
  confirmingReset.value = false
  if (busy.value) return
  const request = writes.begin()
  if (!request.current()) return
  busy.value = true
  try {
    await resetMyTheme({ apiBase, signal: request.signal })
    if (!request.current()) return
    reads.invalidate()
    mine.value = null
    profile.setTheme(null)
    feedback.success(t('theme.page.removed'))
  } catch (error) {
    // 全局错误钩子已提示
    if (!request.current() && error instanceof ApiError) error.silent = true
  } finally {
    if (request.current()) busy.value = false
    request.finish()
  }
}

function exportFile() {
  if (!mine.value) return
  const url = URL.createObjectURL(new Blob([themeFileOf(mine.value.settings)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = THEME_FILE_NAME
  link.click()
  URL.revokeObjectURL(url)
}

async function importFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  const request = imports.begin(true)
  try {
    const settings = file.size <= THEME_FILE_MAX_BYTES ? parseThemeFile(await file.text()) : null
    if (!request.current()) return
    if (!settings) {
      feedback.error(t('theme.page.importInvalid'))
      return
    }
    if (await editor.start(settings) && request.current()) feedback.info(t('theme.page.imported'))
  } catch {
    if (request.current()) feedback.error(t('theme.page.importInvalid'))
  } finally {
    request.finish()
  }
}

onMounted(() => { void load() })
// 编辑器保存或放弃之后（抽屉关上）重新拿一遍，卡片上是刚存下的样子
watch(editor.open, (open) => { if (!open) void load() })
</script>

<template>
  <section data-testid="account-theme-page" class="ef-account-panel space-y-5 p-5 sm:p-6">
    <header>
      <h1 class="sr-only">
        {{ t('theme.page.title') }}
      </h1>
      <p class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('theme.page.description') }}
      </p>
    </header>

    <input ref="fileInput" data-testid="account-theme-import-file" type="file" accept="application/json,.json" class="hidden" @change="importFile">

    <LoadErrorState v-if="failed && !loaded" :pending="loading" :message="t('theme.page.loadFailed')" @retry="load()" />
    <div v-else-if="!loaded" class="ef-shimmer h-56 rounded-[var(--md-sys-shape-large)]" aria-hidden="true" />

    <div
      v-else-if="!mine"
      data-testid="account-theme-empty"
      class="ef-account-subcard flex flex-col items-start gap-4 p-5 sm:p-6"
    >
      <div class="flex items-start gap-3">
        <span class="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]">
          <UIcon name="i-lucide-palette" class="size-5" />
        </span>
        <p class="self-center text-sm leading-relaxed text-[var(--md-sys-color-on-surface)]">
          {{ t('theme.page.empty') }}
        </p>
      </div>
      <div class="flex flex-wrap gap-2">
        <md-filled-button data-testid="account-theme-create" :disabled="editor.busy.value || undefined" @click="editor.start()">
          {{ t('theme.page.create') }}
        </md-filled-button>
        <md-outlined-button data-testid="account-theme-import" @click="fileInput?.click()">
          {{ t('theme.page.import') }}
        </md-outlined-button>
      </div>
    </div>

    <template v-else>
      <div class="flex flex-wrap items-center gap-2">
        <span
          data-testid="account-theme-status"
          :class="[
            'rounded-full px-3 py-1 text-xs font-semibold',
            mine.enabled
              ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
              : 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)]'
          ]"
        >{{ t(mine.enabled ? 'theme.page.inUse' : 'theme.page.pausedState') }}</span>
        <span v-if="!mine.enabled" class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('theme.page.pausedHint') }}</span>
      </div>

      <ThemeSummaryCard :settings="mine.settings" />

      <div class="flex flex-wrap gap-2">
        <md-filled-button data-testid="account-theme-edit" :disabled="editor.busy.value || undefined" @click="editor.start()">
          {{ t('theme.page.edit') }}
        </md-filled-button>
        <md-outlined-button
          data-testid="account-theme-toggle"
          :disabled="busy || undefined"
          @click="setEnabled(!mine.enabled)"
        >
          {{ t(mine.enabled ? 'theme.page.pause' : 'theme.page.resume') }}
        </md-outlined-button>
        <md-text-button data-testid="account-theme-export" @click="exportFile">
          {{ t('theme.page.export') }}
        </md-text-button>
        <md-text-button data-testid="account-theme-import" @click="fileInput?.click()">
          {{ t('theme.page.import') }}
        </md-text-button>
        <md-text-button data-testid="account-theme-remove" :disabled="busy || undefined" @click="confirmingReset = true">
          {{ t('theme.page.remove') }}
        </md-text-button>
      </div>
    </template>

    <aside :aria-label="t('theme.page.safetyTitle')" class="ef-account-subcard space-y-1 p-4 text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
      <p class="font-semibold text-[var(--md-sys-color-on-surface)]">
        {{ t('theme.page.safetyTitle') }}
      </p>
      <p>{{ t('theme.page.safety') }}</p>
    </aside>

    <ModalDialog :open="confirmingReset" data-testid="account-theme-remove-dialog" icon="i-lucide-trash-2" :title="t('theme.page.removeTitle')" @close="confirmingReset = false">
      <p class="ui-dialog-lead">
        {{ t('theme.page.removeMessage') }}
      </p>
      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="confirmingReset = false">
          {{ t('common.cancel') }}
        </button>
        <button type="button" data-testid="account-theme-remove-confirm" class="ui-dialog-btn ui-dialog-btn--danger" @click="reset">
          {{ t('theme.page.remove') }}
        </button>
      </template>
    </ModalDialog>
  </section>
</template>
