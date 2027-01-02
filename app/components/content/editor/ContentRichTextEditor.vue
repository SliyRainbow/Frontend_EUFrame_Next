<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { Extension, type EditorOptions } from '@tiptap/core'
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state'
import StarterKit from '@tiptap/starter-kit'
import { EditorContent, useEditor } from '@tiptap/vue-3'
import { useI18n } from '#imports'
import UMdMenu, { type UMdMenuItem } from '../../ui/UMdMenu.vue'
import { MentionNode } from '../../../features/content/editor/mentionNode'
import { CollapsibleContent, HiddenContent, QuoteTone, ScriptMarks, Spoiler } from '../../../features/content/editor/richTextBlocks'
import { HIDDEN_CONTENT_RULES, QUOTE_TONES, isHiddenContentRule, isQuoteTone } from '../../../features/content/model/richTextBlocks'
import type { MediaAssetSummary } from '../../../features/media/model/asset'
import { useUploadPolicy } from '../../../composables/system/useUploadPolicy'
import {
  RichTextImage,
  siteImageContent,
  stripImagesFromHtml,
  transferFiles,
  type RichTextImageMode
} from '../../../features/content/editor/richTextImage'
import { useRichTextImageUpload } from '../../../composables/content/useRichTextImageUpload'
import { useScrollPaddingOffset } from '../../../composables/ui/useScrollPadding'

const MediaAssetLibraryDialog = defineAsyncComponent(() => import('./MediaAssetLibraryDialog.vue'))
const MentionPicker = defineAsyncComponent(() => import('./MentionPicker.vue'))

