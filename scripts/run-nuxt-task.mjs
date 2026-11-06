import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const task = process.argv[2]
/**
 * `--memlog` 由本脚本消费，不能透传给 nuxt。
 *
 * 做成命令行开关而不是只认环境变量：`EUFRAME_DEV_MEMLOG=1 npm run dev` 是 POSIX
 * shell 语法，Windows 的 cmd.exe 会把它当成命令名报「不是内部或外部命令」，
 * PowerShell 也不认。开关跟 shell 无关，`npm run dev:mem` 在哪都能跑。
 * 环境变量仍然保留，方便 CI 或 bash 用户。
 */
const rawArgs = process.argv.slice(3)
const memlogRequested = rawArgs.includes('--memlog') || process.env.EUFRAME_DEV_MEMLOG === '1'
const extraArgs = rawArgs.filter(arg => arg !== '--memlog')
const buildDirs = {
  build: '.euframe-cache/nuxt/build',
  generate: '.euframe-cache/nuxt/generate',
  typecheck: '.euframe-cache/nuxt/typecheck',
  // dev 沿用 Nuxt 默认 buildDir，不挪进 .euframe-cache，避免改变既有开发体验。
  dev: '.nuxt'
}

if (!(task in buildDirs)) {
  console.error(`Unsupported Nuxt task: ${task || '(missing)'}`)
  process.exit(1)
}

const nuxtBin = resolve(projectRoot, 'node_modules', 'nuxt', 'bin', 'nuxt.mjs')
const vueTscBin = resolve(projectRoot, 'node_modules', 'vue-tsc', 'bin', 'vue-tsc.js')
/**
 * dev 的堆上限走 NODE_OPTIONS 而不是命令行 argv：`nuxt dev` 自己还会 fork 子进程
 * 跑 Vite / Nitro，argv 不会传下去，NODE_OPTIONS 作为环境变量才会被继承。
 * 不设上限时用的是 Node 默认（本机约 4GB），长时间开发 + 频繁 HMR 会撞上而 OOM。
 * 用 EUFRAME_DEV_HEAP_MB=0 可以显式退回 Node 默认。
 */
function devNodeOptions() {
  const configured = process.env.EUFRAME_DEV_HEAP_MB
  const heapMb = configured === undefined ? 8192 : Number(configured)
  const parts = [process.env.NODE_OPTIONS ?? '']
  if (Number.isFinite(heapMb) && heapMb > 0) parts.push(`--max-old-space-size=${heapMb}`)
  if (memlogRequested) {
    const probe = pathToFileURL(resolve(projectRoot, 'scripts', 'dev-memory-probe.mjs')).href
    // 路径可能含空格（本仓库就在带空格的目录下），NODE_OPTIONS 里必须加引号。
    parts.push(`--import "${probe}"`)
  }
  return parts.filter(Boolean).join(' ').trim()
}

const taskEnvironment = {
  ...process.env,
  NODE_ENV: process.env.NODE_ENV || (task === 'build' || task === 'generate' ? 'production' : 'development'),
  EUFRAME_NUXT_BUILD_DIR: buildDirs[task],
  ...(task === 'dev' ? { NODE_OPTIONS: devNodeOptions() } : {})
}

function run(bin, args, environment = taskEnvironment) {
  return new Promise((resolveRun, rejectRun) => {
    const child = spawn(process.execPath, [bin, ...args], {
      cwd: projectRoot,
      env: environment,
      stdio: 'inherit'
    })
    child.once('error', rejectRun)
    child.once('exit', code => resolveRun(code ?? 1))
  })
}

if (!existsSync(nuxtBin)) {
  console.error('Nuxt CLI is unavailable. Run npm install first.')
  process.exit(1)
}

let exitCode
if (task === 'typecheck') {
  exitCode = await run(nuxtBin, ['prepare'])
  if (exitCode === 0) {
    if (!existsSync(vueTscBin)) {
      console.error('vue-tsc is unavailable. Run npm install first.')
      process.exit(1)
    }
    exitCode = await run(vueTscBin, ['-b', 'tsconfig.typecheck.json', '--noEmit', ...extraArgs])
    if (exitCode === 0) {
      // Component tests must check actual Vue props, not the generic *.vue TS shim.
      exitCode = await run(vueTscBin, ['-p', 'tsconfig.tests.json', '--noEmit', ...extraArgs])
    }
  }
} else {
  // Vue's standalone TypeScript transform follows the root tsconfig references,
  // even when the production bundle has its own buildDir. Prepare missing IDE
  // configs once; never rebuild an existing dev cache while its server is running.
  if (task !== 'dev' && ['app', 'server', 'shared', 'node'].some(project =>
    !existsSync(resolve(projectRoot, '.nuxt', `tsconfig.${project}.json`)))) {
    const prepareCode = await run(nuxtBin, ['prepare'], { ...taskEnvironment, EUFRAME_NUXT_BUILD_DIR: '.nuxt' })
    if (prepareCode !== 0) process.exit(prepareCode)
  }
  exitCode = await run(nuxtBin, [task, ...extraArgs])
}

process.exit(exitCode)
