/**
 * 挂到 body 的全屏遮罩必须压过 AppShell 的侧栏（desktop-sidebar-region 是 z-50）。
 *
 * Nuxt 服务端渲染时把 Teleport to="body" 的内容放在 #__nuxt 前面（bodyPrepend），
 * 直接打开或刷新页面时遮罩在 DOM 里排在侧栏之前；同为 z-50 就按 DOM 顺序，侧栏压在遮罩上，
 * 看起来遮罩只盖住了右半边。站内跳转过来时遮罩追加在 body 末尾又是好的，所以只看一次容易漏。
 *
 * 遮罩颜色用黑色（MD 的 scrim 在两套主题里都是黑）：主题把 slate 色板映射成前景色，
 * 暗色下 bg-slate-950/40 会变成一层浅色蒙层。
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const SHELL_SIDEBAR_Z = 50

function vueFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return vueFiles(path)
    return path.endsWith('.vue') ? [path] : []
  })
}

function zIndexOf(classes: string): number | null {
  const match = classes.match(/(?:^|\s)z-(?:\[(\d+)\]|(\d+))(?=\s|$)/)
  return match ? Number(match[1] ?? match[2]) : null
}

describe('full-screen overlays teleported to body', () => {
  it('sit above the shell sidebar', () => {
    const overlays = vueFiles(join(process.cwd(), 'app')).flatMap((file) => {
      const source = readFileSync(file, 'utf8')
      if (!source.includes('<Teleport to="body">')) return []
      return [...source.matchAll(/\sclass="([^"]*\bfixed inset-0\b[^"]*)"/g)].map(([, classes]) => ({
        file: relative(process.cwd(), file).replace(/\\/g, '/'),
        z: zIndexOf(classes!),
        classes: classes!
      }))
    })

    // 扫描本身要真的扫到东西：下载、举报、论坛确认这几个弹窗都在其中
    expect(overlays.map(overlay => overlay.file)).toEqual(expect.arrayContaining([
      'app/components/content/detail/ContentDownloadDialog.vue',
      'app/components/common/ReportDialog.vue',
      'app/components/forum/ForumConfirmDialog.vue'
    ]))
    expect(overlays.filter(overlay => overlay.z === null || overlay.z <= SHELL_SIDEBAR_Z)).toEqual([])
  })

  it('dim with a scrim that stays dark in the dark theme', () => {
    const washed = vueFiles(join(process.cwd(), 'app')).flatMap((file) => {
      const source = readFileSync(file, 'utf8')
      if (!source.includes('<Teleport to="body">')) return []
      return [...source.matchAll(/\sclass="([^"]*\bfixed inset-0\b[^"]*)"/g)]
        .map(([, classes]) => classes!)
        .filter(classes => /(?:^|\s)bg-slate-\d+\/\d+/.test(classes) && !/(?:^|\s)dark:bg-/.test(classes))
        .map(classes => `${relative(process.cwd(), file).replace(/\\/g, '/')}: ${classes}`)
    })

    expect(washed).toEqual([])
  })
})
