<script setup lang="ts">
import LoadErrorState from '../../ui/LoadErrorState.vue'
import ConfirmDialog from '../../ui/ConfirmDialog.vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { ApiError } from '../../../services/http'
import {
  fetchStorageAdapters, fetchStorageDeliveryModes, fetchStorageLocations, saveStorageLocation, testStorageLocation,
  type SaveStorageLocation, type StorageAdapterDescriptor, type StorageAdapterField, type StorageDeliveryMode,
  type StorageLocation
} from '../../../features/system/api/storageAdmin'
import StorageFieldGroup from './StorageFieldGroup.vue'
import { selectedOf, textOf } from '../../../utils/controlValue'

/** 只有经媒体网关交付时才用得上交付地址 */
const GATEWAY_DELIVERY = 'worker-gateway'

const feedback = useFeedback()
const { t } = useI18n()
const adapters = ref<StorageAdapterDescriptor[]>([])
const deliveryModes = ref<StorageDeliveryMode[]>([])
const locations = ref<StorageLocation[]>([])
const selectedCode = ref('')
const loading = ref(false)
const saving = ref(false)
const testing = ref(false)
const existing = ref(false)
const draft = reactive<SaveStorageLocation>(emptyDraft())
const loaded = ref(false)
const loadFailed = ref(false)
const editVersion = ref(0)
const baseline = ref('')
const pendingSwitch = ref<(() => void) | null>(null)
const { sessionKey } = useAuthSession()
const reads = useRequestScope(sessionKey)
const writes = useRequestScope(() => JSON.stringify([sessionKey.value, editVersion.value]))
watch(sessionKey, () => {
  adapters.value = []; deliveryModes.value = []; locations.value = []
  loading.value = false; loaded.value = false; loadFailed.value = false
  pendingSwitch.value = null; baseline.value = ''
  createNew()
}, { flush: 'sync' })

function changeEditor() {
  editVersion.value += 1
  saving.value = false
  testing.value = false
}

const adapter = computed(() => adapters.value.find(item => item.providerKind === draft.providerKind))
const deliveryFields = computed(() => deliveryModes.value.find(mode => mode.code === draft.deliveryMode)?.fields ?? [])
const selectedLocation = computed(() => locations.value.find(item => item.locationCode === selectedCode.value))
const configuredSecretKeys = computed(() => selectedLocation.value?.configuredSecretKeys ?? [])
const bindingLocked = computed(() => existing.value && Boolean(selectedLocation.value?.referenced))
const usesGateway = computed(() => draft.deliveryMode === GATEWAY_DELIVERY)
const lockedFieldKeys = computed(() => bindingLocked.value
  ? adapter.value?.fields
    .filter(field => field.locationBinding && (field.secret
      ? configuredSecretKeys.value.includes(field.key)
      : Boolean((selectedLocation.value?.settings[field.key] || field.defaultValue)?.trim())))
    .map(field => field.key) ?? []
  : [])
const lockedFieldNames = computed(() => adapter.value?.fields
  .filter(field => lockedFieldKeys.value.includes(field.key))
  .map(field => field.label)
  .join(t('storageAdmin.fieldSeparator')) ?? '')

function locationAdapter(location: StorageLocation) {
  return adapters.value.find(item => item.providerKind === location.providerKind)
}

function emptyDraft(): SaveStorageLocation {
  return {
    locationCode: '', displayName: '', providerKind: '', enabled: true, defaultUpload: false,
    deliveryMode: '', deliveryBaseUrl: '', settings: {}, secrets: {}
  }
}

function report(error: unknown) {
  if (error instanceof ApiError) error.silent = true
  feedback.error(error instanceof Error ? error : t('admin.common.operationFailed'))
}

/** 没填的字段补上默认值；已填的不动 */
function fillDefaults(fields: StorageAdapterField[]) {
  for (const field of fields) {
    const target = field.secret ? draft.secrets : draft.settings
    if (target[field.key] == null) target[field.key] = field.defaultValue ?? ''
  }
}

function selectDeliveryMode(code: string) {
  draft.deliveryMode = code
  fillDefaults(deliveryFields.value)
}

