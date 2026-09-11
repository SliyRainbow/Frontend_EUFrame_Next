/**
 * 扫描 public/smilies/<分类>/<文件> 生成表情清单 app/config/smilies-manifest.ts。
 * 新增/删除表情图片后重新执行：node scripts/generate-smilies-manifest.mjs
 * 清单同时是渲染白名单——不在清单里的 [g=...] 代码只会按普通文本展示。
 */
import { readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const smiliesDir = join(root, 'public', 'smilies')
const outFile = join(root, 'app', 'config', 'smilies-manifest.ts')

const categories = readdirSync(smiliesDir)
  .filter(name => statSync(join(smiliesDir, name)).isDirectory())
  .sort((a, b) => a.localeCompare(b, 'zh-CN'))
  .map(name => ({
    name,
    files: readdirSync(join(smiliesDir, name))
      .filter(file => /\.(gif|png|webp|jpg|jpeg)$/i.test(file))
      .sort((a, b) => a.localeCompare(b, 'en'))
  }))

const total = categories.reduce((sum, category) => sum + category.files.length, 0)

const banner = `/**
 * 表情清单（渲染白名单 + 选择器数据源）。
 * 由 scripts/generate-smilies-manifest.mjs 扫描 public/smilies 生成，勿手改。
 * 当前 ${categories.length} 个分类共 ${total} 个表情。
 */`

writeFileSync(outFile, `${banner}
export interface SmileyCategory {
  /** 分类名 = public/smilies 下的目录名，也是 [g=分类/文件] 代码里的分类段 */
  name: string
  files: string[]
}

export const SMILEY_CATEGORIES: SmileyCategory[] = ${JSON.stringify(categories, null, 2)}
`, 'utf8')

process.stdout.write(`generated ${outFile}: ${categories.map(c => `${c.name}(${c.files.length})`).join(', ')}\n`)
