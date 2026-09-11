<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { ApiError } from '../../../services/http'
import {
  fetchStorageAdapters, fetchStorageLocations, saveStorageLocation, testStorageLocation,
  type SaveStorageLocation, type StorageAdapterDescriptor, type StorageLocation
} from '../../../services/admin/storage'

const feedback = useFeedback()
const adapters = ref<StorageAdapterDescriptor[]>([])
const locations = ref<StorageLocation[]>([])
const selectedCode = ref('')
const loading = ref(false)
const saving = ref(false)
const testing = ref(false)
const existing = ref(false)
const draft = reactive<SaveStorageLocation>(emptyDraft())

const adapter = computed(() => adapters.value.find(item => item.providerKind === draft.providerKind))
const publicFields = computed(() => adapter.value?.fields.filter(field => !field.secret) ?? [])
const secretFields = computed(() => adapter.value?.fields.filter(field => field.secret) ?? [])
const selectedLocation = computed(() => locations.value.find(item => item.locationCode === selectedCode.value))

function emptyDraft(): SaveStorageLocation {
  return { locationCode: '', displayName: '', providerKind: '', enabled: true, defaultUpload: false, deliveryMode: '', deliveryBaseUrl: '', settings: {}, secrets: {} }
}

function report(error: unknown) {
  if (error instanceof ApiError) error.silent = true
  feedback.error(error instanceof Error ? error : '操作失败')
}

function applyAdapterDefaults(kind: string, preserve = false) {
  const next = adapters.value.find(item => item.providerKind === kind)
  if (!next) return
  draft.providerKind = kind
  if (!preserve) { draft.settings = {}; draft.secrets = {} }
  for (const field of next.fields) {
    const target = field.secret ? draft.secrets : draft.settings
    if (target[field.key] == null) target[field.key] = field.defaultValue ?? ''
  }
  if (!next.deliveryModes.includes(draft.deliveryMode)) draft.deliveryMode = next.deliveryModes[0] ?? 'application-stream'
}

function edit(location: StorageLocation) {
  existing.value = true
  selectedCode.value = location.locationCode
  Object.assign(draft, {
    locationCode: location.locationCode, displayName: location.displayName, providerKind: location.providerKind,
    enabled: location.enabled, defaultUpload: location.defaultUpload, deliveryMode: location.deliveryMode,
    deliveryBaseUrl: location.deliveryBaseUrl ?? '', settings: { ...location.settings }, secrets: {}
  })
  applyAdapterDefaults(location.providerKind, true)
}

function createNew() {
  existing.value = false
  selectedCode.value = ''
  Object.assign(draft, emptyDraft())
  const first = adapters.value[0]
  if (first) applyAdapterDefaults(first.providerKind)
}

async function load() {
  loading.value = true
  try {
    const [adapterList, locationList] = await Promise.all([fetchStorageAdapters(), fetchStorageLocations()])
    adapters.value = adapterList
    locations.value = locationList
    const retained = selectedLocation.value ?? locationList[0]
    if (retained) edit(retained); else createNew()
  } catch (error) { report(error) } finally { loading.value = false }
}

async function save() {
  saving.value = true
  try {
    const saved = await saveStorageLocation({ ...draft, settings: { ...draft.settings }, secrets: { ...draft.secrets } })
    feedback.success('存储位置已保存；敏感凭据不会回显')
    await load()
    edit(saved)
  } catch (error) { report(error) } finally { saving.value = false }
}

async function testConnection() {
  if (!existing.value) return
  testing.value = true
  try { await testStorageLocation(draft.locationCode); feedback.success('连接测试成功') }
  catch (error) { report(error) } finally { testing.value = false }
}

function isSecretConfigured(key: string) {
  return selectedLocation.value?.configuredSecretKeys.includes(key) ?? false
}

function isBindingLocked(locationBinding: boolean) {
  return existing.value && Boolean(selectedLocation.value?.referenced) && locationBinding
}

function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}

function selectedFromEvent(event: Event): boolean {
  return Boolean((event.target as EventTarget & { selected?: boolean }).selected)
}

function setSetting(key: string, event: Event) {
  draft.settings[key] = valueFromEvent(event)
}

function setSecret(key: string, event: Event) {
  draft.secrets[key] = valueFromEvent(event)
}

onMounted(load)
</script>