function applyAdapterDefaults(kind: string, preserve = false) {
  const next = adapters.value.find(item => item.providerKind === kind)
  if (!next) return
  draft.providerKind = kind
  if (!preserve) {
    draft.settings = {}
    draft.secrets = {}
  }
  fillDefaults(next.fields)
  if (next.readOnly || next.serverUploadTransit) draft.defaultUpload = false
  selectDeliveryMode(next.deliveryModes.includes(draft.deliveryMode) ? draft.deliveryMode : next.deliveryModes[0] ?? '')
}

function deliveryLabel(code: string) {
  return t(`storageAdmin.deliveryModes.${code}`)
}

function snapshotDraft(): string {
  return JSON.stringify({
    locationCode: draft.locationCode,
    displayName: draft.displayName,
    providerKind: draft.providerKind,
    enabled: draft.enabled,
    defaultUpload: draft.defaultUpload,
    deliveryMode: draft.deliveryMode,
    deliveryBaseUrl: usesGateway.value ? draft.deliveryBaseUrl : '',
    settings: draft.settings,
    hasSecrets: Object.values(draft.secrets).some(Boolean)
  })
}

const isDirty = computed(() => loaded.value && baseline.value !== '' && snapshotDraft() !== baseline.value)

function guardSwitch(next: () => void) {
  if (isDirty.value) {
    pendingSwitch.value = next
    return
  }
  next()
}

function confirmSwitch() {
  const action = pendingSwitch.value
  pendingSwitch.value = null
  action?.()
}

function edit(location: StorageLocation) {
  changeEditor()
  existing.value = true
  selectedCode.value = location.locationCode
  Object.assign(draft, {
    locationCode: location.locationCode, displayName: location.displayName, providerKind: location.providerKind,
    enabled: location.enabled, defaultUpload: location.defaultUpload, deliveryMode: location.deliveryMode,
    deliveryBaseUrl: location.deliveryBaseUrl ?? '', settings: { ...location.settings }, secrets: {}
  })
  applyAdapterDefaults(location.providerKind, true)
  baseline.value = snapshotDraft()
}

function createNew() {
  changeEditor()
  existing.value = false
  selectedCode.value = ''
  Object.assign(draft, emptyDraft())
  const first = adapters.value[0]
  if (first) applyAdapterDefaults(first.providerKind)
  baseline.value = snapshotDraft()
}

function createFromCurrent() {
  changeEditor()
  const source = { ...draft, settings: { ...draft.settings } }
  existing.value = false
  selectedCode.value = ''
  Object.assign(draft, source, {
    locationCode: '', displayName: '', defaultUpload: false, secrets: {}
  })
  baseline.value = snapshotDraft()
}

async function load() {
  const request = reads.begin(true)
  const opened = editVersion.value
  loading.value = true
  loaded.value = false
  loadFailed.value = false
  try {
    const [adapterList, modeList, locationList] = await Promise.all([
      fetchStorageAdapters({ signal: request.signal }), fetchStorageDeliveryModes({ signal: request.signal }),
      fetchStorageLocations({ signal: request.signal })
    ])
    if (!request.current()) return
    adapters.value = adapterList
    deliveryModes.value = modeList
    locations.value = locationList
    loaded.value = true
    if (opened === editVersion.value) {
      const retained = selectedLocation.value ?? locationList[0]
      if (retained) edit(retained)
      else createNew()
    }
  } catch (error) {
    if (!request.current()) return
    loadFailed.value = true
    report(error)
  } finally {
    if (request.current()) loading.value = false
    request.finish()
  }
}

async function save() {
  if (!loaded.value || loading.value || saving.value) return
  const request = writes.begin()
  saving.value = true
  try {
    // 其它交付方式残留的设置照发：后端只收当前适配器与交付方式认得的字段
    const saved = await saveStorageLocation({
      ...draft,
      deliveryBaseUrl: usesGateway.value ? draft.deliveryBaseUrl : '',
      settings: { ...draft.settings },
      secrets: { ...draft.secrets }
    }, { signal: request.signal })
    if (!request.current()) return
    // 保存返回后清除已提交的明文密钥；列表刷新失败也不能把它留在表单中。
    draft.secrets = {}
    const updated = await fetchStorageLocations({ signal: request.signal })
    if (!request.current()) return
    locations.value = updated
    feedback.success(t('storageAdmin.saved'))
    edit(saved)
  } catch (error) {
    if (request.current()) report(error)
  } finally {
    if (request.current()) saving.value = false
    request.finish()
  }
}

