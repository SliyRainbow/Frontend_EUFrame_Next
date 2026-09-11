<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { Extension, type EditorOptions } from '@tiptap/core'
import Link from '@tiptap/extension-link'
import Underline from '@tiptap/extension-underline'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import StarterKit from '@tiptap/starter-kit'
import { EditorContent, useEditor } from '@tiptap/vue-3'
import { useI18n } from '#imports'
import MentionPicker from './MentionPicker.vue'
import { MentionNode } from '../../../features/content/editor/mention-node'

const props = withDefaults(defineProps<{
  modelValue: string
  maxLength?: number
  disabled?: boolean
  error?: boolean | string
  testId?: string
  /** 开启 @ 提及。默认关闭：只有后端白名单放行 span[data-mention] 的域（论坛）才该打开。 */
  mentions?: boolean
}>(), {
  maxLength: 500_000,
  disabled: false,
  error: false,
  testId: 'rich-text-editor',
  mentions: false
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const { t } = useI18n()
const limitExceeded = ref(false)
const linkPanelOpen = ref(false)
const linkUrl = ref('')
const linkInput = ref<HTMLInputElement>()
const toolbarVersion = ref(0)

function documentTextLength(document: { textBetween: (from: number, to: number, blockSeparator?: string, leafText?: string) => string; content: { size: number } }): number {
  return document.textBetween(0, document.content.size, '\n', '\n').length
}

function createMaxLengthExtension(maxLength: number, onExceeded: () => void) {
  return Extension.create<{ maxLength: number }>({
    name: 'contentMaxLength',
    addOptions() {
      return { maxLength }
    },
    addProseMirrorPlugins() {
      const options = this.options
      return [
        new Plugin({
          key: new PluginKey('contentMaxLength'),
          filterTransaction(transaction, state) {
            if (!transaction.docChanged) return true

            const currentLength = documentTextLength(state.doc)
            const nextLength = documentTextLength(transaction.doc)
            if (nextLength <= options.maxLength || nextLength < currentLength) return true

            onExceeded()
            return false
          }
        })
      ]
    }
  })
}

const maxLengthExtension = createMaxLengthExtension(props.maxLength, () => {
  limitExceeded.value = true
})

const editorOptions = {
  immediatelyRender: false,
  content: props.modelValue,
  editable: !props.disabled,
  extensions: [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      link: false,
      underline: false
    }),
    Link.configure({
      autolink: true,
      linkOnPaste: true,
      openOnClick: false
    }),
    Underline,
    maxLengthExtension,
    // 未开启提及时不注册节点：文章正文里出现 span[data-hide] 之类会被后端白名单丢掉
    ...(props.mentions ? [MentionNode] : [])
  ],
  editorProps: {
    attributes: {
      'aria-label': t('creator.editor.richText.editableLabel'),
      'aria-multiline': 'true',
      role: 'textbox'
    }
  },
  onUpdate: ({ editor: currentEditor }) => {
    limitExceeded.value = false
    emit('update:modelValue', currentEditor.isEmpty ? '' : currentEditor.getHTML())
  },
  onTransaction: () => {
    toolbarVersion.value += 1
  },
  onSelectionUpdate: () => {
    toolbarVersion.value += 1
  }
} as Partial<EditorOptions> & { immediatelyRender: false }

const editor = useEditor(editorOptions)
defineExpose({ editor })

watch(() => props.maxLength, (maxLength) => {
  maxLengthExtension.options.maxLength = maxLength
})

const characterCount = computed(() => {
  const version = toolbarVersion.value
  return (editor.value ? documentTextLength(editor.value.state.doc) : 0) + version * 0
})
const hasError = computed(() => Boolean(props.error) || limitExceeded.value)
const errorMessage = computed(() => {
  if (limitExceeded.value) return t('creator.editor.richText.limitReached', { max: props.maxLength.toLocaleString() })
  return typeof props.error === 'string' ? props.error : ''
})

watch(() => props.modelValue, (value) => {
  const currentEditor = editor.value
  if (!currentEditor) return
  const currentHtml = currentEditor.isEmpty ? '' : currentEditor.getHTML()
  if (value === currentHtml) return
  currentEditor.commands.setContent(value, { emitUpdate: false })
  limitExceeded.value = false
})

watch(() => props.disabled, (disabled) => {
  editor.value?.setEditable(!disabled, false)
})

