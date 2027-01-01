<script setup lang="ts">
/**
 * 系统设置分组表单面板：
 * - 按 `entry.id` 独立隔离草稿（例如 `announcement` 与 `maintenance` 虽共享后端 `announcement` 配置记录，但前端草稿互不串台）；
 * - 统一接入 `UnsavedChangesGuard` 拦截未保存状态下的跨分组切换与路由离开。
 */
import { computed, defineAsyncComponent, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from '#imports'
import PageHeader from '../../ui/PageHeader.vue'
import StatusBadge from '../../ui/StatusBadge.vue'
import UnsavedChangesGuard from '../../ui/UnsavedChangesGuard.vue'
import AdminSettingsRail from './AdminSettingsRail.vue'
import { parseRechargePresets } from '../../../features/commerce/model/rechargeSettings'
import { normalizeSiteQuotes, validSiteQuotes, type SiteQuote } from '../../../features/system/model/siteQuotes'
import {
  adminSettingsCatalog,
  fieldsForAdminSettingsEntry,
  type AdminSettingsEntry
} from '../../../config/adminSettingsCatalog'
import { systemSettingsSchema, type SettingsField, type SettingsSection } from '../../../config/systemSettingsSchema'
import { useAdminSystemConfig } from '../../../composables/admin/useAdminSystemConfig'
import { broadcastSiteSettingsChanged, useSiteSettings } from '../../../composables/system/useSiteSettings'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { useAdminErrorHandler } from '../../../composables/admin/useAdminErrorHandler'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { selectedOf, textOf } from '../../../utils/controlValue'

const StorageLocationManager = defineAsyncComponent(() => import('../storage/StorageLocationManager.vue'))
const UploadPolicyEditor = defineAsyncComponent(() => import('./UploadPolicyEditor.vue'))
const MailTestPanel = defineAsyncComponent(() => import('./MailTestPanel.vue'))
const QuoteLibraryEditor = defineAsyncComponent(() => import('./QuoteLibraryEditor.vue'))
const SettingsImageField = defineAsyncComponent(() => import('./SettingsImageField.vue'))

const props = defineProps<{
  entry?: AdminSettingsEntry
}>()

const { t } = useI18n()
const sys = useAdminSystemConfig()
const siteSettings = useSiteSettings()
const feedback = useFeedback()
const handleError = useAdminErrorHandler()
const { isAdministrator, sessionKey } = useAuthSession()
const reads = useRequestScope(sessionKey)
const writes = useRequestScope(sessionKey)

const sections = systemSettingsSchema
const activeEntry = computed(() => props.entry)
const activeSection = computed<SettingsSection | undefined>(() => {
  const entry = activeEntry.value
  const section = entry ? sections.find(item => item.key === entry.configKey) : undefined
  return section && entry ? { ...section, fields: fieldsForAdminSettingsEntry(entry) } : undefined
})

type FieldValue = string | number | boolean | SiteQuote[]
/** entry.id -> { fieldKey -> value }；按入口 ID 隔离草稿，避免共享 configKey 的分组（公告与维护模式）互相污染。 */
const drafts = reactive<Record<string, Record<string, FieldValue>>>({})
const savingEntryId = ref<string | null>(null)
const storageRef = ref<{ isDirty?: boolean } | null>(null)
const uploadPolicyRef = ref<{ isDirty?: boolean } | null>(null)

function updateField(entryId: string, field: SettingsField, event: Event) {
  const draft = drafts[entryId]
  if (!draft) return
  const value = textOf(event)
  if (field.type === 'number') {
    const parsed = Number(value)
    draft[field.key] = Number.isFinite(parsed) ? parsed : 0
  } else {
    draft[field.key] = value
  }
}

function updateBoolean(entryId: string, fieldKey: string, event: Event) {
  const draft = drafts[entryId]
  if (draft) draft[fieldKey] = selectedOf(event)
}

function fieldDefault(field: SettingsField): FieldValue {
  return Array.isArray(field.default) ? field.default.map(entry => ({ ...entry })) : field.default
}

function quoteEntries(entryId: string, fieldKey: string): SiteQuote[] {
  const value = drafts[entryId]?.[fieldKey]
  return Array.isArray(value) ? value : []
}

function updateQuotes(entryId: string, fieldKey: string, entries: SiteQuote[]) {
  const draft = drafts[entryId]
  if (draft) draft[fieldKey] = entries
}

function updateImage(entryId: string, fieldKey: string, value: string) {
  const draft = drafts[entryId]
  if (draft) draft[fieldKey] = value
}

function isMasterDisabled(entryId: string, field: SettingsField): boolean {
  if (!field.dependsOn) return false
  return !drafts[entryId]?.[field.dependsOn]
}

const derivedQqCallbackHint = computed(() => {
  const rawSiteUrl = String(drafts['site-basics']?.siteUrl ?? sys.getSection('site_basic').siteUrl ?? '').trim()
  if (!rawSiteUrl) return ''
  try {
    const parsed = new URL(rawSiteUrl)
    return `${parsed.origin}/oauth/qq/callback`
  } catch {
    return ''
  }
})

function buildEntryDraft(entry: AdminSettingsEntry): Record<string, FieldValue> {
  const stored = sys.getSection(entry.configKey)
  const draft: Record<string, FieldValue> = {}
  for (const field of fieldsForAdminSettingsEntry(entry)) {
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
  for (const entry of adminSettingsCatalog) {
    if (entry.id === 'storage' || entry.id === 'upload-policy') continue
    drafts[entry.id] = buildEntryDraft(entry)
  }
}

buildAllDrafts()
watch(sessionKey, () => { savingEntryId.value = null; buildAllDrafts() }, { flush: 'sync' })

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

function resetEntry(entry: AdminSettingsEntry) {
  drafts[entry.id] = buildEntryDraft(entry)
}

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

async function saveSection(entry: AdminSettingsEntry, section: SettingsSection) {
  const draft = drafts[entry.id]
  if (!draft || !sys.loaded.value || sys.pending.value || savingEntryId.value) return
  if (section.key === 'site_quotes' && !validSiteQuotes(quoteEntries(entry.id, 'entries'))) {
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
  savingEntryId.value = entry.id
  try {
    const saved = await sys.save({
      configKey: section.key,
      configName: t(entry.labelKey),
      description: t(entry.descriptionKey),
      configValue: visibleValue
    }, secretFields)
    if (!request.current() || !saved) return
    for (const key of secretFields) draft[key] = ''
    if (section.key === 'feature_modules' || section.key === 'mall_policy') {
      buildAllDrafts()
    }
    if (PUBLIC_SECTIONS.has(section.key)) {
      await siteSettings.refresh()
      if (!request.current()) return
      if (siteSettings.loaded.value && !siteSettings.error.value) broadcastSiteSettingsChanged()
    }
    feedback.success(t('admin.common.saveSuccess'))
  } catch (err) {
    if (request.current()) handleError(err)
  } finally {
    if (request.current()) savingEntryId.value = null
    request.finish()
  }
}

function isFieldDirty(field: SettingsField, currentVal: FieldValue | undefined, savedVal: FieldValue | undefined): boolean {
  if (field.sensitive) return Boolean(currentVal)
  if (field.type === 'quote-list') return JSON.stringify(currentVal ?? []) !== JSON.stringify(savedVal ?? [])
  return currentVal !== savedVal
}

const sectionDirty = computed(() => {
  const entry = activeEntry.value
  const section = activeSection.value
  if (!entry || !section || isCustomEditor.value || !sys.loaded.value) return false
  const draft = drafts[entry.id]
  const saved = buildEntryDraft(entry)
  return section.fields.some(field => isFieldDirty(field, draft?.[field.key], saved[field.key]))
})

const mailDirty = computed(() => activeEntry.value?.id === 'mail' && sectionDirty.value)

const pageDirty = computed(() => {
  if (activeEntry.value?.id === 'storage') return Boolean(storageRef.value?.isDirty)
  if (activeEntry.value?.id === 'upload-policy') return Boolean(uploadPolicyRef.value?.isDirty)
  return sectionDirty.value
})

function fieldLabel(section: SettingsSection, field: SettingsField): string {
  return t(`admin.system.fields.${section.key}.${field.key}`)
}
function fieldHelp(section: SettingsSection, field: SettingsField): string {
  const base = t(`admin.system.help.${section.key}.${field.key}`)
  if (section.key === 'oauth_config' && field.key === 'qqRedirectUri' && derivedQqCallbackHint.value) {
    return `${base}（${derivedQqCallbackHint.value}）`
  }
  return base
}
function fieldReadOnly(field: SettingsField): boolean {
  return field.status === 'planned' || field.status === 'presentation'
}
const sectionStatus = computed(() => activeSection.value?.status ?? 'active')
const sectionReadOnly = computed(() => ['planned', 'presentation'].includes(sectionStatus.value))
const formDisabled = computed(() => sectionReadOnly.value || !sys.loaded.value || sys.pending.value || savingEntryId.value !== null)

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
<template>
  <section data-testid="admin-system-page" class="space-y-5 pb-8">
    <PageHeader
      :icon="activeEntry?.icon ?? 'i-lucide-settings'"
      :title="activeEntry ? t(activeEntry.labelKey) : t('admin.system.title')"
      :description="activeEntry ? t(activeEntry.descriptionKey) : t('admin.system.subtitle')"
    >
      <template v-if="isAdministrator" #actions>
        <NuxtLink v-slot="{ href, navigate }" to="/admin/system" custom>
          <md-text-button class="hidden xl:inline-flex" :href="href" @click="navigate">
            <UIcon slot="icon" name="i-lucide-layout-grid" />
            {{ t('admin.system.allSettings') }}
          </md-text-button>
        </NuxtLink>
      </template>
    </PageHeader>

    <div :class="isAdministrator ? 'grid items-start gap-5 xl:grid-cols-[236px_minmax(0,1fr)]' : ''">
      <AdminSettingsRail v-if="isAdministrator" :active-id="activeEntry?.id" />

      <div class="min-w-0 space-y-5">
        <StorageLocationManager v-if="activeEntry?.id === 'storage'" ref="storageRef" />
        <UploadPolicyEditor v-else-if="activeEntry?.id === 'upload-policy'" ref="uploadPolicyRef" />

        <div
          v-else-if="activeEntry && activeSection"
          :key="activeEntry.id"
          data-testid="settings-section-panel"
          class="admin-surface-card p-5 sm:p-6"
        >
          <header class="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--md-sys-color-surface-container)] px-4 py-3">
            <div class="flex flex-wrap items-center gap-2.5">
              <StatusBadge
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
            <md-text-button type="button" data-testid="settings-reload" :disabled="sys.pending.value" @click="reload">
              {{ t('admin.common.reload') }}
            </md-text-button>
          </div>

          <form class="space-y-4" @submit.prevent="!sectionReadOnly && saveSection(activeEntry, activeSection)">
            <fieldset :disabled="formDisabled" class="space-y-5">
              <div class="grid items-start gap-5 sm:grid-cols-2">
                <div
                  v-for="field in activeSection.fields"
                  :key="field.key"
                  :class="[
                    'relative min-w-0 transition-opacity',
                    field.wide || ['textarea', 'quote-list', 'image'].includes(field.type) ? 'sm:col-span-2' : '',
                    isMasterDisabled(activeEntry.id, field) ? 'opacity-70' : ''
                  ]"
                >
                  <label
                    v-if="field.type === 'boolean'"
                    class="flex cursor-pointer items-center justify-between gap-4 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container)] px-4 py-3"
                  >
                    <span class="min-w-0 text-sm font-medium text-[var(--md-sys-color-on-surface)]">
                      <span class="inline-flex flex-wrap items-center gap-2">
                        <span>{{ fieldLabel(activeSection, field) }}</span>
                        <StatusBadge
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
                      :selected="Boolean(drafts[activeEntry.id]?.[field.key])"
                      :data-testid="`field-${field.key}`"
                      :disabled="formDisabled || fieldReadOnly(field)"
                      @change="updateBoolean(activeEntry.id, field.key, $event)"
                    />
                  </label>

                  <template v-else>
                    <div
                      v-if="field.sensitive"
                      class="mb-1.5 flex items-center justify-between gap-2 px-0.5"
                    >
                      <span class="text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">
                        {{ fieldLabel(activeSection, field) }}
                      </span>
                      <StatusBadge
                        :data-testid="`secret-status-${field.key}`"
                        size="sm"
                        :tone="sys.hasSecret(activeSection.key, field.key) ? 'success' : 'neutral'"
                        :label="t(sys.hasSecret(activeSection.key, field.key) ? 'admin.system.secretConfigured' : 'admin.system.secretUnconfigured')"
                      />
                    </div>

                    <span
                      v-if="field.status"
                      class="pointer-events-none absolute -top-2.5 right-3 z-10 rounded-full bg-[var(--md-custom-color-warning-container)] px-2 py-0.5 text-[10px] font-semibold text-[var(--md-custom-color-on-warning-container)]"
                    >
                      {{ t(`admin.system.status.${field.status}`) }}
                    </span>

                    <SettingsImageField
                      v-if="field.type === 'image'"
                      :model-value="String(drafts[activeEntry.id]?.[field.key] ?? '')"
                      :label="fieldLabel(activeSection, field)"
                      :supporting-text="field.hasHelp ? fieldHelp(activeSection, field) : ''"
                      :test-id="`field-${field.key}`"
                      :disabled="formDisabled || fieldReadOnly(field)"
                      @update:model-value="updateImage(activeEntry.id, field.key, $event)"
                    />

                    <QuoteLibraryEditor
                      v-else-if="field.type === 'quote-list'"
                      :model-value="quoteEntries(activeEntry.id, field.key)"
                      :disabled="formDisabled"
                      @update:model-value="updateQuotes(activeEntry.id, field.key, $event)"
                    />

                    <md-outlined-select
                      v-else-if="field.type === 'select'"
                      class="w-full"
                      menu-positioning="fixed"
                      :label="fieldLabel(activeSection, field)"
                      :value="String(drafts[activeEntry.id]?.[field.key] ?? '')"
                      :data-testid="`field-${field.key}`"
                      :disabled="formDisabled || fieldReadOnly(field)"
                      @change="updateField(activeEntry.id, field, $event)"
                    >
                      <md-select-option v-for="opt in field.options" :key="opt.value" :value="opt.value">
                        <div slot="headline">
                          {{ t(opt.labelKey) }}
                        </div>
                      </md-select-option>
                    </md-outlined-select>

                    <md-outlined-text-field
                      v-else-if="field.type === 'textarea'"
                      class="w-full"
                      type="textarea"
                      :label="fieldLabel(activeSection, field)"
                      :value="String(drafts[activeEntry.id]?.[field.key] ?? '')"
                      :data-testid="`field-${field.key}`"
                      rows="3"
                      :placeholder="field.sensitive ? t('admin.system.sensitivePlaceholder') : ''"
                      :disabled="formDisabled || fieldReadOnly(field)"
                      :supporting-text="field.hasHelp ? fieldHelp(activeSection, field) : ''"
                      @input="updateField(activeEntry.id, field, $event)"
                    />

                    <md-outlined-text-field
                      v-else
                      class="w-full"
                      :type="field.type === 'password' ? 'password' : field.type === 'url' ? 'url' : field.type === 'number' ? 'number' : 'text'"
                      :label="fieldLabel(activeSection, field)"
                      :value="String(drafts[activeEntry.id]?.[field.key] ?? '')"
                      :data-testid="`field-${field.key}`"
                      :disabled="formDisabled || fieldReadOnly(field)"
                      :placeholder="field.sensitive ? t('admin.system.sensitivePlaceholder') : ''"
                      :supporting-text="field.hasHelp ? fieldHelp(activeSection, field) : ''"
                      @input="updateField(activeEntry.id, field, $event)"
                    />
                  </template>
                </div>
              </div>
            </fieldset>
            <div class="flex items-center justify-end gap-2 pt-2">
              <md-outlined-button type="button" :disabled="formDisabled" @click="resetEntry(activeEntry)">
                {{ t('admin.system.reset') }}
              </md-outlined-button>
              <md-filled-button
                type="submit"
                data-testid="settings-save"
                :disabled="formDisabled"
              >
                <UIcon v-if="savingEntryId === activeEntry.id" slot="icon" name="i-lucide-loader-2" class="animate-spin" />
                {{ t('admin.common.save') }}
              </md-filled-button>
            </div>
          </form>
        </div>

        <MailTestPanel
          v-if="activeEntry?.id === 'mail'"
          :default-recipient="String(drafts.mail?.fromAddress ?? '')"
          :dirty="mailDirty"
        />
      </div>
    </div>

    <UnsavedChangesGuard :dirty="pageDirty" />
  </section>
</template>
