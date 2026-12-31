import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

if (process.env.CI) {
  process.exit(0)
}

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
if (!existsSync(resolve(projectRoot, '.git'))) {
  process.exit(0)
}

const hooksPathCheck = spawnSync('git', ['config', '--get', 'core.hooksPath'], {
  cwd: projectRoot,
  encoding: 'utf8'
})
if (hooksPathCheck.status === 0 && hooksPathCheck.stdout.trim() === '/dev/null') {
  console.warn('[prepare] Skipping lefthook install because git core.hooksPath is /dev/null.')
  process.exit(0)
}

const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx'
const result = spawnSync(npxCmd, ['--no-install', 'lefthook', 'install'], {
  cwd: projectRoot,
  stdio: 'inherit'
})
process.exit(result.status ?? 0)