function isActive(name: string, attributes?: Record<string, unknown>): boolean {
  const version = toolbarVersion.value
  return version >= 0 && (editor.value?.isActive(name, attributes) ?? false)
}

function buttonClass(active = false): string[] {
  return ['rich-text-editor__tool', active ? 'rich-text-editor__tool--active' : '']
}

function toggleLinkPanel() {
  if (!editor.value || props.disabled) return
  linkPanelOpen.value = !linkPanelOpen.value
  if (!linkPanelOpen.value) return
  linkUrl.value = String(editor.value.getAttributes('link').href ?? '')
  nextTick(() => linkInput.value?.focus())
}

function applyLink() {
  const currentEditor = editor.value
  const href = linkUrl.value.trim()
  if (!currentEditor || !href) return
  currentEditor.chain().focus().extendMarkRange('link').setLink({ href }).run()
  linkPanelOpen.value = false
}

function unsetLink() {
  const currentEditor = editor.value
  if (!currentEditor) return
  currentEditor.chain().focus().extendMarkRange('link').unsetLink().run()
  linkUrl.value = ''
  linkPanelOpen.value = false
}

// ---------- @ 提及 ----------

const mentionPanelOpen = ref(false)

function toggleMentionPanel() {
  if (!editor.value || props.disabled) return
  mentionPanelOpen.value = !mentionPanelOpen.value
}

/** 插入提及节点后补一个空格，避免光标黏在 atom 节点右侧继续打字时视觉粘连。 */
function insertMention(user: { id: string, label: string }) {
  const currentEditor = editor.value
  if (!currentEditor) return
  currentEditor.chain().focus()
    .insertContent([
      { type: MentionNode.name, attrs: { id: user.id, label: user.label } },
      { type: 'text', text: ' ' }
    ])
    .run()
  mentionPanelOpen.value = false
}
</script>