async function testConnection() {
  if (!loaded.value || !existing.value || isDirty.value || testing.value || saving.value) return
  const request = writes.begin()
  testing.value = true
  try {
    await testStorageLocation(draft.locationCode, { signal: request.signal })
    if (request.current()) feedback.success(t('storageAdmin.testSuccess'))
  } catch (error) {
    if (request.current()) report(error)
  } finally {
    if (request.current()) testing.value = false
    request.finish()
  }
}

function setSetting(key: string, value: string) {
  draft.settings[key] = value
}

function setSecret(key: string, value: string) {
  draft.secrets[key] = value
}

onMounted(load)

defineExpose({ reload: load, pending: loading, isDirty })
</script>

<!-- Material Web components expose native named slots. -->
<template>
  <div class="storage-manager">
    <div class="storage-layout">
      <aside :aria-label="t('storageAdmin.title')" class="storage-sidebar rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-4">
        <div class="mb-4 flex items-start justify-between gap-3">
          <div class="min-w-0">
            <h2 class="font-bold text-[var(--md-sys-color-on-surface)]">
              {{ t('storageAdmin.title') }}
            </h2>
            <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('storageAdmin.description') }}
            </p>
          </div>
          <md-filled-button class="shrink-0" type="button" :disabled="!loaded" @click="guardSwitch(createNew)">
            <UIcon slot="icon" name="i-lucide-plus" />{{ t('storageAdmin.create') }}
          </md-filled-button>
        </div>
        <div v-if="loading" class="grid min-h-32 place-items-center">
          <md-circular-progress indeterminate :aria-label="t('common.loading')" />
        </div>
        <LoadErrorState v-else-if="loadFailed" compact :pending="loading" :message="t('admin.common.operationFailed')" retry-test-id="storage-load-retry" @retry="load" />
        <md-list v-else class="storage-list" :aria-label="t('storageAdmin.title')">
          <md-list-item
            v-for="item in locations"
            :key="item.locationCode"
            type="button"
            class="storage-location"
            :class="{ 'storage-location--active': selectedCode === item.locationCode }"
            :aria-selected="selectedCode === item.locationCode"
            :data-location-code="item.locationCode"
            @click="selectedCode === item.locationCode ? undefined : guardSwitch(() => edit(item))"
          >
            <span slot="headline" class="storage-location__heading">
              <span class="storage-location__name">{{ item.displayName }}</span>
              <UIcon v-if="selectedCode === item.locationCode" name="i-lucide-check" class="size-5 shrink-0" />
            </span>
            <span slot="supporting-text" class="storage-location__details">
              <span class="storage-location__provider">{{ locationAdapter(item)?.displayName ?? item.providerKind }}</span>
              <span class="storage-location__statuses">
                <span
                  v-if="item.defaultUpload"
                  class="storage-status storage-status--default"
                >{{ t('storageAdmin.defaultBadge') }}</span>
                <span v-if="locationAdapter(item)?.readOnly" class="storage-status">{{ t('storageAdmin.readOnly') }}</span>
                <span class="storage-location__state">{{ item.enabled ? t('storageAdmin.enabled') : t('storageAdmin.disabled') }}</span>
              </span>
            </span>
          </md-list-item>
          <p v-if="!locations.length" class="py-8 text-center text-sm text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('storageAdmin.empty') }}
          </p>
        </md-list>
      </aside>

      <form v-if="loaded" class="storage-editor rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-4 sm:p-6" @submit.prevent="save">
        <header class="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 class="font-bold text-[var(--md-sys-color-on-surface)]">
              {{ existing ? t('storageAdmin.edit') : t('storageAdmin.createLocation') }}
            </h2>
            <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('storageAdmin.applyNotice') }}
            </p>
            <p v-if="existing && isDirty" class="mt-1 text-xs font-medium text-[var(--md-custom-color-on-warning-container)]">
              {{ t('storageAdmin.saveBeforeTest') }}
            </p>
          </div>
          <md-outlined-button type="button" :disabled="!existing || testing || isDirty" @click="testConnection">
            <UIcon slot="icon" :name="testing ? 'i-lucide-loader-2' : 'i-lucide-plug-zap'" :class="testing ? 'animate-spin' : ''" />
            {{ testing ? t('storageAdmin.testing') : t('storageAdmin.test') }}
          </md-outlined-button>
        </header>
        <md-divider class="mb-5" />

        <div class="storage-basics">
          <md-outlined-text-field
            class="w-full"
            :label="t('storageAdmin.code')"
            :value="draft.locationCode"
            :disabled="existing"
            required
            pattern="[a-z][a-z0-9-]{1,62}"
            :supporting-text="t('storageAdmin.codeHelp')"
            @input="draft.locationCode = textOf($event).trim()"
          />
          <md-outlined-text-field
            class="w-full"
            :label="t('storageAdmin.name')"
            :value="draft.displayName"
            required
            maxlength="128"
            @input="draft.displayName = textOf($event).trim()"
          />
          <md-outlined-select
            class="w-full"
            menu-positioning="fixed"
            data-testid="storage-provider"
            :label="t('storageAdmin.provider')"
            :value="draft.providerKind"
            :disabled="existing"
            required
            @change="applyAdapterDefaults(textOf($event))"
          >
            <md-select-option
              v-for="item in adapters"
              :key="item.providerKind"
              :value="item.providerKind"
              :display-text="item.displayName"
            >
              <div slot="headline">
                {{ item.displayName }}
              </div>
            </md-select-option>
          </md-outlined-select>
          <md-outlined-select
            class="w-full"
            menu-positioning="fixed"
            data-testid="storage-delivery-mode"
            :label="t('storageAdmin.delivery')"
            :value="draft.deliveryMode"
            required
            @change="selectDeliveryMode(textOf($event))"
          >
            <md-select-option
              v-for="mode in adapter?.deliveryModes"
              :key="mode"
              :value="mode"
              :display-text="deliveryLabel(mode)"
            >
              <div slot="headline">
                {{ deliveryLabel(mode) }}
              </div>
            </md-select-option>
          </md-outlined-select>
        </div>

        <p v-if="draft.deliveryMode" class="mt-3 text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]" data-testid="storage-delivery-help">
          {{ t(`storageAdmin.deliveryModeHelp.${draft.deliveryMode}`) }}
        </p>

        <p v-if="adapter?.serverUploadTransit" class="mt-5 text-sm text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('storageAdmin.serverTransitNotice') }}
        </p>
        <p v-if="adapter?.readOnly" class="mt-5 text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]" data-testid="storage-read-only-notice">
          {{ t('storageAdmin.readOnlyNotice') }}
        </p>

        <section v-if="adapter" class="mt-6" data-testid="storage-adapter-settings">
          <h3 class="text-sm font-bold text-[var(--md-sys-color-on-surface)]">
            {{ adapter.displayName }}
          </h3>
          <p class="mb-4 text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ adapter.description }}
          </p>
          <div
            v-if="bindingLocked && lockedFieldNames"
            class="mb-5 rounded-xl bg-[var(--md-sys-color-surface-container)] p-4 text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]"
            data-testid="storage-binding-notice"
          >
            <p>{{ t('storageAdmin.bindingNotice', { fields: lockedFieldNames }) }}</p>
            <p class="mt-2">
              {{ t('storageAdmin.newLocationHelp') }}
            </p>
            <md-text-button class="mt-2" type="button" data-testid="storage-create-from-current" @click="createFromCurrent">
              <UIcon slot="icon" name="i-lucide-copy-plus" />{{ t('storageAdmin.createFromCurrent') }}
            </md-text-button>
          </div>
          <StorageFieldGroup
            :fields="adapter.fields"
            :settings="draft.settings"
            :secrets="draft.secrets"
            :configured-secret-keys="configuredSecretKeys"
            :locked-field-keys="lockedFieldKeys"
            @update:setting="setSetting"
            @update:secret="setSecret"
          />
        </section>

        <section v-if="usesGateway || deliveryFields.length" class="mt-6" data-testid="storage-delivery-settings">
          <h3 class="text-sm font-bold text-[var(--md-sys-color-on-surface)]">
            {{ t('storageAdmin.deliverySettings') }} · {{ deliveryLabel(draft.deliveryMode) }}
          </h3>
          <p class="mb-4 text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('storageAdmin.deliverySettingsHelp') }}
          </p>
          <md-outlined-text-field
            v-if="usesGateway"
            class="mb-4 w-full"
            :label="t('storageAdmin.deliveryUrl')"
            :value="draft.deliveryBaseUrl"
            required
            :supporting-text="t('storageAdmin.deliveryHelp')"
            @input="draft.deliveryBaseUrl = textOf($event).trim()"
          />
          <StorageFieldGroup
            :fields="deliveryFields"
            :settings="draft.settings"
            :secrets="draft.secrets"
            :configured-secret-keys="configuredSecretKeys"
            :locked-field-keys="lockedFieldKeys"
            @update:setting="setSetting"
            @update:secret="setSecret"
          />
        </section>

        <md-divider class="mt-6" />
        <div class="mt-4 flex flex-wrap items-center justify-between gap-4">
          <div class="flex flex-wrap gap-5 text-sm">
            <label class="flex cursor-pointer items-center gap-3">
              <md-switch :selected="draft.enabled" @change="draft.enabled = selectedOf($event)" />
              {{ t('storageAdmin.enabled') }}
            </label>
            <label class="flex cursor-pointer items-center gap-3" :title="adapter?.readOnly ? t('storageAdmin.readOnlyNotice') : undefined">
              <md-switch
                data-testid="storage-default-upload"
                :selected="draft.defaultUpload"
                :disabled="adapter?.readOnly || adapter?.serverUploadTransit"
                @change="draft.defaultUpload = selectedOf($event)"
              />
              {{ t('storageAdmin.defaultUpload') }}
            </label>
          </div>
          <md-filled-button type="submit" :disabled="saving">
            {{ saving ? t('storageAdmin.saving') : t('storageAdmin.save') }}
          </md-filled-button>
        </div>
        <p class="mt-3 text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('storageAdmin.keyNotice') }}
        </p>
      </form>
    </div>

    <ConfirmDialog
      :open="Boolean(pendingSwitch)"
      :title="t('storageAdmin.discardTitle')"
      :message="t('storageAdmin.discardConfirm')"
      :confirm-label="t('storageAdmin.discardAction')"
      tone="danger"
      @close="pendingSwitch = null"
      @confirm="confirmSwitch"
    />
  </div>
