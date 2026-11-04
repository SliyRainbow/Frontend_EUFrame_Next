/**
 * 确保 ESLint 需要的 Nuxt 生成配置存在，但**不无条件重建 .nuxt**。
 *
 * 背景：`eslint.config.mjs` 第一行 `import withNuxt from './.nuxt/eslint.config.mjs'`，
 * 所以 lint 前那份生成物必须在。原先的做法是 `"prelint": "nuxt prepare"`，
 * 每次 lint 都重建 .nuxt——而 `nuxt prepare` 会删掉 `.nuxt/dist`，
 * 正在运行的 `nuxt dev` 检测到后会打印
 * “.nuxt/dist directory has been removed. Restarting Nuxt...” 并整轮重启。
 * 开发期一边改代码一边跑 lint，dev 进程就会被反复重启 + 重建模块图，
 * 主线程堆持续膨胀，最终 “Reached heap limit”。
 *
 * 因此只在生成物缺失时才准备。生成物过期不是问题：它描述的是 Nuxt 自身的
 * lint 规则集，随依赖升级而变，不随业务代码变；真要刷新，跑一次 `nuxt prepare`
 * 或删掉 .nuxt 即可。
 *
 * 与 run-nuxt-task.mjs 的分工：那里管有独立构建目录的任务（build/generate/typecheck/dev），
 * 本脚本管的是唯一一个**必须**落在共享 .nuxt 里的产物。
 */
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const generatedConfig = resolve(projectRoot, '.nuxt', 'eslint.config.mjs')

if (existsSync(generatedConfig)) {
  process.exit(0)
}

const nuxtBin = resolve(projectRoot, 'node_modules', 'nuxt', 'bin', 'nuxt.mjs')
if (!existsSync(nuxtBin)) {
  console.error('Nuxt CLI is unavailable. Run npm install first.')
  process.exit(1)
}

console.warn('[lint] .nuxt/eslint.config.mjs missing, running nuxt prepare once.')
const child = spawn(process.execPath, [nuxtBin, 'prepare'], {
  cwd: projectRoot,
  stdio: 'inherit'
})
child.once('error', (error) => {
  console.error(error)
  process.exit(1)
})
child.once('exit', code => process.exit(code ?? 1))
