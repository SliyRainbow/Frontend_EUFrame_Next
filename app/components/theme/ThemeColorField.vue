<script setup lang="ts">
/**
 * 选一个颜色：左边的色块点开是系统取色器，右边可以直接写 #rrggbb。
 * 只有写成合法的 #rrggbb 才改 v-model（存成小写）；可空的颜色多一个「自动」，清空即由主色推出。
 */
import { ref, watch } from 'vue'
import { isHexColor } from '../../utils/color'
import { textOf } from '../../utils/control-value'

const props = defineProps<{
  label: string
  testId: string
  /** 可空：给了就多一个清空按钮，清空表示「自动」 */
  autoLabel?: string
}>()

const model = defineModel<string | null>({ required: true })
const text = ref(model.value ?? '')

watch(model, (value) => { text.value = value ?? '' })

function fromPicker(event: Event) {
  const value = textOf(event)
  if (isHexColor(value)) model.value = value.toLowerCase()
}

function fromText(event: Event) {
  const value = textOf(event).trim()
  text.value = value
  if (isHexColor(value)) model.value = value.toLowerCase()
  else if (!value && props.autoLabel) model.value = null
}
</script>

<template>
  <div class="flex items-center gap-3">
    <label
      class="relative size-10 shrink-0 cursor-pointer overflow-hidden rounded-full border border-[var(--md-sys-color-outline-variant)]"
      :style="{ backgroundColor: model ?? 'transparent' }"
    >
      <span v-if="!model" class="absolute inset-0 grid place-items-center text-[var(--md-sys-color-on-surface-variant)]">
        <UIcon name="i-lucide-wand-sparkles" class="size-4" />
      </span>
      <input
        :data-testid="`${testId}-picker`"
        type="color"
        class="absolute inset-0 size-full cursor-pointer opacity-0"
        :value="model ?? '#808080'"
        :aria-label="label"
        @input="fromPicker"
      >
    </label>
    <md-outlined-text-field
      :data-testid="testId"
      class="min-w-0 flex-1"
      :label="label"
      :value="text"
      :placeholder="autoLabel"
      @input="fromText"
    />
    <md-text-button v-if="autoLabel && model" :data-testid="`${testId}-auto`" @click="model = null">
      {{ autoLabel }}
    </md-text-button>
  </div>
</template>
