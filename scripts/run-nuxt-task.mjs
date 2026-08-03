import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const task = process.argv[2]
const extraArgs = process.argv.slice(3)
const buildDirs = {
  build: '.euframe-cache/nuxt/build',
  generate: '.euframe-cache/nuxt/generate',
  typecheck: '.euframe-cache/nuxt/typecheck'
}

if (!(task in buildDirs)) {
  console.error(`Unsupported Nuxt task: ${task || '(missing)'}`)
  process.exit(1)
}

const nuxtBin = resolve(projectRoot, 'node_modules', 'nuxt', 'bin', 'nuxt.mjs')
const vueTscBin = resolve(projectRoot, 'node_modules', 'vue-tsc', 'bin', 'vue-tsc.js')
const tscBin = resolve(projectRoot, 'node_modules', 'typescript', 'bin', 'tsc')
const taskEnvironment = {
  ...process.env,
  NODE_ENV: process.env.NODE_ENV || (task === 'build' || task === 'generate' ? 'production' : 'development'),
  EUFRAME_NUXT_BUILD_DIR: buildDirs[task]
}

function run(bin, args) {
  return new Promise((resolveRun, rejectRun) => {
    const child = spawn(process.execPath, [bin, ...args], {
      cwd: projectRoot,
      env: taskEnvironment,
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
      if (!existsSync(tscBin)) {
        console.error('TypeScript is unavailable. Run npm install first.')
        process.exit(1)
      }
      exitCode = await run(tscBin, ['-p', 'tsconfig.tests.json', '--noEmit', ...extraArgs])
    }
  }
} else {
  exitCode = await run(nuxtBin, [task, ...extraArgs])
}

process.exit(exitCode)
