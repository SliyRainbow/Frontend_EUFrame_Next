<script setup lang="ts">
import LoadErrorState from '../../ui/LoadErrorState.vue'
/** 一套全局后缀名单，按媒体类别配置大小；头像与 Banner 共用图片大小。 */
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import {
  fetchAdminSystemConfig,
  fetchAdminUploadCategories,
  saveAdminSystemConfig,
  type AdminUploadCategory
} from '../../../features/system/api/admin'
import { broadcastSiteSettingsChanged, useSiteSettings } from '../../../composables/system/useSiteSettings'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { ApiError } from '../../../services/http'
import { uploadSizeLabel } from '../../../utils/uploadPolicy'
import type { UploadCategoryKey } from '../../../types/system'

const CONFIG_KEY = 'upload_policy'
const MB = 1024 * 1024
const { t } = useI18n()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
const siteSettings = useSiteSettings()
const feedback = useFeedback()

const categories = ref<AdminUploadCategory[]>([])
const sizes = reactive<Partial<Record<UploadCategoryKey, number>>>({})
const extensionMode = ref<'ALLOWLIST' | 'BLOCKLIST'>('ALLOWLIST')
const selectedExtensions = ref<string[]>([])
const loading = ref(false)
const loadFailed = ref(false)
const saving = ref(false)
const loaded = ref(false)
const baseline = ref('')
const { sessionKey } = useAuthSession()
const reads = useRequestScope(sessionKey)
const writes = useRequestScope(sessionKey)
watch(sessionKey, () => {
  categories.value = []; selectedExtensions.value = []; extensionMode.value = 'ALLOWLIST'
  for (const key of Object.keys(sizes) as UploadCategoryKey[]) delete sizes[key]
  loading.value = false; loaded.value = false; saving.value = false; loadFailed.value = false
  baseline.value = ''
}, { flush: 'sync' })

function snapshot(): string {
  return JSON.stringify({
    extensionMode: extensionMode.value,
    extensions: selectedExtensions.value,
    sizes: categories.value.map(category => [category.key, sizes[category.key] ?? category.defaultMaxSizeMb])
  })
}

const isDirty = computed(() => loaded.value && baseline.value !== '' && snapshot() !== baseline.value)

const supportedFormats = computed(() => [...new Set(categories.value.flatMap(category => category.formats))])
const allowedFormats = computed(() => supportedFormats.value.filter(format =>
  extensionMode.value === 'ALLOWLIST' ? selectedExtensions.value.includes(format) : !selectedExtensions.value.includes(format)
))
const formatsLabel = computed(() => t(extensionMode.value === 'ALLOWLIST' ? 'admin.system.upload.formats' : 'admin.system.upload.blockedFormats'))
const invalidSizes = computed(() => categories.value.filter(category => !validSize(category)))

async function load() {
  if (saving.value) return
  const request = reads.begin(true)
  loading.value = true
  loaded.value = false
  loadFailed.value = false
  try {
    const [catalog, current] = await Promise.all([
      fetchAdminUploadCategories({ apiBase, signal: request.signal }),
      fetchAdminSystemConfig(CONFIG_KEY, { apiBase, signal: request.signal })
    ])
    if (!request.current()) return
    categories.value = catalog.filter(category => category.key !== 'siteImage')
    // 配置读取端已将旧分类规则转换为统一格式，前端不重复实现迁移规则。
    const value = current?.configValue ?? {}
    const storedExtensions = value.extensions
    extensionMode.value = value.extensionMode === 'BLOCKLIST' ? 'BLOCKLIST' : 'ALLOWLIST'
    selectedExtensions.value = Array.isArray(storedExtensions)
      ? supportedFormats.value.filter(format => storedExtensions.includes(format))
      : extensionMode.value === 'BLOCKLIST' ? [] : [...supportedFormats.value]
    for (const category of categories.value) {
      const field = category.key + 'MaxSizeMb'
      const storedSize = value[field]
      sizes[category.key] = Object.hasOwn(value, field)
        ? typeof storedSize === 'number' ? storedSize : Number.NaN
        : category.defaultMaxSizeMb
    }
    loaded.value = true
    baseline.value = snapshot()
  } catch (error) {
    if (!request.current()) return
    loadFailed.value = true
    report(error)
  } finally {
    if (request.current()) loading.value = false
    request.finish()
  }
}

