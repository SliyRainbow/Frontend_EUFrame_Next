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
import { computed, onMounted, reactive, ref } from 'vue'
import { definePageMeta, navigateTo, useI18n, useRoute } from '#imports'
import PageHeader from '../../../components/content/common/PageHeader.vue'
import { fieldsForAdminSettingsEntry, resolveAdminSettingsEntry, type AdminSettingsEntry } from '../../../config/admin-settings-catalog'
import { systemSettingsSchema, type SettingsField, type SettingsSection } from '../../../config/system-settings-schema'
import { useAdminSystemConfig } from '../../../composables/admin/useAdminSystemConfig'
import { broadcastSiteSettingsChanged, useSiteSettings } from '../../../composables/system/useSiteSettings'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useSeo } from '../../../composables/ui/useSeo'
import { ApiError } from '../../../services/http'

definePageMeta({
  layout: 'admin',
  middleware: ['super-admin']
})

const { t } = useI18n()
const route = useRoute()
const sys = useAdminSystemConfig()
const siteSettings = useSiteSettings()
const feedback = useFeedback()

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

if (!activeEntry.value) {
  await navigateTo('/admin/system', { replace: true })
}

useSeo({
  title: () => {
    const sectionTitle = activeEntry.value ? t(activeEntry.value.labelKey) : ''
    return sectionTitle ? `${sectionTitle} · ${t('admin.system.title')}` : t('admin.system.title')
  },
  robots: 'noindex,nofollow'
})

type FieldValue = string | number | boolean
/** configKey -> { fieldKey -> value }；每组一份可编辑草稿。 */
const drafts = reactive<Record<string, Record<string, FieldValue>>>({})
const savingKey = ref<string | null>(null)