</template>

<style scoped>
.storage-manager { container: storage-manager / inline-size; min-width: 0; }
.storage-layout { display: grid; align-items: start; gap: 1.5rem; }
.storage-sidebar, .storage-editor { min-width: 0; }
.storage-editor { container: storage-editor / inline-size; }
.storage-basics { display: grid; gap: 1.25rem; }
.storage-list { display: grid; gap: 0.5rem; --md-list-container-color: transparent; }
.storage-location {
  display: block;
  width: 100%;
  min-width: 0;
  border: 1px solid transparent;
  border-radius: var(--md-sys-shape-large);
  color: var(--md-sys-color-on-surface);
  background: transparent;
  text-align: start;
  cursor: pointer;
  --md-list-item-label-text-color: var(--md-sys-color-on-surface);
  --md-list-item-supporting-text-color: var(--md-sys-color-on-surface-variant);
}
.storage-location:hover { background: var(--md-sys-color-surface-container-high); }
.storage-location--active, .storage-location--active:hover {
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
  --md-list-item-label-text-color: var(--md-sys-color-on-secondary-container);
  --md-list-item-supporting-text-color: var(--md-sys-color-on-secondary-container);
}
.storage-location__heading { display: flex; align-items: start; justify-content: space-between; gap: 0.75rem; }
.storage-location__details { display: grid; gap: 0.5rem; margin-top: 0.5rem; }
.storage-location__name { min-width: 0; font-weight: 600; overflow-wrap: anywhere; line-height: 1.5; }
.storage-location__provider { font-size: 0.75rem; line-height: 1.5; overflow-wrap: anywhere; }
.storage-location__statuses { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
.storage-status { border-radius: 999px; padding: 0.25rem 0.625rem; font-size: 0.75rem; line-height: 1.5; white-space: nowrap; background: var(--md-sys-color-surface-container-high); }
.storage-status--default { background: var(--md-custom-color-success-container); color: var(--md-custom-color-on-success-container); }
.storage-location__state { font-size: 0.75rem; white-space: nowrap; }
@container storage-manager (min-width: 64rem) {
  .storage-layout { grid-template-columns: minmax(16rem, 20rem) minmax(0, 1fr); }
}
@container storage-editor (min-width: 36rem) {
  .storage-basics { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