<!-- Material Web components expose native named slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <div class="grid gap-5 xl:grid-cols-[320px_minmax(0,1fr)]">
    <aside class="rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-4">
      <div class="mb-4 flex items-center justify-between">
        <div><h2 class="font-bold text-[var(--md-sys-color-on-surface)]">存储位置</h2><p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">位置与厂商适配器相互独立</p></div>
        <md-filled-button type="button" @click="createNew"><UIcon slot="icon" name="i-lucide-plus" />新增</md-filled-button>
      </div>
      <div v-if="loading" class="grid min-h-32 place-items-center"><md-circular-progress indeterminate aria-label="正在加载存储位置" /></div>
      <md-list v-else class="storage-list">
        <md-list-item v-for="item in locations" :key="item.locationCode" type="button" :class="{ 'storage-list__item--active': selectedCode === item.locationCode }" @click="edit(item)">
          <div slot="headline" class="flex items-center gap-2"><span>{{ item.displayName }}</span><span v-if="item.defaultUpload" class="rounded-full bg-[var(--md-custom-color-success-container)] px-2 py-0.5 text-[10px] text-[var(--md-custom-color-on-success-container)]">默认上传</span></div>
          <div slot="supporting-text"><span class="font-mono">{{ item.locationCode }} · {{ item.providerKind }}</span><span class="ml-2">{{ item.enabled ? '已启用' : '已停用' }}</span></div>
          <UIcon v-if="selectedCode === item.locationCode" slot="end" name="i-lucide-check" />
        </md-list-item>
        <p v-if="!locations.length" class="py-8 text-center text-sm text-[var(--md-sys-color-on-surface-variant)]">暂无存储位置</p>
      </md-list>
    </aside>

    <form class="rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-6" @submit.prevent="save">
      <header class="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div><h2 class="font-bold text-[var(--md-sys-color-on-surface)]">{{ existing ? '编辑存储位置' : '新增存储位置' }}</h2><p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">保存后运行时会自动重建该位置的 Provider，无需重启服务。</p></div>
        <md-outlined-button type="button" :disabled="!existing || testing" @click="testConnection"><UIcon slot="icon" :name="testing ? 'i-lucide-loader-2' : 'i-lucide-plug-zap'" :class="testing ? 'animate-spin' : ''" />{{ testing ? '测试中…' : '连接测试' }}</md-outlined-button>
      </header>
      <md-divider class="mb-5" />

      <div class="grid gap-4 md:grid-cols-2">
        <md-outlined-text-field class="w-full" label="位置代码" :value="draft.locationCode" :disabled="existing" required pattern="[a-z][a-z0-9-]{1,62}" supporting-text="保存到媒体资产的稳定标识，创建后不可修改" @input="draft.locationCode = valueFromEvent($event).trim()" />
        <md-outlined-text-field class="w-full" label="显示名称" :value="draft.displayName" required maxlength="128" @input="draft.displayName = valueFromEvent($event).trim()" />
        <md-outlined-select class="w-full" label="厂商适配器" :value="draft.providerKind" :disabled="existing" required @change="applyAdapterDefaults(valueFromEvent($event))"><md-select-option v-for="item in adapters" :key="item.providerKind" :value="item.providerKind"><div slot="headline">{{ item.displayName }} ({{ item.providerKind }})</div></md-select-option></md-outlined-select>
        <md-outlined-select class="w-full" label="交付方式" :value="draft.deliveryMode" required @change="draft.deliveryMode = valueFromEvent($event)"><md-select-option v-for="mode in adapter?.deliveryModes" :key="mode" :value="mode"><div slot="headline">{{ mode }}</div></md-select-option></md-outlined-select>
        <md-outlined-text-field class="w-full md:col-span-2" type="url" label="交付基础 URL" :value="draft.deliveryBaseUrl" supporting-text="仅 Worker 网关等交付模式需要" @input="draft.deliveryBaseUrl = valueFromEvent($event).trim()" />
      </div>

      <div v-if="adapter" class="mt-6"><h3 class="text-sm font-bold text-[var(--md-sys-color-on-surface)]">{{ adapter.displayName }}</h3><p class="mb-4 text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ adapter.description }}</p>
        <p v-if="selectedLocation?.referenced" class="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700 dark:bg-amber-950/30 dark:text-amber-300">该位置已被媒体资产或上传会话引用。为保证历史对象仍可定位，带“位置绑定”标记的字段已锁定；如需迁移 Bucket、Endpoint 或根目录，请新建存储位置。</p>
        <div class="grid gap-4 md:grid-cols-2"><md-outlined-text-field v-for="field in publicFields" :key="field.key" class="w-full" :type="field.type === 'NUMBER' ? 'number' : field.type === 'URL' ? 'url' : 'text'" :label="`${field.label}${field.locationBinding ? ' · 位置绑定' : ''}`" :value="draft.settings[field.key] ?? ''" :required="field.required" :disabled="isBindingLocked(field.locationBinding)" :supporting-text="field.help ?? ''" @input="setSetting(field.key, $event)" /></div>
        <h3 v-if="secretFields.length" class="mb-3 mt-6 text-sm font-bold text-[var(--md-sys-color-on-surface)]">加密凭据</h3>
        <div class="grid gap-4 md:grid-cols-2"><md-outlined-text-field v-for="field in secretFields" :key="field.key" class="w-full" type="password" :label="`${field.label}${isSecretConfigured(field.key) ? ' · 已配置' : ''}`" :value="draft.secrets[field.key] ?? ''" :required="field.required && !isSecretConfigured(field.key)" :disabled="isBindingLocked(field.locationBinding)" autocomplete="new-password" placeholder="留空表示不修改" :supporting-text="field.help ?? ''" @input="setSecret(field.key, $event)" /></div>
      </div>

      <md-divider class="mt-6" />
      <div class="mt-4 flex flex-wrap items-center justify-between gap-4"><div class="flex flex-wrap gap-5 text-sm"><label class="flex cursor-pointer items-center gap-3"><md-switch :selected="draft.enabled" @change="draft.enabled = selectedFromEvent($event)" />启用</label><label class="flex cursor-pointer items-center gap-3"><md-switch :selected="draft.defaultUpload" @change="draft.defaultUpload = selectedFromEvent($event)" />默认上传位置</label></div><md-filled-button type="submit" :disabled="saving">{{ saving ? '保存中…' : '保存配置' }}</md-filled-button></div>
      <p class="mt-3 text-xs text-amber-600">主密钥必须由部署环境提供并安全备份；主密钥丢失后，数据库中的厂商凭据无法恢复。</p>
    </form>
  </div>
</template>

<style scoped>
.storage-list { background: transparent; }
.storage-list__item--active { background: var(--md-sys-color-secondary-container); }
</style>
