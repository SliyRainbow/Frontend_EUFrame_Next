import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { Editor } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { CollapsibleContent, HiddenContent, QuoteTone, Spoiler } from '../../app/features/content/editor/richTextBlocks'
import { QUOTE_TONES } from '../../app/features/content/model/richTextBlocks'
import { RichTextImage } from '../../app/features/content/editor/richTextImage'
import { forumHiddenRuleLabels } from '../../app/features/forum/presentation/hiddenContent'
import { richTextToPlainText, sanitizeRichText } from '../../app/features/content/presentation/richTextSanitizer'

let editor: Editor | undefined
afterEach(() => editor?.destroy())

describe('restricted content and quote authoring', () => {
  it('retains saved forum access rules when the author edits another paragraph', () => {
    const rules = Object.keys(forumHiddenRuleLabels)
    const blocks = rules.map(rule => `<div data-hide="${rule}"><p>${rule}</p></div>`).join('')
    editor = new Editor({
      extensions: [StarterKit, HiddenContent.configure({ rules })],
      content: '<p>Title</p>' + blocks
    })
    editor.commands.insertContentAt(1, 'Edited ')
    expect(editor.getHTML()).toContain('<p>Edited Title</p>' + blocks)
  })

  it('round trips nested restrictions, colored quotes and embedded assets through the actual editor', () => {
    editor = new Editor({
      extensions: [StarterKit, QuoteTone, HiddenContent, RichTextImage],
      content: '<div data-hide="reply"><blockquote data-tone="red"><p>Credit</p></blockquote><div data-hide="pass"><p><img src="/api/v1/media/42/content">secret</p></div></div>'
    })
    const html = editor.getHTML()
    expect(html).toContain('data-tone="red"')
    expect(html).toContain('data-hide="reply"')
    expect(html).toContain('data-hide="pass"')
    editor.commands.setContent(html)
    // StarterKit adds a trailing editable paragraph after a final container.
    expect(editor.getHTML().replace(/<p><\/p>$/, '')).toBe(html)
    expect(richTextToPlainText(html)).toBe('')
  })

  it('renders locked markers within nested markup and never renders their children', () => {
    const source = '<blockquote data-tone="blue"><div data-hide-locked="pass"><img src="https://private.test/a.png">secret</div></blockquote>'
    const rendered = sanitizeRichText(source, { hiddenLabels: { pass: '需要通行证' } })
    expect(rendered).toBe('<blockquote data-tone="blue"><div data-hide-locked="pass" role="note">需要通行证</div></blockquote>')
    expect(richTextToPlainText(source)).toBe('')
  })

  it('keeps colors allowlisted and escapes translated gate text', () => {
    expect(sanitizeRichText('<blockquote data-tone="url(javascript:x)" style="color:red">text</blockquote>'))
      .toBe('<blockquote>text</blockquote>')
    expect(sanitizeRichText('<div data-hide-locked="pass"></div>', { hiddenLabels: { pass: '<script>x</script>' } }))
      .not.toContain('<script>')
    expect(sanitizeRichText('<div data-hide-locked="__proto__">secret</div>', { hiddenLabels: { restricted: 'Locked' } }))
      .toBe('<div data-hide-locked="restricted" role="note">Locked</div>')
  })

  it('round trips native disclosures and spoiler marks without shortcodes', () => {
    const source = '<details><summary>Permission</summary><div data-details-body=""><p>Text <span data-spoiler="">surprise</span><img src="/api/v1/media/42/content"></p></div></details>'
    editor = new Editor({ extensions: [StarterKit, CollapsibleContent, Spoiler, RichTextImage], content: source })
    const first = editor.getHTML()
    editor.commands.setContent(first)
    expect(editor.getHTML().replace(/<p><\/p>$/, '')).toBe(first)
    expect(first).toContain('<summary>Permission</summary>')
    expect(first).toContain('data-spoiler=""')
    expect(richTextToPlainText(first)).toBe('Permission Text')
    const rendered = sanitizeRichText(first)
    expect(rendered).toContain('<details>')
    expect(rendered).toContain('role="button"')
    expect(sanitizeRichText(rendered)).toBe(rendered)
  })

  it('wraps and unwraps editable blocks without losing the selection text', () => {
    editor = new Editor({ extensions: [StarterKit, CollapsibleContent, Spoiler], content: '<p>Selected text</p>' })
    editor.commands.selectAll()
    editor.commands.wrapIn('collapsibleContent', { title: 'Read more' })
    expect(editor.getHTML()).toContain('<summary>Read more</summary>')
    editor.commands.setTextSelection(3)
    editor.commands.updateAttributes('collapsibleContent', { title: 'Renamed title' })
    expect(editor.getHTML()).toContain('<summary>Renamed title</summary>')
    editor.commands.lift('collapsibleContent')
    expect(editor.getHTML()).toContain('<p>Selected text</p>')
    expect(editor.getHTML()).not.toContain('<details>')
  })

  it('keeps all MDUI rich-text blocks borderless, tonally harmonized, and safe for Windows 7 Chrome 109', () => {
    const css = readFileSync(resolve(process.cwd(), 'app/assets/css/rich-text-blocks.css'), 'utf8')
    // Unified borderless MD3 tonal containers cover reader, editor, and comments.
    expect(css).toContain(':where(.article-rich-text, .rich-text-editor__content, .comment-rich) blockquote')
    expect(css).toContain(':where(.article-rich-text, .rich-text-editor__content, .comment-rich) details')
    expect(css).toContain('.rich-text-editor__content .rich-text-details-title')
    expect(css).toContain(':where(.article-rich-text, .comment-rich) [data-hide-locked]')
    expect(css).toContain(':where(.article-rich-text, .comment-rich) [data-spoiler]')
    expect(css).toContain('border: 0;')
    expect(css).not.toContain('--quote-border')
    expect(css).not.toContain('summary::before')
    expect(css).not.toMatch(/border:\s*1px\s+dashed/)
    expect(css).toContain('--quote-code-bg:')
    expect(css).toContain('--quote-strong:')
    expect(css).toContain('-webkit-mask: var(--rich-quote-mask)')
    for (const tone of QUOTE_TONES.filter(item => item !== 'default')) {
      expect(css).toContain(`blockquote[data-tone='${tone}']`)
      expect(css).toContain(`.dark :where(.article-rich-text, .rich-text-editor__content, .comment-rich) blockquote[data-tone='${tone}']`)
    }
    // Strip explicit @supports progressive-enhancement blocks and verify zero unguarded color-mix() in base Chrome 109 rules.
    const baseCss = css.replace(/@supports\s*\([^{]+\)\s*\{[\s\S]*?\n\}/g, '')
    expect(baseCss).not.toContain('color-mix(')
  })
})
