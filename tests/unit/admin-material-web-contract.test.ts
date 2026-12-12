import { readdirSync, readFileSync } from 'node:fs'
import { extname, join, relative, resolve } from 'node:path'

function vueFiles(root: string): string[] {
  return readdirSync(root, { withFileTypes: true }).flatMap((entry) => {
    const path = join(root, entry.name)
    return entry.isDirectory() ? vueFiles(path) : extname(entry.name) === '.vue' ? [path] : []
  })
}

/**
 * 管理端控件契约：
 * - 页面正文保持 Material Web 控件，不引入散落的原生表单控件或自制 MD 封装；
 * - 弹层（ModalDialog 与共享弹层表单片段）统一使用站内 `.ui-dialog-field__input` 与 `.ui-dialog-btn` 原语。
 */
const DIALOG_ONLY_FORM_FILES = new Set([
  'app/components/admin/system-shop/ListingFields.vue'
])

/** 去掉已显式使用站内统一弹窗原语的控件标签，保留任意裸原生控件以便拦截。 */
function stripStandardDialogControls(markup: string): string {
  return markup
    .replace(/<button\b[^>]*\bui-dialog-btn\b[^>]*>/giu, '')
    .replace(/<(?:input|select|textarea)\b[^>]*\bui-dialog-field__input\b[^>]*>/giu, '')
}

describe('管理端 Material Web 组件契约', () => {
  it('页面正文与非规范弹窗不引入裸原生表单控件或自制 MD 控件', () => {
    const projectRoot = resolve(process.cwd())
    const files = [
      ...vueFiles(resolve(projectRoot, 'app/pages/admin')),
      ...vueFiles(resolve(projectRoot, 'app/components/admin'))
    ]
    const violations: string[] = []

    for (const file of files) {
      const rel = relative(projectRoot, file).replace(/\\/g, '/')
      const source = readFileSync(file, 'utf8')
      const withoutHiddenFileInput = source.replace(/<input\b[^>]*type=["']file["'][^>]*>/giu, '')
      const normalized = DIALOG_ONLY_FORM_FILES.has(rel)
        ? stripStandardDialogControls(withoutHiddenFileInput)
        : withoutHiddenFileInput.replace(/<ModalDialog\b[\s\S]*?<\/ModalDialog>/giu, block => stripStandardDialogControls(block))
      for (const pattern of [/<button\b/giu, /<input\b/giu, /<select\b/giu, /<textarea\b/giu, /<UMd(?:Menu|Select)\b/gu]) {
        if (pattern.test(normalized)) violations.push(rel)
      }
    }

    expect([...new Set(violations)]).toEqual([])
  })
})
