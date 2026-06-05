<script setup lang="ts">
/**
 * 系统设置（结构化）。
 *
 * 设计取舍：
 *   - schema 驱动：分组与字段定义在 config/system-settings-schema.ts，本页据此自动渲染
 *     左侧分组导航 + 右侧表单；新增设置项只改 schema + 补一条 i18n，无需改本页。
 *   - 一次 loadAll() 拉全部配置；每个分组维护独立草稿（draft），保存按 key 提交整组 JSON。
 *     草稿初值 = 已存值 ∪ schema 默认值，保证未配置项也有合理初值且可见。
 *   - 数值字段以 number 存储，布尔以 boolean 存储；与后端 JsonMapConverter 往返一致。
 */
import { computed, onMounted, reactive, ref } from 'vue'
import { definePageMeta, useI18n } from '#imports'
import PageHeader from '../../../components/content/common/PageHeader.vue'
import { systemSettingsSchema, type SettingsField, type SettingsSection } from '../../../config/system-settings-schema'
import { useAdminSystemConfig } from '../../../composables/admin/useAdminSystemConfig'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useSeo } from '../../../composables/ui/useSeo'
import { ApiError } from '../../../services/http'

definePageMeta({
  layout: 'admin',
  middleware: ['admin']
})

const { t } = useI18n()
const sys = useAdminSystemConfig()
const feedback = useFeedback()

useSeo({
  title: () => t('admin.system.title'),
  robots: 'noindex,nofollow'
})

const sections = systemSettingsSchema
const activeKey = ref<string>(sections[0]?.key ?? '')
const activeSection = computed<SettingsSection | undefined>(
  () => sections.find((s) => s.key === activeKey.value)
)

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
      configName: t(`admin.system.sections.${section.key}.title`),
      description: t(`admin.system.sections.${section.key}.desc`),
      configValue: { ...draft }
    })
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

    <div class="grid gap-5 lg:grid-cols-[14rem_minmax(0,1fr)]">
      <!-- 分组导航 -->
      <nav
        data-testid="settings-section-nav"
        class="flex gap-1 overflow-x-auto rounded-xl border border-slate-100 bg-white p-2 shadow-sm lg:flex-col lg:overflow-visible dark:border-slate-800 dark:bg-slate-900"
      >
        <button
          v-for="section in sections"
          :key="section.key"
          type="button"
          :data-active="String(activeKey === section.key)"
          :class="[
            'inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-semibold transition',
            activeKey === section.key
              ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
              : 'text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800'
          ]"
          @click="activeKey = section.key"
        >
          <UIcon :name="section.icon" class="size-4" />
          <span class="whitespace-nowrap">{{ t(`admin.system.sections.${section.key}.title`) }}</span>
        </button>
      </nav>

      <!-- 表单 -->
      <div
        v-if="activeSection"
        :key="activeSection.key"
        data-testid="settings-section-panel"
        class="rounded-xl border border-slate-100 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
      >
        <header class="mb-4 border-b border-slate-100 pb-3 dark:border-slate-800">
          <h2 class="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-100">
            <UIcon :name="activeSection.icon" class="size-5 text-blue-600 dark:text-blue-400" />
            {{ t(`admin.system.sections.${activeSection.key}.title`) }}
          </h2>
          <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {{ t(`admin.system.sections.${activeSection.key}.desc`) }}
          </p>
        </header>

        <form class="space-y-4" @submit.prevent="saveSection(activeSection)">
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
              :disabled="savingKey === activeSection.key"
            >
              <UIcon v-if="savingKey === activeSection.key" name="i-lucide-loader-2" class="mr-1 size-3.5 animate-spin" />
              {{ t('admin.common.save') }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </section>
</template>
