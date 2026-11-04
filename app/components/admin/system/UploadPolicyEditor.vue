<script setup lang="ts">
/**
 * 后台「上传设置」：每类文件允许的格式与单个文件上限。
 *
 * 格式只能在服务端给的清单里勾选（清单里的格式服务端都能核验文件内容），不能手填后缀；
 * 大小以 MB 为单位、不超过该类的上限。保存后刷新公开站点设置，投稿页的提示与预检立即跟上。
 */
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import {
  fetchAdminSystemConfig,
  fetchAdminUploadCategories,
  saveAdminSystemConfig,
  type AdminUploadCategory
} from '../../../services/admin/system'
import { broadcastSiteSettingsChanged, useSiteSettings } from '../../../composables/system/useSiteSettings'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { ApiError } from '../../../services/http'
import { uploadSizeLabel } from '../../../utils/upload-policy'
import type { UploadCategoryKey } from '../../../types/system'

interface CategoryDraft {
  extensions: string[]
  maxSizeMb: number
}

const CONFIG_KEY = 'upload_policy'
const MB = 1024 * 1024

const { t } = useI18n()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
const siteSettings = useSiteSettings()
const feedback = useFeedback()

const categories = ref<AdminUploadCategory[]>([])
const drafts = reactive<Partial<Record<UploadCategoryKey, CategoryDraft>>>({})
const loading = ref(false)
const loadFailed = ref(false)
const saving = ref(false)

const invalidSizes = computed(() => categories.value.filter(category => !validSize(category)).map(category => category.key))

function defaults(category: AdminUploadCategory): CategoryDraft {
  return { extensions: [...category.formats], maxSizeMb: category.defaultMaxSizeMb }
}

/** 已存值 ∪ 缺省；读到清单外的格式直接忽略（保存时服务端也会拒绝） */
function stored(category: AdminUploadCategory, value: Record<string, unknown>): CategoryDraft {
  const fallback = defaults(category)
  const extensions = value[`${category.key}Extensions`]
  const maxSize = value[`${category.key}MaxSizeMb`]
  return {
    extensions: Array.isArray(extensions) ? category.formats.filter(format => extensions.includes(format)) : fallback.extensions,
    maxSizeMb: typeof maxSize === 'number' && Number.isInteger(maxSize) ? maxSize : fallback.maxSizeMb
  }
}

async function load() {
  loading.value = true
  loadFailed.value = false
  try {
    const [catalog, current] = await Promise.all([
      fetchAdminUploadCategories({ apiBase }),
      fetchAdminSystemConfig(CONFIG_KEY, { apiBase })
    ])
    categories.value = catalog
    for (const category of catalog) drafts[category.key] = stored(category, current?.configValue ?? {})
  } catch (error) {
    loadFailed.value = true
    report(error)
  } finally {
    loading.value = false
  }
}

function draft(category: AdminUploadCategory): CategoryDraft {
  return drafts[category.key] ?? defaults(category)
}

function toggle(category: AdminUploadCategory, format: string) {
  const current = draft(category)
  const chosen = current.extensions.includes(format)
    ? current.extensions.filter(item => item !== format)
    : [...current.extensions, format]
  drafts[category.key] = { ...current, extensions: category.formats.filter(item => chosen.includes(item)) }
}

function setSize(category: AdminUploadCategory, event: Event) {
  const value = Number((event.target as HTMLInputElement).value)
  drafts[category.key] = { ...draft(category), maxSizeMb: value }
}

function validSize(category: AdminUploadCategory): boolean {
  const size = draft(category).maxSizeMb
  return Number.isInteger(size) && size >= 1 && size <= category.ceilingMb
}

/** 「最多可设 20 GB」；填的值上了 1 GB 再换算一下，免得数错零 */
function sizeHelp(category: AdminUploadCategory): string {
  const size = draft(category).maxSizeMb
  const ceiling = t('admin.system.upload.ceiling', { size: uploadSizeLabel(category.ceilingMb * MB) })
  return size >= 1024 ? `${t('admin.system.upload.equals', { size: uploadSizeLabel(size * MB) })} · ${ceiling}` : ceiling
}

function reset(category: AdminUploadCategory) {
  drafts[category.key] = defaults(category)
}

function resetAll() {
  for (const category of categories.value) reset(category)
}

