<script setup lang="ts">
/**
 * 按路由分组渲染系统设置表单。
 *
 * 字段来自共享 schema，各组独立维护草稿并提交完整配置；无效分组返回默认入口。
 */
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { definePageMeta, navigateTo, useI18n, useRoute } from '#imports'
import PageHeader from '../../../components/content/common/PageHeader.vue'
import AdminStatusBadge from '../../../components/admin/AdminStatusBadge.vue'
import StorageLocationManager from '../../../components/admin/storage/StorageLocationManager.vue'
import UploadPolicyEditor from '../../../components/admin/system/UploadPolicyEditor.vue'
import MailTestPanel from '../../../components/admin/system/MailTestPanel.vue'
import QuoteLibraryEditor from '../../../components/admin/system/QuoteLibraryEditor.vue'
import { parseRechargePresets } from '../../../features/commerce/model/recharge-settings'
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
    if (field.key === 'rechargePresetAmounts' && Array.isArray(raw)) {
      draft[field.key] = raw.join(', ')
    } else if (field.type === 'quote-list') {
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

const isCustomEditor = computed(() => activeEntry.value?.id === 'storage' || activeEntry.value?.id === 'upload-policy')

async function reload() {
  if (isCustomEditor.value) return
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
const PUBLIC_SECTIONS = new Set([
  'site_basic',
  'feature_modules',
  'content_policy',
  'community_policy',
  'mall_policy',
  'mall_payment',
  'download_policy',
  'user_policy',
  'mail_config',
  'site_quotes',
  'oauth_config',
  'announcement'
])

async function saveSection(section: SettingsSection) {
  const draft = drafts[section.key]
  if (!draft || !sys.loaded.value || sys.pending.value || savingKey.value) return
  if (section.key === 'site_quotes' && !validSiteQuotes(quoteEntries(section.key, 'entries'))) {
    feedback.error(t('admin.system.quotes.invalid'))
    return
  }
  const visibleValue: Record<string, unknown> = Object.fromEntries(section.fields.map(field => [field.key, draft[field.key]]))
  if (section.key === 'mall_payment') {
    const amounts = parseRechargePresets(String(draft.rechargePresetAmounts ?? ''))
    if (!amounts || String(draft.rechargeNotice ?? '').length > 500) {
      feedback.error(t(!amounts ? 'admin.system.help.mall_payment.rechargePresetAmounts' : 'admin.system.help.mall_payment.rechargeNotice'))
      return
    }
    visibleValue.rechargePresetAmounts = amounts
  }
  const request = writes.begin()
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

watch(() => activeEntry.value?.id, (id) => {
  if (id && id !== 'storage' && id !== 'upload-policy' && !sys.loaded.value && !sys.pending.value) {
    void reload()
  }
})

onMounted(() => {
  if (!isCustomEditor.value) void reload()
})
</script>

<!-- Material Web components expose native named slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <section data-testid="admin-system-page" class="space-y-5">
    <PageHeader
      :icon="activeEntry?.icon ?? 'i-lucide-settings'"
      :title="activeEntry ? t(activeEntry.labelKey) : t('admin.system.title')"
      :description="activeEntry ? t(activeEntry.descriptionKey) : t('admin.system.subtitle')"
    >
      <template v-if="isAdministrator" #actions>
        <NuxtLink to="/admin/system">
          <md-text-button type="button">
            <UIcon slot="icon" name="i-lucide-layout-grid" />
            {{ t('admin.system.allSettings') }}
          </md-text-button>
        </NuxtLink>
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
      <header class="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--md-sys-color-outline-variant)] pb-4">
        <div class="flex flex-wrap items-center gap-2.5">
          <AdminStatusBadge
            data-testid="settings-status"
            :tone="sectionStatus === 'active' ? 'success' : 'warning'"
            :label="t(`admin.system.status.${sectionStatus}`)"
          />
          <span
            :class="[
              'text-xs',
              sectionStatus === 'active'
                ? 'text-[var(--md-sys-color-on-surface-variant)]'
                : 'font-medium text-[var(--md-custom-color-on-warning-container)]'
            ]"
          >
            {{ t(`admin.system.statusHelp.${sectionStatus}`) }}
          </span>
        </div>
      </header>

      <div
        v-if="sys.error.value && !sys.loaded.value"
        role="alert"
        class="mb-5 flex items-center justify-between gap-3 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-error-container)] px-4 py-3 text-sm text-[var(--md-sys-color-on-error-container)]"
      >
        <span>{{ t('admin.common.operationFailed') }}</span>
        <md-text-button type="button" data-testid="settings-reload" :disabled="sys.pending.value" @click="reload">{{ t('admin.common.reload') }}</md-text-button>
      </div>

      <form class="space-y-4" @submit.prevent="!sectionReadOnly && saveSection(activeSection)">
        <fieldset :disabled="formDisabled" class="space-y-5">
        <div class="grid items-start gap-5 sm:grid-cols-2">
          <div
            v-for="field in activeSection.fields"
            :key="field.key"
            :class="[
              'relative min-w-0',
              field.wide || ['textarea', 'quote-list'].includes(field.type) ? 'sm:col-span-2' : ''
            ]"
          >
            <!-- boolean: 开关行 -->
            <label
              v-if="field.type === 'boolean'"
              class="flex cursor-pointer items-center justify-between gap-4 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container)] px-4 py-3"
            >
              <span class="min-w-0 text-sm font-medium text-[var(--md-sys-color-on-surface)]">
                <span class="inline-flex flex-wrap items-center gap-2">
                  <span>{{ fieldLabel(activeSection, field) }}</span>
                  <AdminStatusBadge
                    v-if="field.status"
                    size="sm"
                    :tone="field.status === 'active' ? 'success' : 'warning'"
                    :label="t(`admin.system.status.${field.status}`)"
                  />
                </span>
                <span v-if="field.hasHelp" class="mt-0.5 block text-xs font-normal text-[var(--md-sys-color-on-surface-variant)]">{{ fieldHelp(activeSection, field) }}</span>
              </span>
              <md-switch
                class="shrink-0"
                :selected="Boolean(drafts[activeSection.key]?.[field.key])"
                :data-testid="`field-${field.key}`"
                :disabled="formDisabled || fieldReadOnly(field)"
                @change="updateBoolean(activeSection.key, field.key, $event)"
              />
            </label>

            <!-- 其它字段 -->
            <template v-else>
              <span
                v-if="field.status"
                class="pointer-events-none absolute -top-2.5 right-3 z-10 rounded-full bg-[var(--md-custom-color-warning-container)] px-2 py-0.5 text-[10px] font-semibold text-[var(--md-custom-color-on-warning-container)]"
              >
                {{ t(`admin.system.status.${field.status}`) }}
              </span>

              <QuoteLibraryEditor
                v-if="field.type === 'quote-list'"
                :model-value="quoteEntries(activeSection.key, field.key)" :disabled="formDisabled"
                @update:model-value="updateQuotes(activeSection.key, field.key, $event)"
              />

              <md-outlined-select
                v-else-if="field.type === 'select'"
                class="w-full"
                menu-positioning="fixed"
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
                :placeholder="field.sensitive ? t('admin.system.sensitivePlaceholder') : ''"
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
