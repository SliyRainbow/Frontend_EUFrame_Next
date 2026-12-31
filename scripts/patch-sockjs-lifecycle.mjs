import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const originalHash = '5f1ae40e594b175c61373ecebc2792e01570e40c55fe7518bb770dc636eab317'
const replacements = [
  ['attachEvent: function(event, listener) {\n', 'attachEvent: function(event, listener) {\n    if (event === \'unload\') event = \'pagehide\';\n'],
  ['detachEvent: function(event, listener) {\n', 'detachEvent: function(event, listener) {\n    if (event === \'unload\') event = \'pagehide\';\n'],
  ['module.exports.attachEvent(\'unload\', unloadTriggered);', 'module.exports.attachEvent(\'pagehide\', unloadTriggered);\n  module.exports.attachEvent(\'pageshow\', function(event) {\n    if (event.persisted) afterUnload = false;\n  });']
]
const digest = source => createHash('sha256').update(source).digest('hex')
function transform(source, reverse = false) {
  for (const [before, after] of reverse ? [...replacements].reverse() : replacements) {
    const from = reverse ? after : before
    const to = reverse ? before : after
    if (source.split(from).length !== 2) throw new Error('Unexpected SockJS lifecycle patch context')
    source = source.replace(from, to)
  }
  return source
}

/** SockJS 1.6.1 aliases legacy cleanup hooks to pagehide and restores its
 *  registration state when a page returns from the back/forward cache. */
export function patchSockJsLifecycle(source) {
  if (digest(source) === originalHash) return transform(source)
  const original = transform(source, true)
  if (digest(original) !== originalHash || transform(original) !== source) throw new Error('SockJS source changed; review its page lifecycle compatibility patch')
  return source
}

async function main() {
  const require = createRequire(import.meta.url)
  const manifestPath = require.resolve('sockjs-client/package.json')
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'))
  if (manifest.version !== '1.6.1') throw new Error('Review the lifecycle patch for the new SockJS version')
  const path = resolve(dirname(manifestPath), 'lib/utils/event.js')
  const source = await readFile(path, 'utf8')
  const patched = patchSockJsLifecycle(source)
  if (patched !== source) await writeFile(path, patched)
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) await main()
