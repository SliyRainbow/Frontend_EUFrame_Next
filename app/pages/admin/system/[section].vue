<script setup lang="ts">
/**
 * 系统设置 · 单个分组（路由驱动）。
 *
 * 设计取舍：
 *   - 分组由路由决定：/admin/system/<sectionKey> 对应一个分组，当前分组取自 route.params.section。
 *     侧栏「系统配置」的二级菜单即这些分组的入口（见 config/admin-navigation.ts），
 *     因此页面内不再自带一条 Tab 导航。
 *   - schema 驱动：分组与字段定义在 config/system-settings-schema.ts，本页据此自动渲染表单；
 *     新增设置项只改 schema + 补一条 i18n，无需改本页。
 *   - 一次 loadAll() 拉全部配置；每个分组维护独立草稿（draft），保存按 key 提交整组 JSON。
 *     草稿初值 = 已存值 ∪ schema 默认值，保证未配置项也有合理初值且可见。
 *   - 非法 section 参数（人为改 URL）回退到首个分组，避免空白页。
 */
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { definePageMeta, navigateTo, useI18n, useRoute } from '#imports'
import PageHeader from '../../../components/content/common/PageHeader.vue'
import StorageLocationManager from '../../../components/admin/storage/StorageLocationManager.vue'
import UploadPolicyEditor from '../../../components/admin/system/UploadPolicyEditor.vue'
import MailTestPanel from '../../../components/admin/system/MailTestPanel.vue'
import QuoteLibraryEditor from '../../../components/admin/system/QuoteLibraryEditor.vue'
import { normalizeSiteQuotes, validSiteQuotes, type SiteQuote } from '../../../features/system/model/site-quotes'
import { canEditAdminSetting, fieldsForAdminSettingsEntry, resolveAdminSettingsEntry, type AdminSettingsEntry } from '../../../config/admin-settings-catalog'
import { systemSettingsSchema, type SettingsField, type SettingsSection } from '../../../config/system-settings-schema'
import { useAdminSystemConfig } from '../../../composables/admin/useAdminSystemConfig'
import { broadcastSiteSettingsChanged, useSiteSettings } from '../../../composables/system/useSiteSettings'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { useSeo } from '../../../composables/ui/useSeo'
import { ApiError } from '../../../services/http'
import { useAuthSession } from '../../../composables/auth/useAuthSession'

definePageMeta({
  layout: 'admin',
  middleware: ['admin']
})

const { t } = useI18n()
const route = useRoute()
const sys = useAdminSystemConfig()
const siteSettings = useSiteSettings()
const feedback = useFeedback()
const { isAdministrator, sessionKey } = useAuthSession()
const reads = useRequestScope(sessionKey)
const writes = useRequestScope(sessionKey)

const sections = systemSettingsSchema
const activeEntry = computed<AdminSettingsEntry | undefined>(() => {
  const param = route.params.section
  return resolveAdminSettingsEntry(typeof param === 'string' ? param : '')
})
const activeSection = computed<SettingsSection | undefined>(() => {
  const entry = activeEntry.value
  const section = entry ? sections.find((item) => item.key === entry.configKey) : undefined
  return section && entry ? { ...section, fields: fieldsForAdminSettingsEntry(entry) } : undefined
})

if (!activeEntry.value || !canEditAdminSetting(activeEntry.value, isAdministrator.value)) {
  await navigateTo('/admin/system', { replace: true })
}

useSeo({
  title: () => {
    const sectionTitle = activeEntry.value ? t(activeEntry.value.labelKey) : ''
    return sectionTitle ? `${sectionTitle} · ${t('admin.system.title')}` : t('admin.system.title')
  },
  robots: 'noindex,nofollow'
})

type FieldValue = string | number | boolean | SiteQuote[]
/** configKey -> { fieldKey -> value }；每组一份可编辑草稿。 */
const drafts = reactive<Record<string, Record<string, FieldValue>>>({})
const savingKey = ref<string | null>(null)

function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}

function selectedFromEvent(event: Event): boolean {
  return Boolean((event.target as EventTarget & { selected?: boolean }).selected)
}

