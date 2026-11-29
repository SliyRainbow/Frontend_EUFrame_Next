import { Extension, Mark, Node, mergeAttributes } from '@tiptap/core'
import { HIDDEN_CONTENT_RULES, isQuoteTone } from '../model/rich-text-blocks'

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
          parseHTML: element => {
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

/** Native HTML disclosures. Keep the body open while authoring. */
export const CollapsibleContent = Node.create({
  name: 'collapsibleContent', group: 'block', content: 'block+', defining: true,
  addAttributes() {
    return { title: { default: 'Details', rendered: false,
      parseHTML: element => element.querySelector(':scope > summary')?.textContent?.trim() || 'Details' } }
  },
  parseHTML: () => [{ tag: 'details', contentElement: 'div[data-details-body]' }],
  renderHTML({ node }) {
    return ['details', ['summary', node.attrs.title], ['div', { 'data-details-body': '' }, 0]]
  },
  addNodeView() {
    return ({ node }) => {
      const dom = document.createElement('details')
      dom.open = true
      const summary = document.createElement('summary')
      summary.textContent = node.attrs.title
      summary.contentEditable = 'false'
      summary.addEventListener('click', event => event.preventDefault())
      const contentDOM = document.createElement('div')
      contentDOM.setAttribute('data-details-body', '')
      dom.append(summary, contentDOM)
      return { dom, contentDOM, update(next) {
        if (next.type !== node.type) return false
        summary.textContent = next.attrs.title
        return true
      } }
    }
  }
})

/** A visual reading aid; access restrictions belong to hiddenContent. */
export const Spoiler = Mark.create({
  name: 'spoiler', inclusive: false,
  parseHTML: () => [{ tag: 'span[data-spoiler]' }],
  renderHTML: () => ['span', { 'data-spoiler': '' }, 0]
})