function fieldDefault(field: SettingsField): FieldValue {
  return field.default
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
    if (field.type === 'number') {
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

function handleError(err: unknown) {
  if (err instanceof ApiError) err.silent = true
  feedback.error(err instanceof Error ? err : t('admin.common.operationFailed'))
}

async function reload() {
  try {
    await sys.loadAll()
  } catch (err) {
    handleError(err)
  } finally {
    // 即使加载失败也用 schema 默认值建草稿，保证表单可用。
    buildAllDrafts()
  }
}

function resetSection(section: SettingsSection) {
  drafts[section.key] = buildDraft(section)
}

async function saveSection(section: SettingsSection) {
  const draft = drafts[section.key]
  if (!draft) return
  savingKey.value = section.key
  try {
    await sys.save({
      configKey: section.key,
      configName: t(activeEntry.value?.labelKey ?? `admin.system.sections.${section.key}.title`),
      description: t(activeEntry.value?.descriptionKey ?? `admin.system.sections.${section.key}.desc`),
      configValue: { ...draft }
    })
    if (section.key === 'content_policy') {
      await siteSettings.refresh()
      // 只在保存与公开设置刷新均成功后通知其它标签页，避免传播尚未可读的状态。
      if (siteSettings.loaded.value && !siteSettings.error.value) broadcastSiteSettingsChanged()
    }
    feedback.success(t('admin.common.saveSuccess'))
  } catch (err) {
    handleError(err)
  } finally {
    savingKey.value = null
  }
}

function fieldLabel(section: SettingsSection, field: SettingsField): string {
  return t(`admin.system.fields.${section.key}.${field.key}`)
}
function fieldHelp(section: SettingsSection, field: SettingsField): string {
  return t(`admin.system.help.${section.key}.${field.key}`)
}
const sectionStatus = computed(() => activeSection.value?.status ?? 'active')
const sectionReadOnly = computed(() => ['planned', 'presentation'].includes(sectionStatus.value))

onMounted(() => {
  void reload()
})
</script>

<template>
  <section data-testid="admin-system-page" class="space-y-5">
    <PageHeader
      icon="i-lucide-settings"
      :title="t('admin.system.title')"
      :description="t('admin.system.subtitle')"
    >
      <template #actions>
        <button
          type="button"
          class="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          :disabled="sys.pending.value"
          @click="reload"
        >
          <UIcon name="i-lucide-refresh-cw" :class="['size-3.5', sys.pending.value ? 'animate-spin' : '']" />
          {{ t('admin.common.refresh') }}
        </button>
      </template>
    </PageHeader>

    <!-- 表单（当前分组由侧栏二级菜单 / 路由决定） -->
    <div
      v-if="activeSection"
      :key="activeSection.key"
      data-testid="settings-section-panel"
      class="rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
    >
      <header class="mb-4 border-b border-slate-100 pb-3 dark:border-slate-800">
        <h2 class="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-100">
          <UIcon :name="activeSection.icon" class="size-5 text-blue-600 dark:text-blue-400" />
          {{ activeEntry ? t(activeEntry.labelKey) : '' }}
          <span data-testid="settings-status" class="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-slate-800">{{ t(`admin.system.status.${sectionStatus}`) }}</span>
        </h2>
        <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">{{ activeEntry ? t(activeEntry.descriptionKey) : '' }}</p>
        <p class="mt-1 text-xs text-amber-600 dark:text-amber-300">{{ t(`admin.system.statusHelp.${sectionStatus}`) }}</p>
      </header>

      <form class="space-y-4" @submit.prevent="!sectionReadOnly && saveSection(activeSection)">
        <fieldset :disabled="sectionReadOnly" class="space-y-4">
        <div class="grid gap-4 sm:grid-cols-2">
          <div
            v-for="field in activeSection.fields"
            :key="field.key"
            :class="['space-y-1.5', field.type === 'textarea' ? 'sm:col-span-2' : '']"
          >
            <!-- boolean: 开关行 -->
            <label
              v-if="field.type === 'boolean'"
              class="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2.5 dark:border-slate-700"
            >
              <span class="text-sm font-medium text-slate-700 dark:text-slate-200">
                {{ fieldLabel(activeSection, field) }}
                <span v-if="field.hasHelp" class="mt-0.5 block text-xs font-normal text-slate-400">{{ fieldHelp(activeSection, field) }}</span>
              </span>
              <input
                v-model="(drafts[activeSection.key] as Record<string, boolean>)[field.key]"
                :data-testid="`field-${field.key}`"
                type="checkbox"
                class="size-4 shrink-0 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              >
            </label>

            <!-- 其它字段 -->
            <template v-else>
              <label class="block text-xs font-semibold text-slate-500 dark:text-slate-400">
                {{ fieldLabel(activeSection, field) }}
              </label>

              <select
                v-if="field.type === 'select'"
                v-model="(drafts[activeSection.key] as Record<string, string>)[field.key]"
                :data-testid="`field-${field.key}`"
                class="h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              >
                <option v-for="opt in field.options" :key="opt.value" :value="opt.value">{{ t(opt.labelKey) }}</option>
              </select>

              <textarea
                v-else-if="field.type === 'textarea'"
                v-model="(drafts[activeSection.key] as Record<string, string>)[field.key]"
                :data-testid="`field-${field.key}`"
                rows="3"
                class="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              />

              <input
                v-else-if="field.type === 'number'"
                v-model.number="(drafts[activeSection.key] as Record<string, number>)[field.key]"
                :data-testid="`field-${field.key}`"
                type="number"
                class="h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              >

              <input
                v-else
                v-model="(drafts[activeSection.key] as Record<string, string>)[field.key]"
                :data-testid="`field-${field.key}`"
                :type="field.type === 'password' ? 'password' : 'text'"
                :placeholder="field.sensitive ? t('admin.system.sensitivePlaceholder') : ''"
                class="h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
              >

              <p v-if="field.hasHelp" class="text-xs text-slate-400">{{ fieldHelp(activeSection, field) }}</p>
            </template>
          </div>
        </div>

        </fieldset>
        <div class="flex items-center justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
          <button
            type="button"
            class="inline-flex h-9 items-center rounded-md border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            :disabled="savingKey === activeSection.key"
            @click="resetSection(activeSection)"
          >
            {{ t('admin.system.reset') }}
          </button>
          <button
            type="submit"
            data-testid="settings-save"
            class="inline-flex h-9 items-center rounded-md bg-blue-600 px-4 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:opacity-60"
            :disabled="sectionReadOnly || savingKey === activeSection.key"
          >
            <UIcon v-if="savingKey === activeSection.key" name="i-lucide-loader-2" class="mr-1 size-3.5 animate-spin" />
            {{ t('admin.common.save') }}
          </button>
        </div>
      </form>
    </div>
  </section>
</template>