<template>
  <div
    :data-testid="`${testId}-field`"
    class="rich-text-editor"
    :class="{ 'rich-text-editor--error': hasError, 'rich-text-editor--disabled': disabled }"
  >
    <div
      class="rich-text-editor__toolbar"
      role="toolbar"
      :aria-label="t('creator.editor.richText.toolbar')"
      @mousedown.prevent
    >
      <button :data-testid="`${testId}-paragraph`" type="button" :class="buttonClass(isActive('paragraph'))" :disabled="disabled || !editor" :title="t('creator.editor.richText.paragraph')" :aria-label="t('creator.editor.richText.paragraph')" :aria-pressed="isActive('paragraph')" @click="editor?.chain().focus().setParagraph().run()">
        <UIcon name="i-lucide-pilcrow" class="size-5" />
      </button>
      <button v-for="level in ([1, 2, 3] as const)" :key="level" :data-testid="`${testId}-heading-${level}`" type="button" :class="buttonClass(isActive('heading', { level }))" :disabled="disabled || !editor" :title="t(`creator.editor.richText.heading${level}`)" :aria-label="t(`creator.editor.richText.heading${level}`)" :aria-pressed="isActive('heading', { level })" @click="editor?.chain().focus().toggleHeading({ level }).run()">
        <UIcon :name="`i-lucide-heading-${level}`" class="size-5" />
      </button>

      <span class="rich-text-editor__divider" aria-hidden="true" />

      <button :data-testid="`${testId}-bold`" type="button" :class="buttonClass(isActive('bold'))" :disabled="disabled || !editor" :title="t('creator.editor.richText.bold')" :aria-label="t('creator.editor.richText.bold')" :aria-pressed="isActive('bold')" @click="editor?.chain().focus().toggleBold().run()">
        <UIcon name="i-lucide-bold" class="size-5" />
      </button>
      <button :data-testid="`${testId}-italic`" type="button" :class="buttonClass(isActive('italic'))" :disabled="disabled || !editor" :title="t('creator.editor.richText.italic')" :aria-label="t('creator.editor.richText.italic')" :aria-pressed="isActive('italic')" @click="editor?.chain().focus().toggleItalic().run()">
        <UIcon name="i-lucide-italic" class="size-5" />
      </button>
      <button :data-testid="`${testId}-underline`" type="button" :class="buttonClass(isActive('underline'))" :disabled="disabled || !editor" :title="t('creator.editor.richText.underline')" :aria-label="t('creator.editor.richText.underline')" :aria-pressed="isActive('underline')" @click="editor?.chain().focus().toggleUnderline().run()">
        <UIcon name="i-lucide-underline" class="size-5" />
      </button>
      <button :data-testid="`${testId}-strike`" type="button" :class="buttonClass(isActive('strike'))" :disabled="disabled || !editor" :title="t('creator.editor.richText.strike')" :aria-label="t('creator.editor.richText.strike')" :aria-pressed="isActive('strike')" @click="editor?.chain().focus().toggleStrike().run()">
        <UIcon name="i-lucide-strikethrough" class="size-5" />
      </button>

      <span class="rich-text-editor__divider" aria-hidden="true" />

      <button :data-testid="`${testId}-bullet-list`" type="button" :class="buttonClass(isActive('bulletList'))" :disabled="disabled || !editor" :title="t('creator.editor.richText.bulletList')" :aria-label="t('creator.editor.richText.bulletList')" :aria-pressed="isActive('bulletList')" @click="editor?.chain().focus().toggleBulletList().run()">
        <UIcon name="i-lucide-list" class="size-5" />
      </button>
      <button :data-testid="`${testId}-ordered-list`" type="button" :class="buttonClass(isActive('orderedList'))" :disabled="disabled || !editor" :title="t('creator.editor.richText.orderedList')" :aria-label="t('creator.editor.richText.orderedList')" :aria-pressed="isActive('orderedList')" @click="editor?.chain().focus().toggleOrderedList().run()">
        <UIcon name="i-lucide-list-ordered" class="size-5" />
      </button>
      <button :data-testid="`${testId}-blockquote`" type="button" :class="buttonClass(isActive('blockquote'))" :disabled="disabled || !editor" :title="t('creator.editor.richText.blockquote')" :aria-label="t('creator.editor.richText.blockquote')" :aria-pressed="isActive('blockquote')" @click="editor?.chain().focus().toggleBlockquote().run()">
        <UIcon name="i-lucide-quote" class="size-5" />
      </button>
      <button :data-testid="`${testId}-code`" type="button" :class="buttonClass(isActive('code'))" :disabled="disabled || !editor" :title="t('creator.editor.richText.code')" :aria-label="t('creator.editor.richText.code')" :aria-pressed="isActive('code')" @click="editor?.chain().focus().toggleCode().run()">
        <UIcon name="i-lucide-code" class="size-5" />
      </button>
      <button :data-testid="`${testId}-link`" type="button" :class="buttonClass(isActive('link') || linkPanelOpen)" :disabled="disabled || !editor" :title="t('creator.editor.richText.link')" :aria-label="t('creator.editor.richText.link')" :aria-pressed="isActive('link')" :aria-expanded="linkPanelOpen" @click="toggleLinkPanel">
        <UIcon name="i-lucide-link" class="size-5" />
      </button>
      <div v-if="mentions" class="relative">
        <button :data-testid="`${testId}-mention`" type="button" :class="buttonClass(mentionPanelOpen)" :disabled="disabled || !editor" :title="t('creator.editor.richText.mention')" :aria-label="t('creator.editor.richText.mention')" :aria-expanded="mentionPanelOpen" @click="toggleMentionPanel">
          <UIcon name="i-lucide-at-sign" class="size-5" />
        </button>
        <MentionPicker :open="mentionPanelOpen" @select="insertMention" @close="mentionPanelOpen = false" />
      </div>

      <span class="rich-text-editor__divider" aria-hidden="true" />

      <button :data-testid="`${testId}-undo`" type="button" :class="buttonClass()" :disabled="disabled || !editor?.can().chain().focus().undo().run()" :title="t('creator.editor.richText.undo')" :aria-label="t('creator.editor.richText.undo')" @click="editor?.chain().focus().undo().run()">
        <UIcon name="i-lucide-undo" class="size-5" />
      </button>
      <button :data-testid="`${testId}-redo`" type="button" :class="buttonClass()" :disabled="disabled || !editor?.can().chain().focus().redo().run()" :title="t('creator.editor.richText.redo')" :aria-label="t('creator.editor.richText.redo')" @click="editor?.chain().focus().redo().run()">
        <UIcon name="i-lucide-redo" class="size-5" />
      </button>
    </div>

    <form v-if="linkPanelOpen" class="rich-text-editor__link-panel" :aria-label="t('creator.editor.richText.linkPanel')" @submit.prevent="applyLink" @mousedown.stop>
      <input ref="linkInput" v-model="linkUrl" :data-testid="`${testId}-link-url`" type="url" inputmode="url" autocomplete="url" class="rich-text-editor__link-input" :placeholder="t('creator.editor.richText.linkPlaceholder')" :aria-label="t('creator.editor.richText.linkUrl')">
      <button :data-testid="`${testId}-link-apply`" type="submit" class="rich-text-editor__link-action" :disabled="!linkUrl.trim()" :title="t('creator.editor.richText.applyLink')" :aria-label="t('creator.editor.richText.applyLink')">
        <UIcon name="i-lucide-check" class="size-5" />
      </button>
      <button :data-testid="`${testId}-link-unset`" type="button" class="rich-text-editor__link-action" :disabled="!isActive('link')" :title="t('creator.editor.richText.removeLink')" :aria-label="t('creator.editor.richText.removeLink')" @click="unsetLink">
        <UIcon name="i-lucide-link-2-off" class="size-5" />
      </button>
      <button type="button" class="rich-text-editor__link-action" :title="t('creator.editor.richText.closeLink')" :aria-label="t('creator.editor.richText.closeLink')" @click="linkPanelOpen = false">
        <UIcon name="i-lucide-x" class="size-5" />
      </button>
    </form>

    <EditorContent
      v-if="editor"
      :editor="editor"
      :data-testid="testId"
      class="rich-text-editor__content"
      :data-placeholder="t('creator.editor.bodyPlaceholder')"
    />
    <div v-else :data-testid="`${testId}-loading`" class="rich-text-editor__loading" aria-busy="true">
      {{ t('creator.editor.richText.loading') }}
    </div>

    <div class="rich-text-editor__footer">
      <p v-if="errorMessage" :id="`${testId}-error`" class="rich-text-editor__error" role="alert">{{ errorMessage }}</p>
      <span v-else />
      <span :data-testid="`${testId}-count`" class="rich-text-editor__count" :class="{ 'rich-text-editor__count--error': limitExceeded }">
        {{ t('creator.editor.richText.characterCount', { count: characterCount.toLocaleString(), max: maxLength.toLocaleString() }) }}
      </span>
    </div>
  </div>