function updateField(sectionKey: string, field: SettingsField, event: Event) {
  const draft = drafts[sectionKey]
  if (!draft) return
  const value = valueFromEvent(event)
  if (field.type === 'number') {
    const parsed = Number(value)
    draft[field.key] = Number.isFinite(parsed) ? parsed : 0
  } else {
    draft[field.key] = value
  }
}

function updateBoolean(sectionKey: string, fieldKey: string, event: Event) {
  const draft = drafts[sectionKey]
  if (draft) draft[fieldKey] = selectedFromEvent(event)
}

function fieldDefault(field: SettingsField): FieldValue {
  return Array.isArray(field.default) ? field.default.map(entry => ({ ...entry })) : field.default
}

function quoteEntries(sectionKey: string, fieldKey: string): SiteQuote[] {
  const value = drafts[sectionKey]?.[fieldKey]
  return Array.isArray(value) ? value : []
}

function updateQuotes(sectionKey: string, fieldKey: string, entries: SiteQuote[]) {
  const draft = drafts[sectionKey]
  if (draft) draft[fieldKey] = entries
}

/** 用「已存值 ∪ schema 默认值」初始化某组草稿。 */
function buildDraft(section: SettingsSection): Record<string, FieldValue> {
  const stored = sys.getSection(section.key)
  const draft: Record<string, FieldValue> = {}
  for (const field of section.fields) {
    const raw = stored[field.key]
    if (raw === undefined || raw === null) {
      draft[field.key] = fieldDefault(field)
      continue
    }
    if (field.type === 'quote-list') {
      draft[field.key] = normalizeSiteQuotes(raw)
    } else if (field.type === 'number') {
      const n = Number(raw)
      draft[field.key] = Number.isFinite(n) ? n : fieldDefault(field)
    } else if (field.type === 'boolean') {
      draft[field.key] = typeof raw === 'boolean' ? raw : String(raw) === 'true'
    } else {
      draft[field.key] = String(raw)
    }
  }
  return draft
}

function buildAllDrafts() {
  for (const section of sections) {
    drafts[section.key] = buildDraft(section)
  }
}

// 同步初始化草稿，保证 SSR 首次渲染时各组 draft 已存在（onMounted 仅客户端执行）。
buildAllDrafts()
watch(sessionKey, () => { savingKey.value = null; buildAllDrafts() }, { flush: 'sync' })

function handleError(err: unknown) {
  if (err instanceof ApiError) err.silent = true
  feedback.error(err instanceof Error ? err : t('admin.common.operationFailed'))
}

async function reload() {
  const request = reads.begin(true)
  try {
    await sys.loadAll()
    if (request.current() && sys.loaded.value) buildAllDrafts()
  } catch (err) {
    if (request.current()) handleError(err)
  } finally {
    request.finish()
  }
}

function resetSection(section: SettingsSection) {
  drafts[section.key] = buildDraft(section)
}

/** 这几组会改公开站点设置，保存后要刷新前台拿到的那一份 */
const PUBLIC_SECTIONS = new Set(['content_policy', 'download_policy', 'user_policy', 'mail_config', 'site_quotes'])

async function saveSection(section: SettingsSection) {
  const draft = drafts[section.key]
  if (!draft || !sys.loaded.value || sys.pending.value || savingKey.value) return
  if (section.key === 'site_quotes' && !validSiteQuotes(quoteEntries(section.key, 'entries'))) {
    feedback.error(t('admin.system.quotes.invalid'))
    return
  }
  const request = writes.begin()
  const visibleValue = Object.fromEntries(section.fields.map(field => [field.key, draft[field.key]]))
  const secretFields = section.fields.filter(field => field.sensitive).map(field => field.key)
  savingKey.value = section.key
  try {
    const saved = await sys.save({
      configKey: section.key,
      configName: t(activeEntry.value?.labelKey ?? `admin.system.sections.${section.key}.title`),
      description: t(activeEntry.value?.descriptionKey ?? `admin.system.sections.${section.key}.desc`),
      configValue: visibleValue
    }, secretFields)
    if (!request.current() || !saved) return
    // 存好的密钥清出输入框，和重新打开页面时一样；留着的话表单一直算「有未保存的修改」，测试邮件发不了
    for (const key of secretFields) draft[key] = ''
    // 这几组会改公开站点设置（评论开关、网盘白名单、注册是否验证邮箱、邮件能不能用）：刷新后前台立即跟上
    if (PUBLIC_SECTIONS.has(section.key)) {
      await siteSettings.refresh()
      if (!request.current()) return
      // 只在保存与公开设置刷新均成功后通知其它标签页，避免传播尚未可读的状态。
      if (siteSettings.loaded.value && !siteSettings.error.value) broadcastSiteSettingsChanged()
    }
    feedback.success(t('admin.common.saveSuccess'))
  } catch (err) {
    if (request.current()) handleError(err)
  } finally {
    if (request.current()) savingKey.value = null
    request.finish()
  }
}