const props = withDefaults(defineProps<{
  modelValue: string
  maxLength?: number
  disabled?: boolean
  error?: boolean | string
  testId?: string
  /** 开启 @ 提及。默认关闭：只有后端白名单放行 span[data-mention] 的域（论坛）才该打开。 */
  mentions?: boolean
  /** Article bodies and literature chapters support server-enforced hidden blocks. */
  hiddenContent?: boolean
  /** 编辑已有正文时需要保留的隐藏块规则及其本地化标签键。 */
  preservedHiddenRules?: Readonly<Record<string, string>>
  /** 图片能力，见 RichTextImageMode。创建后不随 props 变化（上传能力在 setup 时决定）。 */
  images?: RichTextImageMode
  /** 由宿主提供受限的图片选择器，确认时按选择顺序插入，取消时恢复焦点。 */
  pickImages?: (insert: (assets: MediaAssetSummary[]) => void) => void
  /** 空编辑区里的提示文字，留空时用通用的正文提示 */
  placeholder?: string
}>(), {
  maxLength: 500_000,
  disabled: false,
  error: false,
  testId: 'rich-text-editor',
  mentions: false,
  hiddenContent: false,
  preservedHiddenRules: undefined,
  images: 'preserve',
  pickImages: undefined,
  placeholder: ''
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
  /** forbid 模式下用户拖入或粘贴的图片文件，由外层决定去处（图集把它们加进图集区） */
  'image-files': [files: File[]]
  /** 仍有上传任务或待处理的失败项时，调用方可阻止提前提交正文。 */
  'images-pending': [pending: boolean]
}>()

const { t, locale } = useI18n()
const limitExceeded = ref(false)
const linkPanelOpen = ref(false)
const linkUrl = ref('')
const linkInput = ref<HTMLInputElement>()
const toolbarRef = ref<HTMLElement | null>(null)
useScrollPaddingOffset(toolbarRef, { mediaQuery: '(max-width: 639px)' })
const toolbarVersion = ref(0)
const characterCount = ref(0)
let characterCountFrame: number | null = null
let lastEmittedHtml: string | null = null

function documentTextLength(document: { textBetween: (from: number, to: number, blockSeparator?: string, leafText?: string) => string, content: { size: number } }): number {
  return document.textBetween(0, document.content.size, '\n', '\n').length
}

function cancelCharacterCountFrame() {
  if (characterCountFrame !== null && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(characterCountFrame)
  }
  characterCountFrame = null
}

function syncCharacterCount(currentEditor?: { state: { doc: Parameters<typeof documentTextLength>[0] } } | null) {
  cancelCharacterCountFrame()
  characterCount.value = currentEditor ? documentTextLength(currentEditor.state.doc) : 0
}

function scheduleCharacterCount(currentEditor?: { state: { doc: Parameters<typeof documentTextLength>[0] }, isDestroyed?: boolean } | null) {
  if (!currentEditor) {
    syncCharacterCount(null)
    return
  }
  if (typeof requestAnimationFrame !== 'function') {
    syncCharacterCount(currentEditor)
    return
  }
  if (characterCountFrame !== null) return
  characterCountFrame = requestAnimationFrame(() => {
    characterCountFrame = null
    const activeEditor = editor.value
    if (!activeEditor || activeEditor.isDestroyed) return
    characterCount.value = documentTextLength(activeEditor.state.doc)
  })
}

function createMaxLengthExtension(maxLength: number, onExceeded: () => void) {
  return Extension.create<{ maxLength: number }>({
    name: 'contentMaxLength',
    addOptions() {
      return { maxLength }
    },
    addProseMirrorPlugins() {
      const options = this.options
      const pluginKey = new PluginKey<number | null>('contentMaxLength')
      let lastComputed: { doc: unknown, length: number } | null = null
      return [
        new Plugin<number | null>({
          key: pluginKey,
          state: {
            init(_config, instance) {
              if (instance.doc.content.size <= options.maxLength) return null
              return documentTextLength(instance.doc)
            },
            apply(tr, value) {
              if (!tr.docChanged) return value
              if (tr.doc.content.size <= options.maxLength) return null
              if (lastComputed && lastComputed.doc === tr.doc) return lastComputed.length
              return documentTextLength(tr.doc)
            }
          },
          filterTransaction(transaction, state) {
            if (!transaction.docChanged) return true
            if (transaction.doc.content.size <= options.maxLength) return true

            const nextLength = documentTextLength(transaction.doc)
            lastComputed = { doc: transaction.doc, length: nextLength }
            if (nextLength <= options.maxLength) return true

            const cachedCurrent = pluginKey.getState(state)
            const currentLength = cachedCurrent ?? (state.doc.content.size <= options.maxLength ? options.maxLength : documentTextLength(state.doc))
            if (nextLength < currentLength) return true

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

const hiddenBlockLabels: Readonly<Record<string, string>> = props.preservedHiddenRules
  ?? Object.fromEntries((props.hiddenContent ? HIDDEN_CONTENT_RULES : []).map(rule => [rule, `creator.editor.richText.hiddenRules.${rule}`]))
const acceptedRules = Object.keys(hiddenBlockLabels)
const editorOptions = {
  immediatelyRender: false,
  content: props.modelValue,
  editable: !props.disabled,
  extensions: [
    StarterKit.configure({
      heading: { levels: [1, 2, 3, 4, 5, 6] },
      link: {
        autolink: true,
        linkOnPaste: true,
        openOnClick: false
      }
    }),
    QuoteTone,
    CollapsibleContent.configure({
      defaultTitle: t('creator.editor.richText.collapseDefault'),
      titleLabel: t('creator.editor.richText.collapseTitle'),
      titleTestId: `${props.testId}-collapse-title`
    }),
    Spoiler,
    ...ScriptMarks,
    ...(acceptedRules.length ? [HiddenContent.configure({ rules: acceptedRules })] : []),
    // 图片节点始终注册：没有它，原有正文里的图片在解析时就被丢掉，保存即写回
    RichTextImage,
    maxLengthExtension,
    // Mentions are a separate forum capability.
    ...(props.mentions ? [MentionNode] : [])
  ],
  editorProps: {
    attributes: {
      'aria-label': t('creator.editor.richText.editableLabel'),
      'aria-multiline': 'true',
      'role': 'textbox'
    },
    handlePaste: (view, event) => handleImageFiles(transferFiles(event.clipboardData), view.state.selection.from),
    handleDrop: (view, event, _slice, moved) => {
      if (moved) return false
      const position = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos ?? view.state.selection.from
      return handleImageFiles(transferFiles(event.dataTransfer), position)
    },
    transformPastedHTML: html => props.images === 'forbid' ? stripImagesFromHtml(html) : html
  },
  onUpdate: ({ editor: currentEditor }) => {
    limitExceeded.value = false
    const nextHtml = currentEditor.isEmpty ? '' : currentEditor.getHTML()
    lastEmittedHtml = nextHtml
    emit('update:modelValue', nextHtml)
  },
  onTransaction: ({ editor: currentEditor, transaction }) => {
    toolbarVersion.value += 1
    if (transaction.docChanged) scheduleCharacterCount(currentEditor)
  },
  onSelectionUpdate: () => {
    toolbarVersion.value += 1
  }
} as Partial<EditorOptions> & { immediatelyRender: false }

const editor = useEditor(editorOptions)
watch(editor, (currentEditor) => {
  syncCharacterCount(currentEditor)
}, { immediate: true, flush: 'sync' })
defineExpose({ editor })

const imageUpload = props.images === 'upload' ? useRichTextImageUpload(editor) : null
watch(() => Boolean(imageUpload?.pending.value.length), pending => emit('images-pending', pending), { immediate: true })
const imageInput = ref<HTMLInputElement>()
const imageLibraryButton = ref<HTMLButtonElement>()
const imagePickerPosition = ref(0)
const imageLibraryOpen = ref(false)
const uploadPolicy = useUploadPolicy()
const imageAccept = computed(() => uploadPolicy.accept('image'))
const imageSources = computed<UMdMenuItem[]>(() => [
  { key: 'upload', label: t('creator.editor.richText.imageUpload'), icon: 'i-lucide-upload' },
  { key: 'library', label: t('creator.editor.richText.imageLibrary'), icon: 'i-lucide-images' }
])
const quoteColors = computed<UMdMenuItem[]>(() => {
  const version = toolbarVersion.value
  const activeTone = version >= 0 && editor.value?.isActive('blockquote')
    ? String(editor.value.getAttributes('blockquote').tone ?? 'default')
    : ''
  return QUOTE_TONES.map(key => ({
    key,
    label: t(`creator.editor.richText.quoteTones.${key}`),
    icon: activeTone === key ? 'i-lucide-check' : undefined
  }))
})
const hiddenRules = computed<UMdMenuItem[]>(() => {
  const version = toolbarVersion.value
  const activeRule = version >= 0 && editor.value?.isActive('hiddenContent')
    ? String(editor.value.getAttributes('hiddenContent').rule ?? '')
    : ''
  return [
    ...HIDDEN_CONTENT_RULES.map(key => ({
      key,
      label: t(`creator.editor.richText.hiddenRules.${key}`),
      icon: activeRule === key ? 'i-lucide-check' : 'i-lucide-lock'
    })),
    {
      key: 'remove',
      label: t('creator.editor.richText.removeHidden'),
      icon: 'i-lucide-lock-open',
      disabled: !activeRule
    }
  ]
})
const hiddenLabels = computed(() => Object.fromEntries(Object.entries(hiddenBlockLabels)
  .map(([rule, label]) => [`--hidden-${rule}-label`, JSON.stringify(t(label))])))

function chooseQuoteColor(item: UMdMenuItem) {
  if (!editor.value || !isQuoteTone(item.key)) return
  const chain = editor.value.chain().focus()
  if (!editor.value.isActive('blockquote')) chain.setBlockquote()
  chain.updateAttributes('blockquote', { tone: item.key }).run()
}

function chooseHiddenRule(item: UMdMenuItem) {
  if (!editor.value) return
  const chain = editor.value.chain().focus()
  if (item.key === 'remove') chain.lift('hiddenContent').run()
  else if (isHiddenContentRule(item.key)) {
    if (editor.value.isActive('hiddenContent')) chain.updateAttributes('hiddenContent', { rule: item.key }).run()
    else chain.wrapIn('hiddenContent', { rule: item.key }).run()
  }
}
function toggleCollapse() {
  const currentEditor = editor.value
  if (!currentEditor) return
  if (currentEditor.isActive('collapsibleContent')) {
    currentEditor.chain().focus().lift('collapsibleContent').run()
    return
  }
  let collapsePos: number | undefined
  currentEditor.chain().focus()
    .wrapIn('collapsibleContent', { title: t('creator.editor.richText.collapseDefault') })
    .command(({ tr }) => {
      tr.doc.nodesBetween(tr.selection.from, tr.selection.to, (node, pos) => {
        if (collapsePos === undefined && node.type.name === 'collapsibleContent') collapsePos = pos
        return collapsePos === undefined
      })
      if (collapsePos !== undefined) {
        tr.setSelection(TextSelection.near(tr.doc.resolve(collapsePos + 1)))
      }
      return true
    })
    .run()

  if (collapsePos !== undefined) {
    const targetPos = collapsePos
    nextTick(() => {
      const nodeDom = currentEditor.view.nodeDOM(targetPos)
      const input = nodeDom instanceof HTMLElement
        ? nodeDom.querySelector<HTMLInputElement>('.rich-text-details-title')
        : null
      input?.focus()
      input?.select()
    })
  }
}

const unsupportedImageNames = computed(() => new Intl.ListFormat(locale.value, { type: 'conjunction' })
  .format(imageUpload?.unsupported.value ?? []))

/** 粘贴/拖入的文件：upload 模式就地上传，forbid 模式交给外层，preserve 模式走编辑器默认处理。 */
function handleImageFiles(files: File[], position: number): boolean {
  if (!files.length || props.images === 'preserve') return false
  if (props.images === 'forbid') emit('image-files', files)
  else imageUpload?.add(files, position)
  return true
}

/** 插图的两个来源：本地上传在后台进行、传完落到选择时的光标处；资源库里的图已就绪，选好直接插到光标处。 */
function chooseImageSource(source: UMdMenuItem) {
  if (!editor.value || props.disabled) return
  if (source.key === 'library') {
    imageLibraryOpen.value = true
    return
  }
  imagePickerPosition.value = editor.value.state.selection.from
  imageInput.value?.click()
}

/** 弹窗开着时后台上传可能先插了图，编辑器的选区随事务映射过，此刻的光标就是正确位置。 */
function insertLibraryImages(assets: MediaAssetSummary[]) {
  const current = editor.value
  if (!current || current.isDestroyed || props.disabled) return
  if (!assets.length) {
    imageLibraryButton.value?.focus({ preventScroll: true })
    return
  }
  // 移动端聚焦可能同步补全末尾段落，插图与恢复焦点需使用各自的编辑器状态。
  current.commands.insertContent(assets.map(asset => siteImageContent(asset.id)))
  current.view.focus()
  current.commands.scrollIntoView()
}

function imagesPicked(event: Event) {
  const input = event.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  if (files.length) imageUpload?.add(files, imagePickerPosition.value)
}

watch(() => props.maxLength, (maxLength) => {
  maxLengthExtension.options.maxLength = maxLength
})

const hasError = computed(() => Boolean(props.error) || limitExceeded.value)
const errorMessage = computed(() => {
  if (limitExceeded.value) return t('creator.editor.richText.limitReached', { max: props.maxLength.toLocaleString() })
  return typeof props.error === 'string' ? props.error : ''
})

watch(() => props.modelValue, (value) => {
  const currentEditor = editor.value
  if (!currentEditor) return
  if (lastEmittedHtml !== null && value === lastEmittedHtml) return
  lastEmittedHtml = null
  const currentHtml = currentEditor.isEmpty ? '' : currentEditor.getHTML()
  if (value === currentHtml) return
  currentEditor.commands.setContent(value, { emitUpdate: false })
  limitExceeded.value = false
  syncCharacterCount(currentEditor)
})

onBeforeUnmount(() => {
  cancelCharacterCountFrame()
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
const mentionPickerMounted = ref(false)
const mentionButton = ref<HTMLButtonElement | null>(null)

watch(mentionPanelOpen, (open) => {
  if (open) mentionPickerMounted.value = true
}, { flush: 'sync' })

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
    :style="hiddenLabels"
    :class="{ 'rich-text-editor--error': hasError, 'rich-text-editor--disabled': disabled }"
  >
    <div
      ref="toolbarRef"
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
      <UMdMenu :items="quoteColors" :disabled="disabled || !editor" :aria-label="t('creator.editor.richText.quoteColor')" :title="t('creator.editor.richText.quoteColor')" :test-id="`${testId}-quote-color`" trigger-class="rich-text-editor__tool rich-text-editor__tool--menu" @select="chooseQuoteColor">
        <template #trigger>
          <UIcon name="i-lucide-palette" class="size-5" /><UIcon name="i-lucide-chevron-down" class="rich-text-editor__tool-caret" />
        </template>
      </UMdMenu>
      <UMdMenu v-if="hiddenContent" :items="hiddenRules" :disabled="disabled || !editor" :aria-label="t('creator.editor.richText.hiddenContent')" :title="t('creator.editor.richText.hiddenContent')" :test-id="`${testId}-hidden`" trigger-class="rich-text-editor__tool rich-text-editor__tool--menu" @select="chooseHiddenRule">
        <template #trigger>
          <UIcon name="i-lucide-lock-keyhole" class="size-5" /><UIcon name="i-lucide-chevron-down" class="rich-text-editor__tool-caret" />
        </template>
      </UMdMenu>
      <button :data-testid="`${testId}-collapse`" type="button" :class="buttonClass(isActive('collapsibleContent'))" :disabled="disabled || !editor" :title="t('creator.editor.richText.collapse')" :aria-label="t('creator.editor.richText.collapse')" :aria-pressed="isActive('collapsibleContent')" @click="toggleCollapse">
        <UIcon name="i-lucide-panel-top-close" class="size-5" />
      </button>
      <button :data-testid="`${testId}-spoiler`" type="button" :class="buttonClass(isActive('spoiler'))" :disabled="disabled || !editor" :title="t('creator.editor.richText.spoiler')" :aria-label="t('creator.editor.richText.spoiler')" :aria-pressed="isActive('spoiler')" @click="editor?.chain().focus().toggleMark('spoiler').run()">
        <UIcon name="i-lucide-eye-off" class="size-5" />
      </button>
      <button :data-testid="`${testId}-code`" type="button" :class="buttonClass(isActive('code'))" :disabled="disabled || !editor" :title="t('creator.editor.richText.code')" :aria-label="t('creator.editor.richText.code')" :aria-pressed="isActive('code')" @click="editor?.chain().focus().toggleCode().run()">
        <UIcon name="i-lucide-code" class="size-5" />
      </button>
      <button :data-testid="`${testId}-link`" type="button" :class="buttonClass(isActive('link') || linkPanelOpen)" :disabled="disabled || !editor" :title="t('creator.editor.richText.link')" :aria-label="t('creator.editor.richText.link')" :aria-pressed="isActive('link')" :aria-expanded="linkPanelOpen" @click="toggleLinkPanel">
        <UIcon name="i-lucide-link" class="size-5" />
      </button>
      <template v-if="mentions">
        <button ref="mentionButton" :data-testid="`${testId}-mention`" type="button" :class="buttonClass(mentionPanelOpen)" :disabled="disabled || !editor" :title="t('creator.editor.richText.mention')" :aria-label="t('creator.editor.richText.mention')" :aria-expanded="mentionPanelOpen" @click="toggleMentionPanel">
          <UIcon name="i-lucide-at-sign" class="size-5" />
        </button>
        <MentionPicker v-if="mentionPickerMounted || mentionPanelOpen" :open="mentionPanelOpen" :anchor="mentionButton" @select="insertMention" @close="mentionPanelOpen = false" />
      </template>
      <template v-if="imageUpload">
        <UMdMenu
          :items="imageSources"
          :disabled="disabled || !editor"
          :aria-label="t('creator.editor.richText.image')"
          :title="t('creator.editor.richText.image')"
          :test-id="`${testId}-image`"
          trigger-class="rich-text-editor__tool rich-text-editor__tool--menu"
          @select="chooseImageSource"
        >
          <template #trigger>
            <UIcon name="i-lucide-image-plus" class="size-5" />
            <UIcon name="i-lucide-chevron-down" class="rich-text-editor__tool-caret" />
          </template>
        </UMdMenu>
        <input ref="imageInput" :data-testid="`${testId}-image-input`" type="file" multiple :accept="imageAccept" class="sr-only" tabindex="-1" aria-hidden="true" @change="imagesPicked">
      </template>
      <button
        v-else-if="images === 'preserve' && pickImages"
        ref="imageLibraryButton"
        :data-testid="`${testId}-image`"
        type="button"
        :class="buttonClass(false)"
        :disabled="disabled || !editor"
        :title="t('creator.editor.richText.imageLibrary')"
        :aria-label="t('creator.editor.richText.imageLibrary')"
        aria-haspopup="dialog"
        @click="pickImages(insertLibraryImages)"
      >
        <UIcon name="i-lucide-image-plus" class="size-5" />
      </button>

      <span class="rich-text-editor__divider" aria-hidden="true" />

      <button :data-testid="`${testId}-undo`" type="button" :class="buttonClass()" :disabled="disabled || !editor?.can().chain().focus().undo().run()" :title="t('creator.editor.richText.undo')" :aria-label="t('creator.editor.richText.undo')" @click="editor?.chain().focus().undo().run()">
        <UIcon name="i-lucide-undo" class="size-5" />
      </button>
      <button :data-testid="`${testId}-redo`" type="button" :class="buttonClass()" :disabled="disabled || !editor?.can().chain().focus().redo().run()" :title="t('creator.editor.richText.redo')" :aria-label="t('creator.editor.richText.redo')" @click="editor?.chain().focus().redo().run()">
        <UIcon name="i-lucide-redo" class="size-5" />
      </button>
    </div>

    <Transition name="ui-expand">
      <form v-if="linkPanelOpen" class="rich-text-editor__subbar" :aria-label="t('creator.editor.richText.linkPanel')" @submit.prevent="applyLink" @mousedown.stop>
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
    </Transition>

    <EditorContent
      v-if="editor"
      :editor="editor"
      :data-testid="testId"
      class="rich-text-editor__content"
      :data-placeholder="placeholder || t('creator.editor.bodyPlaceholder')"
    />
    <div v-else :data-testid="`${testId}-loading`" class="rich-text-editor__loading" role="status" :aria-label="t('creator.editor.richText.loading')" aria-busy="true">
      <div class="space-y-4" aria-hidden="true">
        <div v-for="line in 5" :key="line" class="ef-shimmer h-4 rounded-full" :class="line === 5 ? 'w-3/5' : 'w-full'" />
      </div>
    </div>

    <div v-if="imageUpload && (imageUpload.pending.value.length || imageUpload.unsupported.value.length)" :data-testid="`${testId}-image-uploads`" class="rich-text-editor__uploads" aria-live="polite">
      <p v-if="imageUpload.unsupported.value.length" class="rich-text-editor__upload rich-text-editor__upload--failed">
        <UIcon name="i-lucide-circle-alert" class="size-4 shrink-0" />
        <span class="min-w-0 flex-1 truncate">{{ t('creator.editor.richText.imageUnsupported', { names: unsupportedImageNames, rules: uploadPolicy.hint('image') }) }}</span>
        <button type="button" class="rich-text-editor__upload-action" :title="t('creator.editor.richText.imageDismiss')" :aria-label="t('creator.editor.richText.imageDismiss')" @click="imageUpload.clearUnsupported()">
          <UIcon name="i-lucide-x" class="size-4" />
        </button>
      </p>
      <p v-for="item in imageUpload.pending.value" :key="item.id" class="rich-text-editor__upload" :class="{ 'rich-text-editor__upload--failed': item.failed }">
        <UIcon :name="item.failed ? 'i-lucide-circle-alert' : 'i-lucide-image-up'" class="size-4 shrink-0" />
        <span class="min-w-0 flex-1 truncate">{{ item.failed ? t('creator.editor.richText.imageFailed', { name: item.fileName }) : t('creator.editor.richText.imageUploading', { name: item.fileName, percent: Math.round(item.progress * 100) }) }}</span>
        <button v-if="item.failed" type="button" class="rich-text-editor__upload-action" :title="t('creator.editor.richText.imageRetry')" :aria-label="t('creator.editor.richText.imageRetry')" @click="imageUpload.retry(item.id)">
          <UIcon name="i-lucide-refresh-cw" class="size-4" />
        </button>
        <button type="button" class="rich-text-editor__upload-action" :title="t('creator.editor.richText.imageDismiss')" :aria-label="t('creator.editor.richText.imageDismiss')" @click="imageUpload.dismiss(item.id)">
          <UIcon name="i-lucide-x" class="size-4" />
        </button>
      </p>
    </div>

    <div class="rich-text-editor__footer">
      <p v-if="errorMessage" :id="`${testId}-error`" class="rich-text-editor__error" role="alert">
        {{ errorMessage }}
      </p>
      <span v-else />
      <span :data-testid="`${testId}-count`" class="rich-text-editor__count" :class="{ 'rich-text-editor__count--error': limitExceeded }">
        {{ t('creator.editor.richText.characterCount', { count: characterCount.toLocaleString(), max: maxLength.toLocaleString() }) }}
      </span>
    </div>

    <MediaAssetLibraryDialog
      v-if="imageUpload && imageLibraryOpen"
      v-model:open="imageLibraryOpen"
      kind="IMAGE"
      multiple
      purpose="insert"
      @select-many="insertLibraryImages"
      @cancel="editor?.view.focus()"
    />
  </div>
</template>

<style scoped>
.rich-text-editor {
  overflow: hidden;
  border: 0;
  border-radius: var(--md-sys-shape-large);
  background: var(--md-sys-color-surface-container-low);
  outline: 2px solid transparent;
  outline-offset: -2px;
  transition: outline-color var(--ui-duration-fast, 160ms) var(--md-motion-emphasized), background-color var(--ui-duration-fast, 160ms) var(--md-motion-emphasized);
}

.rich-text-editor:has(.rich-text-editor__content:focus-within) {
  outline-color: var(--md-sys-color-primary);
}

.rich-text-editor--error {
  outline-color: var(--md-sys-color-error);
}

.rich-text-editor--error:focus-within {
  outline-color: var(--md-sys-color-error);
}

.rich-text-editor--disabled {
  opacity: 0.62;
}

/* 放不下就折到第二行：所有工具始终看得见（横向滚动会把 @、插图等靠后的按钮藏到视野外），
   也不会用按钮总宽去撑宽外层布局 */
.rich-text-editor__toolbar {
  display: flex;
  min-height: 50px;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px;
  padding: 5px 10px;
  border-bottom: 0;
  background: var(--md-sys-color-surface-container);
}

/* 图片菜单的触发按钮由 UMdMenu 渲染、带不上本组件的 scoped 标记，工具按钮的规则统一用 :deep 覆盖到它 */
.rich-text-editor__toolbar :deep(.rich-text-editor__tool),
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

.rich-text-editor__toolbar :deep(.rich-text-editor__tool:hover:not(:disabled)),
.rich-text-editor__link-action:hover:not(:disabled) {
  background: var(--md-sys-color-surface-container-highest);
}

.rich-text-editor__toolbar :deep(.rich-text-editor__tool--active),
.rich-text-editor__toolbar :deep(.rich-text-editor__tool[aria-expanded='true']) {
  color: var(--md-sys-color-on-secondary-container);
  background: var(--md-sys-color-secondary-container);
}

.rich-text-editor__toolbar :deep(.rich-text-editor__tool:disabled),
.rich-text-editor__link-action:disabled {
  cursor: default;
  opacity: 0.38;
}

/* 带下拉的工具按钮：图标旁一个小箭头，提示点开是菜单 */
.rich-text-editor__toolbar :deep(.rich-text-editor__tool--menu) {
  grid-auto-flow: column;
}

.rich-text-editor__tool-caret {
  width: 12px;
  height: 12px;
  margin-right: -4px;
}

.rich-text-editor__divider {
  width: 1px;
  height: 20px;
  flex: 0 0 1px;
  margin: 0 4px;
  border-radius: 999px;
  background: rgba(121, 116, 126, 0.24);
}

.rich-text-editor__subbar {
  display: flex;
  min-height: 48px;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  background: var(--md-sys-color-surface-container);
}

.rich-text-editor__link-input {
  min-width: 0;
  height: 36px;
  flex: 1;
  border: 0;
  border-radius: var(--md-sys-shape-medium);
  padding: 0 12px;
  font-size: 0.875rem;
  color: var(--md-sys-color-on-surface);
  background: var(--md-sys-color-surface-container-lowest);
  outline: none;
  transition: box-shadow var(--ui-duration-fast, 160ms) var(--md-motion-emphasized);
}

.rich-text-editor__link-input:focus-visible {
  box-shadow: inset 0 0 0 1.5px var(--md-sys-color-primary);
}

.rich-text-editor__content :deep(.tiptap) {
  min-height: 240px;
  padding: 16px 18px;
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

.rich-text-editor__content :deep(.tiptap blockquote p:not(:last-child)) {
  margin-bottom: 0.65em;
}

.rich-text-editor__content :deep(.tiptap code) {
  border-radius: 0.375rem;
  padding: 0.12em 0.38em;
  font-size: 0.875em;
  background-color: var(--rich-code-bg);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  -webkit-box-decoration-break: clone;
  box-decoration-break: clone;
}

.rich-text-editor__content :deep(.tiptap pre) {
  max-width: 100%;
  margin-block: 1.125rem;
  overflow-x: auto;
  padding: 1rem 1.25rem;
  background-color: var(--rich-pre-bg);
  border-radius: 1.125rem;
  line-height: 1.65;
}

.rich-text-editor__content :deep(.tiptap pre code) {
  padding: 0;
  background: none;
  color: inherit;
  border-radius: 0;
}

.rich-text-editor__content :deep(.tiptap hr) {
  margin-block: 1.5rem;
  height: 1px;
  border: 0;
  background-color: var(--rich-hr-bg);
}

.rich-text-editor__content :deep(.tiptap blockquote code),
.rich-text-editor__content :deep(.tiptap blockquote pre) {
  background-color: var(--quote-code-bg);
  color: var(--quote-strong);
}

.rich-text-editor__content :deep(.tiptap blockquote pre code) {
  background: none;
}

.rich-text-editor__content :deep(.tiptap blockquote strong),
.rich-text-editor__content :deep(.tiptap blockquote b) {
  color: var(--quote-strong);
}

.rich-text-editor__content :deep(.tiptap img) {
  display: inline-block;
  max-width: 100%;
  height: auto;
  border-radius: 0.5rem;
  vertical-align: bottom;
}

.rich-text-editor__content :deep(.tiptap img.ProseMirror-selectednode) {
  outline: 2px solid var(--md-sys-color-primary);
  outline-offset: 2px;
}

/* 编辑器内的 @ 提及胶囊，与正文渲染 (.rich-text-mention) 保持一致的无边框色阶观感 */
.rich-text-editor__content :deep(.tiptap span[data-mention]) {
  padding: 0.08em 0.48em;
  border-radius: 9999px;
  background-color: var(--rich-mention-bg);
  color: var(--rich-mention-fg);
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
  padding: 16px 18px;
  color: var(--md-sys-color-on-surface-variant);
}

.rich-text-editor__uploads {
  display: grid;
  gap: 2px;
  margin: 0 10px 6px;
  padding: 6px 10px;
  border-top: 0;
  border-radius: var(--md-sys-shape-medium);
  background: var(--md-sys-color-surface-container);
}

.rich-text-editor__upload {
  display: flex;
  min-height: 36px;
  align-items: center;
  gap: 8px;
  padding: 0 4px;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 0.8125rem;
  font-variant-numeric: tabular-nums;
}

.rich-text-editor__upload--failed {
  color: var(--md-sys-color-error);
}

.rich-text-editor__upload-action {
  display: grid;
  width: 32px;
  height: 32px;
  flex: 0 0 32px;
  place-items: center;
  border: 0;
  border-radius: 50%;
  color: inherit;
  background: transparent;
}

.rich-text-editor__upload-action:hover {
  background: var(--md-sys-color-surface-container-highest);
}

.rich-text-editor__footer {
  display: flex;
  min-height: 36px;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 4px 16px 10px;
  border-top: 0;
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
    padding: 4px;
  }

  .rich-text-editor__toolbar :deep(.rich-text-editor__tool),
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
  .rich-text-editor__toolbar :deep(.rich-text-editor__tool),
  .rich-text-editor__link-action {
    transition: none;
  }
}
</style>