/** 切换表达方式时取补集，保留当前实际允许范围。 */
function setMode(event: Event) {
  const mode = (event.target as HTMLSelectElement).value
  if ((mode !== 'ALLOWLIST' && mode !== 'BLOCKLIST') || mode === extensionMode.value) return
  selectedExtensions.value = supportedFormats.value.filter(format => !selectedExtensions.value.includes(format))
  extensionMode.value = mode
}

function toggle(format: string, event?: Event) {
  const selected = new Set(selectedExtensions.value)
  if (selected.has(format)) selected.delete(format)
  else selected.add(format)
  selectedExtensions.value = supportedFormats.value.filter(item => selected.has(item))
  if (event?.currentTarget) {
    (event.currentTarget as EventTarget & { selected?: boolean }).selected = selected.has(format)
  }
}

function size(category: AdminUploadCategory): number {
  return sizes[category.key] ?? category.defaultMaxSizeMb
}

function setSize(category: AdminUploadCategory, event: Event) {
  sizes[category.key] = Number((event.target as HTMLInputElement).value)
}

function validSize(category: AdminUploadCategory): boolean {
  return Number.isInteger(size(category)) && size(category) >= 1 && size(category) <= category.ceilingMb
}

function sizeHelp(category: AdminUploadCategory): string {
  const ceiling = t('admin.system.upload.ceiling', { size: uploadSizeLabel(category.ceilingMb * MB) })
  return size(category) >= 1024
    ? t('admin.system.upload.equals', { size: uploadSizeLabel(size(category) * MB) }) + ' · ' + ceiling
    : ceiling
}

function resetAll() {
  extensionMode.value = 'ALLOWLIST'
  selectedExtensions.value = [...supportedFormats.value]
  for (const category of categories.value) sizes[category.key] = category.defaultMaxSizeMb
}

async function save() {
  if (!loaded.value || loading.value || saving.value || invalidSizes.value.length) return
  const request = writes.begin()
  saving.value = true
  try {
    const configValue = {
      extensionMode: extensionMode.value,
      extensions: selectedExtensions.value,
      ...Object.fromEntries(categories.value.map(category => [category.key + 'MaxSizeMb', size(category)]))
    }
    await saveAdminSystemConfig({
      configKey: CONFIG_KEY,
      configName: t('admin.system.entries.upload-policy.title'),
      description: t('admin.system.entries.upload-policy.desc'),
      configValue
    }, { apiBase, signal: request.signal })
    if (!request.current()) return
    await siteSettings.refresh()
    if (!request.current()) return
    if (siteSettings.loaded.value && !siteSettings.error.value) broadcastSiteSettingsChanged()
    feedback.success(t('admin.system.upload.saved'))
    baseline.value = snapshot()
  } catch (error) {
    if (request.current()) report(error)
  } finally {
    if (request.current()) saving.value = false
    request.finish()
  }
}

function report(error: unknown) {
  if (error instanceof ApiError) error.silent = true
  feedback.error(error instanceof Error ? error : t('admin.common.operationFailed'))
}

onMounted(() => { void load() })

defineExpose({ reload: load, pending: loading, isDirty })
</script>