/** 邮件设置有没保存的修改：测试邮件用的是已保存的设置，这时测没有意义 */
const mailDirty = computed(() => {
  const section = activeSection.value
  if (!section || section.key !== 'mail_config') return false
  const draft = drafts[section.key]
  const saved = buildDraft(section)
  return section.fields.some(field => (field.sensitive ? Boolean(draft?.[field.key]) : draft?.[field.key] !== saved[field.key]))
})

function fieldLabel(section: SettingsSection, field: SettingsField): string {
  return t(`admin.system.fields.${section.key}.${field.key}`)
}
function fieldHelp(section: SettingsSection, field: SettingsField): string {
  return t(`admin.system.help.${section.key}.${field.key}`)
}
function fieldReadOnly(field: SettingsField): boolean {
  return field.status === 'planned' || field.status === 'presentation'
}
const sectionStatus = computed(() => activeSection.value?.status ?? 'active')
const sectionReadOnly = computed(() => ['planned', 'presentation'].includes(sectionStatus.value))
// Disable the Material hosts as well as the fieldset: custom elements can upgrade
// before Vue hydration attaches handlers and fieldset state reaches their shadow inputs.
const formDisabled = computed(() => sectionReadOnly.value || !sys.loaded.value || sys.pending.value || savingKey.value !== null)

onMounted(() => {
  void reload()
})
</script>

