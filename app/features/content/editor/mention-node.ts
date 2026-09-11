import { Node, mergeAttributes } from '@tiptap/core'

/**
 * @ 提及节点：以 `<span data-mention="{userId}">@昵称</span>` 进出编辑器，
 * 与后端 JsoupForumContentSanitizer 的白名单、ForumMentionParser 的提取格式一致。
 *
 * 做成 inline atom 而不是 mark：提及是一个整体，退格应当整块删掉，
 * 也避免用户把光标插进去把昵称改成别人的名字（id 与显示名会对不上）。
 */
export interface MentionAttributes {
  id: string
  label: string
}

export const MentionNode = Node.create({
  name: 'mention',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      id: {
        default: null,
        parseHTML: element => element.getAttribute('data-mention'),
        renderHTML: attributes => (attributes.id ? { 'data-mention': String(attributes.id) } : {})
      },
      label: {
        default: '',
        // 展示名只存在于文本里，不额外落属性——渲染时由 renderHTML 重新拼出来
        parseHTML: element => (element.textContent ?? '').replace(/^@/, ''),
        renderHTML: () => ({})
      }
    }
  },

  parseHTML() {
    return [{ tag: 'span[data-mention]' }]
  },

  renderHTML({ HTMLAttributes, node }) {
    return ['span', mergeAttributes(HTMLAttributes), `@${node.attrs.label}`]
  },

  renderText({ node }) {
    return `@${node.attrs.label}`
  }
})