async function save() {
  if (saving.value || invalidSizes.value.length) return
  saving.value = true
  try {
    const configValue = Object.fromEntries(categories.value.flatMap(category => [
      [`${category.key}Extensions`, draft(category).extensions],
      [`${category.key}MaxSizeMb`, draft(category).maxSizeMb]
    ]))
    await saveAdminSystemConfig({
      configKey: CONFIG_KEY,
      configName: t('admin.system.entries.upload-policy.title'),
      description: t('admin.system.entries.upload-policy.desc'),
      configValue
    }, { apiBase })
    await siteSettings.refresh()
    if (siteSettings.loaded.value && !siteSettings.error.value) broadcastSiteSettingsChanged()
    feedback.success(t('admin.system.upload.saved'))
  } catch (error) {
    report(error)
  } finally {
    saving.value = false
  }
}

function report(error: unknown) {
  if (error instanceof ApiError) error.silent = true
  feedback.error(error instanceof Error ? error : t('admin.common.operationFailed'))
}

onMounted(() => {
  void load()
})
</script>

<!-- Material Web components expose native named slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <section data-testid="upload-policy-editor" class="space-y-5 rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-6">
    <header>
      <h2 class="flex items-center gap-2 text-base font-bold text-[var(--md-sys-color-on-surface)]">
        <UIcon name="i-lucide-upload" class="size-5 text-[var(--md-sys-color-primary)]" />
        {{ t('admin.system.entries.upload-policy.title') }}
      </h2>
      <p class="mt-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('admin.system.upload.intro') }}</p>
    </header>

    <p v-if="loading" data-testid="upload-policy-loading" class="text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ t('admin.system.upload.loading') }}</p>
    <div v-else-if="loadFailed" class="flex items-center gap-3 text-sm">
      <span class="text-[var(--md-sys-color-error)]">{{ t('admin.system.upload.loadFailed') }}</span>
      <md-text-button type="button" @click="load">{{ t('admin.system.upload.retry') }}</md-text-button>
    </div>

    <form v-else class="space-y-4" @submit.prevent="save">
      <div class="grid gap-4 xl:grid-cols-2">
        <fieldset
          v-for="category in categories"
          :key="category.key"
          :data-testid="`upload-category-${category.key}`"
          class="min-w-0 space-y-3 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container)] p-4"
        >
          <legend class="sr-only">{{ t(`admin.system.upload.categories.${category.key}.title`) }}</legend>
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <h3 class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">{{ t(`admin.system.upload.categories.${category.key}.title`) }}</h3>
              <p class="mt-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t(`admin.system.upload.categories.${category.key}.desc`) }}</p>
            </div>
            <md-text-button type="button" class="shrink-0" :data-testid="`upload-reset-${category.key}`" @click="reset(category)">
              {{ t('admin.system.upload.resetCategory') }}
            </md-text-button>
          </div>

          <div>
            <p class="mb-1.5 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">{{ t('admin.system.upload.formats') }}</p>
            <md-chip-set :aria-label="t('admin.system.upload.formats')">
              <md-filter-chip
                v-for="format in category.formats"
                :key="format"
                :data-testid="`upload-format-${category.key}-${format}`"
                :label="format"
                :selected="draft(category).extensions.includes(format) || undefined"
                @click="toggle(category, format)"
              />
            </md-chip-set>
            <p v-if="!draft(category).extensions.length" :data-testid="`upload-closed-${category.key}`" role="alert" class="mt-2 text-xs text-[var(--md-sys-color-error)]">{{ t('admin.system.upload.noFormats') }}</p>
            <p v-if="category.key === 'siteImage'" class="mt-2 text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('admin.system.upload.categories.siteImage.note') }}</p>
          </div>

          <md-outlined-text-field
            class="w-full sm:w-64"
            type="number"
            :data-testid="`upload-size-${category.key}`"
            :label="t('admin.system.upload.maxSize')"
            suffix-text="MB"
            min="1"
            :max="String(category.ceilingMb)"
            step="1"
            :value="String(draft(category).maxSizeMb)"
            :error="!validSize(category)"
            :error-text="t('admin.system.upload.sizeInvalid', { max: category.ceilingMb })"
            :supporting-text="sizeHelp(category)"
            @input="setSize(category, $event)"
          />
        </fieldset>
      </div>

      <div class="flex items-center justify-end gap-2 border-t border-[var(--md-sys-color-outline-variant)] pt-4">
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