<!-- Material Web components expose native named slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <section data-testid="admin-system-page" class="space-y-5">
    <PageHeader
      icon="i-lucide-settings"
      :title="t('admin.system.title')"
      :description="t('admin.system.subtitle')"
    >
      <template #actions>
        <md-outlined-button type="button" :disabled="sys.pending.value" @click="reload">
          <UIcon slot="icon" name="i-lucide-refresh-cw" :class="sys.pending.value ? 'animate-spin' : ''" />
          {{ t('admin.common.refresh') }}
        </md-outlined-button>
      </template>
    </PageHeader>

    <!-- 表单（当前分组由侧栏二级菜单 / 路由决定） -->
    <StorageLocationManager v-if="activeEntry?.id === 'storage'" />
    <UploadPolicyEditor v-else-if="activeEntry?.id === 'upload-policy'" />

    <div
      v-else-if="activeSection"
      :key="activeSection.key"
      data-testid="settings-section-panel"
      class="rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-6"
    >
      <header class="mb-5">
        <h2 class="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-100">
          <UIcon :name="activeSection.icon" class="size-5 text-blue-600 dark:text-blue-400" />
          {{ activeEntry ? t(activeEntry.labelKey) : '' }}
          <span data-testid="settings-status" class="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-slate-800">{{ t(`admin.system.status.${sectionStatus}`) }}</span>
        </h2>
        <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">{{ activeEntry ? t(activeEntry.descriptionKey) : '' }}</p>
        <p class="mt-1 text-xs text-amber-600 dark:text-amber-300">{{ t(`admin.system.statusHelp.${sectionStatus}`) }}</p>
      </header>

      <form class="space-y-4" @submit.prevent="!sectionReadOnly && saveSection(activeSection)">
        <fieldset :disabled="formDisabled" class="space-y-5">
        <div class="grid gap-5 sm:grid-cols-2">
          <div
            v-for="field in activeSection.fields"
            :key="field.key"
            :class="['space-y-1.5', ['textarea', 'quote-list'].includes(field.type) ? 'sm:col-span-2' : '']"
          >
            <!-- boolean: 开关行 -->
            <label
              v-if="field.type === 'boolean'"
              class="flex cursor-pointer items-center justify-between gap-4 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container)] px-4 py-3"
            >
              <span class="text-sm font-medium text-slate-700 dark:text-slate-200">
                {{ fieldLabel(activeSection, field) }}
                <span v-if="field.hasHelp" class="mt-0.5 block text-xs font-normal text-slate-400">{{ fieldHelp(activeSection, field) }}</span>
              </span>
              <md-switch
                :selected="Boolean(drafts[activeSection.key]?.[field.key])"
                :data-testid="`field-${field.key}`"
                :disabled="formDisabled || fieldReadOnly(field)"
                @change="updateBoolean(activeSection.key, field.key, $event)"
              />
            </label>

            <!-- 其它字段 -->
            <template v-else>
              <div v-if="field.status" class="mb-1 text-right"><span class="rounded-full bg-[var(--md-sys-color-surface-container-high)] px-2 py-1 text-[10px] text-[var(--md-sys-color-on-surface-variant)]">{{ t(`admin.system.status.${field.status}`) }}</span></div>

              <QuoteLibraryEditor
                v-if="field.type === 'quote-list'"
                :model-value="quoteEntries(activeSection.key, field.key)" :disabled="formDisabled"
                @update:model-value="updateQuotes(activeSection.key, field.key, $event)"
              />

              <md-outlined-select
                v-else-if="field.type === 'select'"
                class="w-full"
                :label="fieldLabel(activeSection, field)"
                :value="String(drafts[activeSection.key]?.[field.key] ?? '')"
                :data-testid="`field-${field.key}`"
                :disabled="formDisabled || fieldReadOnly(field)"
                @change="updateField(activeSection.key, field, $event)"
              >
                <md-select-option v-for="opt in field.options" :key="opt.value" :value="opt.value"><div slot="headline">{{ t(opt.labelKey) }}</div></md-select-option>
              </md-outlined-select>

              <md-outlined-text-field
                v-else-if="field.type === 'textarea'"
                class="w-full"
                type="textarea"
                :label="fieldLabel(activeSection, field)"
                :value="String(drafts[activeSection.key]?.[field.key] ?? '')"
                :data-testid="`field-${field.key}`"
                rows="3"
                :disabled="formDisabled || fieldReadOnly(field)"
                :supporting-text="field.hasHelp ? fieldHelp(activeSection, field) : ''"
                @input="updateField(activeSection.key, field, $event)"
              />

              <md-outlined-text-field
                v-else
                class="w-full"
                :type="field.type === 'password' ? 'password' : field.type === 'url' ? 'url' : field.type === 'number' ? 'number' : 'text'"
                :label="fieldLabel(activeSection, field)"
                :value="String(drafts[activeSection.key]?.[field.key] ?? '')"
                :data-testid="`field-${field.key}`"
                :disabled="formDisabled || fieldReadOnly(field)"
                :placeholder="field.sensitive ? t('admin.system.sensitivePlaceholder') : ''"
                :supporting-text="field.hasHelp ? fieldHelp(activeSection, field) : ''"
                @input="updateField(activeSection.key, field, $event)"
              />
            </template>
          </div>
        </div>

        </fieldset>
        <div class="flex items-center justify-end gap-2 border-t border-[var(--md-sys-color-outline-variant)] pt-4">
          <md-outlined-button type="button" :disabled="formDisabled" @click="resetSection(activeSection)">
            {{ t('admin.system.reset') }}
          </md-outlined-button>
          <md-filled-button
            type="submit"
            data-testid="settings-save"
            :disabled="formDisabled"
          >
            <UIcon v-if="savingKey === activeSection.key" slot="icon" name="i-lucide-loader-2" class="animate-spin" />
            {{ t('admin.common.save') }}
          </md-filled-button>
        </div>
      </form>
    </div>

    <MailTestPanel
      v-if="activeEntry?.id === 'mail'"
      :default-recipient="String(drafts.mail_config?.fromAddress ?? '')"
      :dirty="mailDirty"
    />
  </section>
</template>
