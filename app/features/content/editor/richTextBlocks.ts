import { Extension, Mark, Node, mergeAttributes } from '@tiptap/core'
import { TextSelection } from '@tiptap/pm/state'
import { HIDDEN_CONTENT_RULES, isQuoteTone } from '../model/richTextBlocks'

/** Mathematical and footnote notation. */
export const ScriptMarks = ['sup', 'sub'].map(tag => Mark.create({
  name: tag,
  parseHTML: () => [{ tag }],
  renderHTML: () => [tag, 0]
}))

export const QuoteTone = Extension.create({
  name: 'quoteTone',
  addGlobalAttributes() {
    return [{
      types: ['blockquote'],
      attributes: {
        tone: {
          default: 'default',
          parseHTML: (element) => {
            const value = element.getAttribute('data-tone') ?? ''
            return isQuoteTone(value) ? value : 'default'
          },
          renderHTML: attributes => ({ 'data-tone': isQuoteTone(attributes.tone) ? attributes.tone : 'default' })
        }
      }
    }]
  }
})

/** Authoring only. The server removes restricted children before any reader receives the HTML. */
export const HiddenContent = Node.create<{ rules: readonly string[] }>({
  name: 'hiddenContent',
  group: 'block',
  content: 'block+',
  defining: true,
  addOptions() {
    return { rules: HIDDEN_CONTENT_RULES }
  },
  addAttributes() {
    return {
      rule: {
        default: 'signin',
        parseHTML: element => element.getAttribute('data-hide'),
        renderHTML: attributes => ({ 'data-hide': attributes.rule })
      }
    }
  },
  parseHTML() {
    return [{ tag: 'div[data-hide]', getAttrs: element => this.options.rules.includes(element.getAttribute('data-hide') ?? '') ? {} : false }]
  },
  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes), 0]
  }
})

export interface CollapsibleContentOptions {
  defaultTitle: string
  titleLabel: string
  titleTestId?: string
}

/**
 * Native HTML disclosures (<details>/<summary>).
 * Keeps the disclosure body open while authoring and renders an inline editable title directly
 * inside the card's <summary> header so authors never jump to a detached toolbar sub-panel.
 */
export const CollapsibleContent = Node.create<CollapsibleContentOptions>({
  name: 'collapsibleContent',
  group: 'block',
  content: 'block+',
  defining: true,
  addOptions() {
    return {
      defaultTitle: 'Details',
      titleLabel: 'Disclosure title',
      titleTestId: undefined
    }
  },
  addAttributes() {
    return {
      title: {
        default: 'Details',
        rendered: false,
        parseHTML: element => element.querySelector(':scope > summary')?.textContent?.trim() || this.options.defaultTitle
      }
    }
  },
  parseHTML: () => [{ tag: 'details', contentElement: 'div[data-details-body]' }],
  renderHTML({ node }) {
    const title = String(node.attrs.title ?? '').trim() || this.options.defaultTitle
    return ['details', ['summary', title], ['div', { 'data-details-body': '' }, 0]]
  },
  addNodeView() {
    const options = this.options
    const fallbackTitle = () => options.defaultTitle
    return ({ node, getPos, editor }) => {
      let currentNode = node
      let composing = false

      const dom = document.createElement('details')
      dom.open = true
      dom.addEventListener('toggle', () => {
        if (!dom.open) dom.open = true
      })

      const summary = document.createElement('summary')
      summary.contentEditable = 'false'

      const titleInput = document.createElement('input')
      titleInput.type = 'text'
      titleInput.className = 'rich-text-details-title'
      titleInput.maxLength = 160
      titleInput.placeholder = fallbackTitle()
      titleInput.setAttribute('aria-label', options.titleLabel)
      if (options.titleTestId) {
        titleInput.setAttribute('data-testid', options.titleTestId)
      }
      titleInput.value = String(node.attrs.title ?? '').trim() || fallbackTitle()

      const syncEditable = () => {
        titleInput.disabled = !editor.isEditable
      }
      syncEditable()
      editor.on('update', syncEditable)
      editor.on('transaction', syncEditable)

      const ensureSelectionInside = () => {
        const pos = typeof getPos === 'function' ? getPos() : undefined
        if (typeof pos !== 'number') return
        const { from, to } = editor.state.selection
        if (from < pos || to > pos + currentNode.nodeSize) {
          editor.view.dispatch(editor.state.tr.setSelection(TextSelection.near(editor.state.doc.resolve(pos + 1))))
        }
      }

      const commitTitle = (rawValue: string) => {
        if (!editor.isEditable) return
        const pos = typeof getPos === 'function' ? getPos() : undefined
        if (typeof pos !== 'number') return
        const nextValue = rawValue.slice(0, 160)
        if (String(currentNode.attrs.title ?? '') === nextValue) return
        editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, {
          ...currentNode.attrs,
          title: nextValue
        }))
      }

      titleInput.addEventListener('compositionstart', () => {
        composing = true
      })
      titleInput.addEventListener('compositionend', () => {
        composing = false
        commitTitle(titleInput.value)
      })
      titleInput.addEventListener('focus', () => {
        if (editor.isEditable) ensureSelectionInside()
      })
      titleInput.addEventListener('input', () => {
        if (!composing) commitTitle(titleInput.value)
      })
      titleInput.addEventListener('blur', () => {
        if (!titleInput.value.trim()) {
          const fallback = fallbackTitle()
          titleInput.value = fallback
          commitTitle(fallback)
        }
      })
      titleInput.addEventListener('keydown', (event) => {
        event.stopPropagation()
        if (!composing && (event.key === 'Enter' || event.key === 'ArrowDown')) {
          event.preventDefault()
          const pos = typeof getPos === 'function' ? getPos() : undefined
          if (typeof pos === 'number') {
            editor.view.dispatch(editor.state.tr.setSelection(TextSelection.near(editor.state.doc.resolve(pos + 1))))
            editor.view.focus()
          }
        }
      })
      titleInput.addEventListener('keyup', event => event.stopPropagation())

      summary.append(titleInput)
      summary.addEventListener('click', (event) => {
        event.preventDefault()
        if (editor.isEditable && document.activeElement !== titleInput) {
          titleInput.focus()
        }
      })

      const contentDOM = document.createElement('div')
      contentDOM.setAttribute('data-details-body', '')
      dom.append(summary, contentDOM)

      return {
        dom,
        contentDOM,
        stopEvent(event) {
          return event.target instanceof globalThis.Node && summary.contains(event.target)
        },
        ignoreMutation(mutation) {
          if (mutation.type === 'selection') return false
          return !contentDOM.contains(mutation.target) || summary.contains(mutation.target)
        },
        update(next) {
          if (next.type !== currentNode.type) return false
          currentNode = next
          syncEditable()
          const nextTitle = String(next.attrs.title ?? '')
          if (document.activeElement === titleInput) {
            if (!composing && titleInput.value !== nextTitle) {
              titleInput.value = nextTitle
            }
          } else {
            const displayTitle = nextTitle.trim() || fallbackTitle()
            if (titleInput.value !== displayTitle) {
              titleInput.value = displayTitle
            }
          }
          return true
        },
        destroy() {
          editor.off('update', syncEditable)
          editor.off('transaction', syncEditable)
        }
      }
    }
  }
})

/** A visual reading aid; access restrictions belong to hiddenContent. */
export const Spoiler = Mark.create({
  name: 'spoiler', inclusive: false,
  parseHTML: () => [{ tag: 'span[data-spoiler]' }],
  renderHTML: () => ['span', { 'data-spoiler': '' }, 0]
})
