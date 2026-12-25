<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from '#imports'
import { useReducedMotion } from '../../../../composables/ui/useReducedMotion'

const props = defineProps<{
  testPrefix: string
  changes: string[]
  hint: string
  maxLength: number
  saveBlockReason: string
  busy?: boolean
}>()
const note = defineModel<string>('note', { required: true })
const { t } = useI18n()
const EDITOR = 'admin.content.review.moderatorEditor'
const reducedMotion = useReducedMotion()
const noteFieldRef = ref<HTMLElement | null>(null)
const visibleBlockReason = computed(() => {
  if (!props.saveBlockReason) return ''
  if (props.saveBlockReason === t(`${EDITOR}.inspector.blockReasons.missingNote`) && props.changes.length === 0) {
    return ''
  }
  return props.saveBlockReason
})

function focusNote() {
  const field = noteFieldRef.value
  if (!field) return
  field.focus({ preventScroll: true })
  field.scrollIntoView({ behavior: reducedMotion.value ? 'instant' : 'smooth', block: 'center' })
}

defineExpose({ focusNote })
</script>

<template>
  <div class="change-radar" :data-testid="`${testPrefix}-editor-change-summary`">
    <div class="change-radar__header" role="status">
      <UIcon
        :name="changes.length ? 'i-lucide-circle-dot' : 'i-lucide-circle-dashed'"
        class="size-3.5 shrink-0"
        :class="{ 'text-[var(--md-sys-color-primary)]': changes.length }"
      />
      <span v-if="changes.length">{{ t(`${EDITOR}.inspector.changedSummary`, { count: changes.length }) }}</span>
      <span v-else>{{ t(`${EDITOR}.inspector.noChangesYet`) }}</span>
    </div>
    <div v-if="changes.length" class="change-radar__pills">
      <span v-for="field in changes" :key="field" class="change-pill">
        {{ field }}
      </span>
    </div>
  </div>

  <md-outlined-text-field
    ref="noteFieldRef"
    class="material-field"
    :data-testid="`${testPrefix}-editor-note`"
    type="textarea"
    :label="t(`${EDITOR}.note`)"
    :placeholder="hint"
    required
    :rows="3"
    :value="note"
    :maxlength="maxLength"
    :disabled="busy || undefined"
    @input="note = ($event.target as HTMLInputElement).value"
  />

  <p v-if="visibleBlockReason" class="save-block-hint" :data-testid="`${testPrefix}-editor-save-hint`">
    <UIcon name="i-lucide-info" class="size-3.5 shrink-0" />
    <span>{{ visibleBlockReason }}</span>
  </p>
</template>

<style scoped>
.change-radar {
  display: grid;
  gap: 7px;
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--md-sys-color-surface-container);
}

.change-radar__header {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--md-sys-color-on-surface-variant);
}

.change-radar__pills {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.change-pill {
  border-radius: 9999px;
  padding: 2px 8px;
  font-size: 11px;
  font-weight: 600;
  color: var(--md-sys-color-on-primary-container);
  background: var(--md-sys-color-primary-container);
}

.save-block-hint {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: -4px 0 0;
  font-size: 12px;
  color: var(--md-sys-color-on-surface-variant);
}

.material-field {
  width: 100%;
  min-width: 0;
}
</style>