<!-- Material Web components expose native named slots. -->
<template>
  <section data-testid="upload-policy-editor" class="admin-surface-card space-y-5 p-5 sm:p-6">
    <p class="text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
      {{ t('admin.system.upload.intro') }}
    </p>

    <p v-if="loading" data-testid="upload-policy-loading" class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
      {{ t('admin.system.upload.loading') }}
    </p>
    <LoadErrorState v-else-if="loadFailed" compact :pending="loading" :message="t('admin.system.upload.loadFailed')" @retry="load" />

    <form v-else-if="loaded" class="space-y-5" @submit.prevent="save">
      <fieldset class="min-w-0 space-y-3 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container)] p-4">
        <legend class="sr-only">
          {{ t('admin.system.upload.globalFormats') }}
        </legend>
        <h3 class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
          {{ t('admin.system.upload.globalFormats') }}
        </h3>
        <md-outlined-select
          class="w-full sm:w-64"
          menu-positioning="fixed"
          data-testid="upload-mode"
          :label="t('admin.system.upload.mode')"
          :value="extensionMode"
          @change="setMode"
        >
          <md-select-option value="ALLOWLIST" :display-text="t('admin.system.upload.allowlist')">
            <div slot="headline">
              {{ t('admin.system.upload.allowlist') }}
            </div>
          </md-select-option>
          <md-select-option value="BLOCKLIST" :display-text="t('admin.system.upload.blocklist')">
            <div slot="headline">
              {{ t('admin.system.upload.blocklist') }}
            </div>
          </md-select-option>
        </md-outlined-select>
        <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ t(extensionMode === 'ALLOWLIST' ? 'admin.system.upload.allowlistHelp' : 'admin.system.upload.blocklistHelp') }}
        </p>
        <p class="text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">
          {{ formatsLabel }}
        </p>
        <md-chip-set :aria-label="formatsLabel">
          <md-filter-chip
            v-for="format in supportedFormats"
            :key="format"
            :data-testid="'upload-format-' + format"
            :label="format"
            :selected="selectedExtensions.includes(format) || undefined"
            @click="toggle(format, $event)"
          />
        </md-chip-set>
        <p v-if="!allowedFormats.length" data-testid="upload-closed" role="alert" class="text-xs text-[var(--md-sys-color-error)]">
          {{ t(extensionMode === 'ALLOWLIST' ? 'admin.system.upload.noFormats' : 'admin.system.upload.allFormatsBlocked') }}
        </p>
        <p v-else data-testid="upload-allowed" class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('admin.system.upload.effectiveFormats', { formats: allowedFormats.join(', ') }) }}
        </p>
      </fieldset>

      <div class="grid gap-4 xl:grid-cols-2">
        <fieldset
          v-for="category in categories"
          :key="category.key"
          :data-testid="'upload-category-' + category.key"
          class="min-w-0 space-y-3 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container)] p-4"
        >
          <legend class="sr-only">
            {{ t('admin.system.upload.categories.' + category.key + '.title') }}
          </legend>
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <h3 class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
                {{ t('admin.system.upload.categories.' + category.key + '.title') }}
              </h3>
              <p class="mt-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {{ t('admin.system.upload.categories.' + category.key + '.desc') }}
              </p>
            </div>
            <md-text-button type="button" class="shrink-0" :data-testid="'upload-reset-' + category.key" @click="sizes[category.key] = category.defaultMaxSizeMb">
              {{ t('admin.system.upload.resetCategory') }}
            </md-text-button>
          </div>
          <md-outlined-text-field
            class="w-full sm:w-64"
            type="number"
            :data-testid="'upload-size-' + category.key"
            :label="t('admin.system.upload.maxSize')"
            suffix-text="MB"
            min="1"
            :max="String(category.ceilingMb)"
            step="1"
            :value="String(size(category))"
            :error="!validSize(category)"
            :error-text="t('admin.system.upload.sizeInvalid', { max: category.ceilingMb })"
            :supporting-text="sizeHelp(category)"
            @input="setSize(category, $event)"
          />
          <p v-if="category.key === 'image'" class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('admin.system.upload.imageNote') }}
          </p>
        </fieldset>
      </div>

      <div class="flex items-center justify-end gap-2 pt-2">
        <md-outlined-button type="button" data-testid="upload-reset-all" :disabled="saving" @click="resetAll">
          {{ t('admin.system.upload.resetAll') }}
        </md-outlined-button>
        <md-filled-button type="submit" data-testid="upload-policy-save" :disabled="saving || invalidSizes.length > 0">
          <UIcon v-if="saving" slot="icon" name="i-lucide-loader-2" class="animate-spin" />
          {{ t('admin.common.save') }}
        </md-filled-button>
      </div>
    </form>
  </section>
</template>
