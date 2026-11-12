<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'
import type { StorageAdapterField } from '../../../features/system/api/storage-admin'

/**
 * 一组存储设置的输入框：适配器的字段与交付方式的字段都用它。明文设置在上，加密凭据另起一组；
 * 已保存过的凭据不回显，留空表示不改。
 */
const props = defineProps<{
  fields: StorageAdapterField[]
  settings: Record<string, string>
  secrets: Record<string, string>
  configuredSecretKeys: string[]
  /** 已被引用的位置中，已确定的存储目标字段；尚未配置的字段仍可补齐。 */
  lockedFieldKeys: string[]
}>()

const emit = defineEmits<{
  'update:setting': [key: string, value: string]
  'update:secret': [key: string, value: string]
}>()

const { t } = useI18n()
const plainFields = computed(() => props.fields.filter(field => !field.secret))
const secretFields = computed(() => props.fields.filter(field => field.secret))

function inputType(field: StorageAdapterField) {
  if (field.type === 'NUMBER') return 'number'
  return field.type === 'URL' ? 'url' : 'text'
}

function configured(key: string) {
  return props.configuredSecretKeys.includes(key)
}

function locked(field: StorageAdapterField) {
  return props.lockedFieldKeys.includes(field.key)
}

function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}
</script>

<template>
  <div>
    <div v-if="plainFields.length" class="storage-fields">
      <md-outlined-text-field
        v-for="field in plainFields"
        :key="field.key"
        class="w-full"
        :type="inputType(field)"
        :label="field.label"
        :value="settings[field.key] ?? ''"
        :required="field.required"
        :disabled="locked(field)"
        :supporting-text="locked(field) ? t('storageAdmin.lockedFieldHelp') : field.help ?? ''"
        @input="emit('update:setting', field.key, valueFromEvent($event))"
      />
    </div>
    <template v-if="secretFields.length">
      <h4 class="mb-3 mt-6 text-sm font-bold text-[var(--md-sys-color-on-surface)]">{{ t('storageAdmin.credentials') }}</h4>
      <div class="storage-fields">
        <md-outlined-text-field
          v-for="field in secretFields"
          :key="field.key"
          class="w-full"
          type="password"
          :label="`${field.label}${configured(field.key) ? ` · ${t('storageAdmin.configured')}` : ''}`"
          :value="secrets[field.key] ?? ''"
          :required="field.required && !configured(field.key)"
          :disabled="locked(field)"
          autocomplete="new-password"
          :placeholder="t('storageAdmin.keepSecret')"
          :supporting-text="field.help ?? ''"
          @input="emit('update:secret', field.key, valueFromEvent($event))"
        />
      </div>
    </template>
  </div>
</template>

<style scoped>
.storage-fields { display: grid; gap: 1.25rem; }
.storage-fields > * { min-width: 0; }
@container storage-editor (min-width: 36rem) {
  .storage-fields { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
