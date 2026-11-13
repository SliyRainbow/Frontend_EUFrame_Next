/**
 * 复用已有 Nuxt ESLint 配置，仅在生成物缺失时执行准备任务。
 *
 * 常规 lint 不重复准备共享的开发构建目录；独立构建任务由 run-nuxt-task 管理。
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
