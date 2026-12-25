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
 * - 弹层（ModalDialog 与共享弹层表单片段）统一使用站内 `.ui-dialog-field__input`（仅限 input/textarea）与 `.ui-dialog-btn` 原语，
 *   下拉选择统一使用 `<md-outlined-select>` + `<md-select-option>`，全站彻底禁止裸原生 `<select>`。
 */
const DIALOG_ONLY_FORM_FILES = new Set([
  'app/components/admin/wallet-pay/ListingFields.vue'
])

/** 去掉已显式使用站内统一弹窗原语的 input/textarea/button 标签，保留任意裸原生控件（含任何 <select>）以便拦截。 */
function stripStandardDialogControls(markup: string): string {
  return markup
    .replace(/<button\b[^>]*\bui-dialog-btn\b[^>]*>/giu, '')
    .replace(/<(?:input|textarea)\b[^>]*\bui-dialog-field__input\b[^>]*>/giu, '')
}

describe('管理端 Material Web 组件契约与全站下拉控件规范', () => {
  it('页面正文与非规范弹窗不引入裸原生表单控件或自制 MD 控件，且管理端弹窗内亦零原生 <select>', () => {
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

  it('全站页面与组件零原生 <select> 下拉框（统一采用 md-outlined-select 或 UMdSelect，杜绝深色模式原生系统下拉割裂）', () => {
    const projectRoot = resolve(process.cwd())
    const files = [
      ...vueFiles(resolve(projectRoot, 'app/pages')),
      ...vueFiles(resolve(projectRoot, 'app/components'))
    ]
    const violations: string[] = []

    for (const file of files) {
      const rel = relative(projectRoot, file).replace(/\\/g, '/')
      const source = readFileSync(file, 'utf8')
      if (/<select\b/giu.test(source)) {
        violations.push(rel)
      }
    }

    expect(violations).toEqual([])
  })
})
