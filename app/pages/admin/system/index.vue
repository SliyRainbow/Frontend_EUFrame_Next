<script setup lang="ts">
/**
 * 系统配置：按 key 加载 / 保存。
 *
 * 字段说明：
 *   - configKey 一旦确定不应改动（后端按 key upsert，改 key 等于新建一条）。本页面用一个
 *     可编辑输入框，目的是「输入 key 后点加载查回当前值」；新值可以直接覆盖保存。
 *   - configValue 是 Map<string, unknown>。表单层用 textarea + JSON 解析处理：
 *     用户写 JSON 文本，离开输入框 / 提交时解析；解析失败给 inline 错误，不发请求。
 */
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { definePageMeta, useI18n } from '#imports'
import PageHeader from '../../../components/content/common/PageHeader.vue'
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

const form = reactive({
  configKey: '',
  configName: '',
  description: '',
  valueJson: '{\n}'
})

const jsonError = ref<string | null>(null)
const saving = ref(false)
const loaded = ref(false)

function handleError(err: unknown) {
  if (err instanceof ApiError) err.silent = true
  feedback.error(err instanceof Error ? err : t('admin.common.operationFailed'))
}

function applyData() {
  const data = sys.data.value
  if (!data) {
    form.configName = ''
    form.description = ''
    form.valueJson = '{\n}'
    return
  }
  form.configName = data.configName ?? ''
  form.description = data.description ?? ''
  form.valueJson = data.configValue ? JSON.stringify(data.configValue, null, 2) : '{\n}'
}

watch(() => sys.data.value, applyData)

async function load() {
  const key = form.configKey.trim()
  if (!key) return
  jsonError.value = null
  try {
    await sys.load(key)
    loaded.value = true
  } catch (err) {
    handleError(err)
  }
}

function tryParseJson(text: string): { ok: true; value: Record<string, unknown> } | { ok: false; error: string } {
  const trimmed = text.trim()
  if (!trimmed) return { ok: true, value: {} }
  try {
    const parsed = JSON.parse(trimmed)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return { ok: true, value: parsed as Record<string, unknown> }
    }
    return { ok: false, error: t('admin.system.jsonInvalid') }
  } catch {
    return { ok: false, error: t('admin.system.jsonInvalid') }
  }
}

const notFound = computed(() => loaded.value && sys.data.value == null)

async function save() {
  const key = form.configKey.trim()
  if (!key) return
  const parsed = tryParseJson(form.valueJson)
  if (!parsed.ok) {
    jsonError.value = parsed.error
    return
  }
  jsonError.value = null
  saving.value = true
  try {
    await sys.save({
      configKey: key,
      configName: form.configName.trim() || null,
      description: form.description.trim() || null,
      configValue: parsed.value
    })
    feedback.success(t('admin.common.saveSuccess'))
  } catch (err) {
    handleError(err)
  } finally {
    saving.value = false
  }
}

onMounted(() => {
  applyData()
})
</script>

<template>
  <section data-testid="admin-system-page" class="space-y-5">
    <PageHeader
      icon="i-lucide-settings"
      :title="t('admin.system.title')"
      :description="t('admin.system.subtitle')"
    />

    <form
      class="space-y-4 rounded-xl border border-slate-100 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
      @submit.prevent="save"
    >
      <div class="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <div class="space-y-1">
          <label class="block text-xs font-semibold text-slate-500 dark:text-slate-400">{{ t('admin.system.keyLabel') }}</label>
          <input
            v-model="form.configKey"
            type="text"
            :placeholder="t('admin.system.keyPlaceholder')"
            class="h-9 w-full rounded-md border border-slate-200 bg-white px-3 font-mono text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            @keydown.enter.prevent="load"
          >
        </div>
        <button
          type="button"
          class="inline-flex h-9 items-center rounded-md border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          :disabled="sys.pending.value || !form.configKey.trim()"
          @click="load"
        >
          <UIcon name="i-lucide-download" class="mr-1 size-3.5" />
          {{ t('admin.system.load') }}
        </button>
      </div>

      <p v-if="notFound" class="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-700 dark:bg-amber-950/30 dark:text-amber-300">
        {{ t('admin.system.notFound') }}
      </p>

      <div class="space-y-1">
        <label class="block text-xs font-semibold text-slate-500 dark:text-slate-400">{{ t('admin.system.nameLabel') }}</label>
        <input
          v-model="form.configName"
          type="text"
          class="h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
        >
      </div>

      <div class="space-y-1">
        <label class="block text-xs font-semibold text-slate-500 dark:text-slate-400">{{ t('admin.system.descriptionLabel') }}</label>
        <input
          v-model="form.description"
          type="text"
          class="h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
        >
      </div>

      <div class="space-y-1">
        <label class="block text-xs font-semibold text-slate-500 dark:text-slate-400">{{ t('admin.system.valueLabel') }}</label>
        <textarea
          v-model="form.valueJson"
          rows="14"
          spellcheck="false"
          :placeholder="t('admin.system.valuePlaceholder')"
          :class="[
            'w-full rounded-md border bg-white px-3 py-2 font-mono text-xs leading-relaxed text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:bg-slate-950 dark:text-slate-200',
            jsonError ? 'border-rose-400 dark:border-rose-700' : 'border-slate-200 dark:border-slate-700'
          ]"
        />
        <p v-if="jsonError" class="text-xs text-rose-600 dark:text-rose-300">{{ jsonError }}</p>
      </div>

      <div class="flex justify-end">
        <button
          type="submit"
          class="inline-flex h-9 items-center rounded-md bg-blue-600 px-4 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:opacity-60"
          :disabled="saving || !form.configKey.trim()"
        >
          {{ t('admin.common.save') }}
        </button>
      </div>
    </form>
  </section>
</template>