</template>

<style scoped>
.rich-text-editor {
  overflow: hidden;
  border: 1px solid var(--md-sys-color-outline-variant);
  border-radius: 8px;
  background: var(--md-sys-color-surface-container-lowest);
  transition: border-color 150ms ease, box-shadow 150ms ease;
}

.rich-text-editor:focus-within {
  border-color: var(--md-sys-color-primary);
  box-shadow: 0 0 0 1px var(--md-sys-color-primary);
}

.rich-text-editor--error {
  border-color: var(--md-sys-color-error);
}

.rich-text-editor--error:focus-within {
  box-shadow: 0 0 0 1px var(--md-sys-color-error);
}

.rich-text-editor--disabled {
  opacity: 0.62;
}

.rich-text-editor__toolbar {
  display: flex;
  min-height: 48px;
  align-items: center;
  gap: 2px;
  overflow-x: auto;
  padding: 4px 8px;
  border-bottom: 1px solid var(--md-sys-color-outline-variant);
  background: var(--md-sys-color-surface-container);
  scrollbar-width: thin;
}

.rich-text-editor__tool,
.rich-text-editor__link-action {
  display: grid;
  width: 40px;
  height: 40px;
  flex: 0 0 40px;
  place-items: center;
  border: 0;
  border-radius: 50%;
  color: var(--md-sys-color-on-surface-variant);
  background: transparent;
  transition: background-color 150ms ease, color 150ms ease;
}

.rich-text-editor__tool:hover:not(:disabled),
.rich-text-editor__link-action:hover:not(:disabled) {
  background: var(--md-sys-color-surface-container-highest);
}

.rich-text-editor__tool--active {
  color: var(--md-sys-color-on-secondary-container);
  background: var(--md-sys-color-secondary-container);
}

.rich-text-editor__tool:disabled,
.rich-text-editor__link-action:disabled {
  cursor: default;
  opacity: 0.38;
}

.rich-text-editor__divider {
  width: 1px;
  height: 24px;
  flex: 0 0 1px;
  margin: 0 4px;
  background: var(--md-sys-color-outline-variant);
}

.rich-text-editor__link-panel {
  display: flex;
  min-height: 48px;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  border-bottom: 1px solid var(--md-sys-color-outline-variant);
  background: var(--md-sys-color-surface-container-low);
}

