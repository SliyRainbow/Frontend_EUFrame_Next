<script setup lang="ts">
/**
 * 表情选择器：笑脸按钮 + 弹出面板（分类 tab + 表情网格）。
 * 选中后 emit 短代码 [g=分类/文件]，由调用方插入自己的输入框模型；
 * 面板选择后保持打开（连续输入多个表情），点击外部 / Esc 关闭。
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { SMILEY_CATEGORIES, smileyCode, smileyUrl } from '../../utils/smilies'

const props = withDefaults(defineProps<{
  /** 面板相对按钮的弹出方向：评论区用 bottom，聊天底栏用 top */
  placement?: 'top' | 'bottom'
  /**
   * 面板与按钮的对齐边：按钮在工具条左端用 start（面板向右展开），
   * 在右端用 end（向左展开）。对错了面板会横着飘出编辑框、压住旁边的东西。
   */
  align?: 'start' | 'end'
  disabled?: boolean
}>(), {
  placement: 'bottom',
  align: 'start',
  disabled: false
})

const emit = defineEmits<{
  (e: 'select', code: string): void
}>()

const { t } = useI18n()
const SMILEY_CATEGORY_I18N_KEYS: Record<string, string> = {
  经典: 'common.smilies.categories.classic',
  小马: 'common.smilies.categories.pony'
}

function categoryDisplayLabel(name: string): string {
  const key = SMILEY_CATEGORY_I18N_KEYS[name]
  return key ? t(key) : name
}

const root = ref<HTMLElement | null>(null)
const open = ref(false)
const activeCategory = ref(SMILEY_CATEGORIES[0]?.name ?? '')
const currentCategory = computed(() =>
  SMILEY_CATEGORIES.find(category => category.name === activeCategory.value) ?? SMILEY_CATEGORIES[0])

function toggle() {
  if (props.disabled) return
  open.value = !open.value
}

function pick(file: string) {
  const category = currentCategory.value
  if (category) emit('select', smileyCode(category.name, file))
}

function onDocumentClick(event: MouseEvent) {
  if (root.value && !root.value.contains(event.target as Node)) open.value = false
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') open.value = false
}

watch(open, (value) => {
  if (typeof document === 'undefined') return
  if (value) {
    document.addEventListener('click', onDocumentClick, true)
    document.addEventListener('keydown', onKeydown)
  } else {
    document.removeEventListener('click', onDocumentClick, true)
    document.removeEventListener('keydown', onKeydown)
  }
})

onBeforeUnmount(() => {
  if (typeof document === 'undefined') return
  document.removeEventListener('click', onDocumentClick, true)
  document.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <div ref="root" class="relative" data-testid="smiley-picker">
    <button
      type="button"
      data-testid="smiley-picker-toggle"
      :disabled="disabled"
      :aria-label="t('common.smilies.picker')"
      :aria-expanded="open ? 'true' : 'false'"
      :class="[
        'grid size-9 place-items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        open
          ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-300'
          : 'text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-300'
      ]"
      @click="toggle"
    >
      <UIcon name="i-lucide-smile" class="size-5" />
    </button>

    <Transition name="ui-popover">
      <div
        v-if="open"
        data-testid="smiley-picker-panel"
        :data-origin="`${placement === 'top' ? 'bottom' : 'top'}-${align === 'end' ? 'end' : 'start'}`"
        :class="[
          // 宽度要给按钮的左侧缩进留出余量：面板从按钮左缘往右展开，
          // 手机上编辑框本身已经缩进（头像 + 内边距 + 楼中楼嵌套），
          // 固定 19.5rem 会把最后一列挤出屏幕。
          'absolute z-40 w-[min(19.5rem,calc(100vw-10rem))] rounded-xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900',
          placement === 'top' ? 'bottom-full mb-2' : 'top-full mt-2',
          align === 'end' ? 'right-0' : 'left-0'
        ]"
      >
        <div class="flex gap-1 border-b border-slate-100 px-2 pt-2 dark:border-slate-800">
          <button
            v-for="category in SMILEY_CATEGORIES"
            :key="category.name"
            type="button"
            :data-testid="`smiley-category-${category.name}`"
            :class="[
              '-mb-px rounded-t-lg border-b-2 px-3 py-1.5 text-xs transition-colors',
              activeCategory === category.name
                ? 'border-blue-600 font-semibold text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
            ]"
            @click="activeCategory = category.name"
          >
            {{ categoryDisplayLabel(category.name) }}
          </button>
        </div>
        <div class="grid max-h-56 grid-cols-6 gap-0.5 overflow-y-auto p-2 sm:grid-cols-8">
          <button
            v-for="file in currentCategory?.files ?? []"
            :key="file"
            type="button"
            class="grid aspect-square place-items-center rounded-lg p-1 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
            :title="file"
            @click="pick(file)"
          >
            <img
              :src="smileyUrl(currentCategory!.name, file)"
              :alt="file"
              class="max-h-full max-w-full select-none"
              loading="lazy"
              decoding="async"
            >
          </button>
        </div>
      </div>
    </Transition>
  </div>
</template>