.rich-text-editor__link-input {
  min-width: 0;
  height: 40px;
  flex: 1;
  border: 0;
  border-radius: 4px;
  padding: 0 12px;
  color: var(--md-sys-color-on-surface);
  background: var(--md-sys-color-surface-container-highest);
  outline: none;
}

.rich-text-editor__content :deep(.tiptap) {
  min-height: 240px;
  padding: 16px;
  color: var(--md-sys-color-on-surface);
  font-size: 0.9375rem;
  line-height: 1.75;
  outline: none;
  overflow-wrap: anywhere;
}

.rich-text-editor__content :deep(.tiptap > * + *) {
  margin-top: 0.75em;
}

.rich-text-editor__content :deep(.tiptap h1) {
  font-size: 1.75rem;
  font-weight: 700;
  line-height: 1.3;
}

.rich-text-editor__content :deep(.tiptap h2) {
  font-size: 1.375rem;
  font-weight: 700;
  line-height: 1.35;
}

.rich-text-editor__content :deep(.tiptap h3) {
  font-size: 1.125rem;
  font-weight: 650;
  line-height: 1.4;
}

.rich-text-editor__content :deep(.tiptap ul),
.rich-text-editor__content :deep(.tiptap ol) {
  padding-left: 1.5rem;
}

.rich-text-editor__content :deep(.tiptap ul) {
  list-style: disc;
}

.rich-text-editor__content :deep(.tiptap ol) {
  list-style: decimal;
}

.rich-text-editor__content :deep(.tiptap blockquote) {
  border-left: 3px solid var(--md-sys-color-primary);
  padding-left: 1rem;
  color: var(--md-sys-color-on-surface-variant);
}

.rich-text-editor__content :deep(.tiptap code) {
  border-radius: 4px;
  padding: 0.1em 0.35em;
  background: var(--md-sys-color-surface-container-highest);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

.rich-text-editor__content :deep(.tiptap a) {
  color: var(--md-sys-color-primary);
  text-decoration: underline;
  text-underline-offset: 2px;
}

/* 编辑器内的 @ 提及胶囊，与正文渲染 (.rich-text-mention) 保持一致的观感 */
.rich-text-editor__content :deep(.tiptap span[data-mention]) {
  padding: 0.05em 0.4em;
  border-radius: 9999px;
  background: var(--md-sys-color-primary-container);
  color: var(--md-sys-color-on-primary-container);
  font-weight: 500;
  white-space: nowrap;
}
.rich-text-editor__content :deep(.tiptap span[data-mention].ProseMirror-selectednode) {
  outline: 2px solid var(--md-sys-color-primary);
}

.rich-text-editor__content[data-placeholder] :deep(.tiptap p:first-child:last-child:empty::before),
.rich-text-editor__content[data-placeholder] :deep(.tiptap p:first-child:last-child:has(> br.ProseMirror-trailingBreak):not(:has(> :not(br)))::before) {
  float: left;
  height: 0;
  color: var(--md-sys-color-on-surface-variant);
  content: attr(data-placeholder);
  pointer-events: none;
}

.rich-text-editor__loading {
  min-height: 240px;
  padding: 16px;
  color: var(--md-sys-color-on-surface-variant);
}

.rich-text-editor__footer {
  display: flex;
  min-height: 40px;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 6px 12px;
  border-top: 1px solid var(--md-sys-color-outline-variant);
  color: var(--md-sys-color-on-surface-variant);
  font-size: 0.75rem;
}

.rich-text-editor__error,
.rich-text-editor__count--error {
  color: var(--md-sys-color-error);
}

.rich-text-editor__count {
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}

@media (max-width: 639px) {
  .rich-text-editor__toolbar {
    position: sticky;
    top: 0;
    z-index: 2;
    display: grid;
    grid-template-columns: repeat(7, minmax(40px, 1fr));
    overflow: visible;
    padding: 4px;
  }

  .rich-text-editor__tool,
  .rich-text-editor__link-action {
    width: 100%;
    min-width: 40px;
  }

  .rich-text-editor__divider {
    display: none;
  }

  .rich-text-editor__content :deep(.tiptap),
  .rich-text-editor__loading {
    min-height: 180px;
  }
}

@media (max-width: 359px) {
  .rich-text-editor__toolbar {
    grid-template-columns: repeat(6, minmax(40px, 1fr));
  }
}

@media (prefers-reduced-motion: reduce) {
  .rich-text-editor,
  .rich-text-editor__tool,
  .rich-text-editor__link-action {
    transition: none;
  }
}
</style>
