import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export function createInternalModuleMatcher(pattern, Matcher) {
  if (!pattern) return undefined
  const matcher = new Matcher(pattern)
  const directories = []
  for (const glob of matcher.globSet) {
    const directory = glob.replace(/(\/\*\*)+$/, '')
    if (directory !== glob) directories.push(new Matcher(directory, { nocomment: true, nonegate: true }))
  }
  return {
    test(candidate) {
      const isDirectory = directories.some(directory => directory.match(candidate))
      return matcher.negate ? matcher.match(candidate) && !isDirectory : matcher.match(candidate) || isDirectory
    }
  }
}

const helper = createInternalModuleMatcher.toString().replaceAll('\r\n', '\n')
const specifications = {
  'lib/rules/no-internal-modules.js': {
    hash: 'e8e65c1449e1ade45229001595b08f33fc879c4673e0c9be9013dd1df87acd21',
    nativeHashes: ['07a0d1ee317a0a5bce76ee947585bba6a4f4247cbe28d29cd0e61143a1350aa6'],
    replacements: [
      ['import { makeRe } from \'minimatch\';', 'import { Minimatch } from \'minimatch\';', 1],
      ['const allowRegexps =', `${helper}\n        const allowRegexps =`, 1],
      ['.map(p => makeRe(p))', '.map(pattern => createInternalModuleMatcher(pattern, Minimatch))', 2]
    ]
  },
  'lib/index.cjs': {
    hash: '0d09a1c49ba7f3ec5030e246f81075ee5630cf216429e1db1ea7829bf4c52357',
    nativeHashes: ['dd84af68731b52cdc653c92f11bbfab679c52fcd1498630ae578cf3b6b81c7aa'],
    replacements: [
      ['const allowRegexps =', `${helper}\n\t\tconst allowRegexps =`, 1],
      ['.map((p) => (0, minimatch.makeRe)(p))', '.map(pattern => createInternalModuleMatcher(pattern, minimatch.Minimatch))', 2]
    ]
  }
}

function digest(source) {
  return createHash('sha256').update(source).digest('hex')
}

function transform(source, replacements, reverse = false) {
  const steps = reverse ? [...replacements].reverse() : replacements
  for (const [before, after, count] of steps) {
    const search = reverse ? after : before
    const replacement = reverse ? before : after
    if (source.split(search).length - 1 !== count) throw new Error('Unexpected import plugin patch context')
    source = source.replaceAll(search, replacement)
  }
  return source
}

export function patchPluginSource(filename, source) {
  const specification = specifications[filename]
  if (!specification) throw new Error('Unsupported import plugin file')
  const sourceHash = digest(source)
  if (specification.nativeHashes?.includes(sourceHash)) return source
  if (sourceHash === specification.hash) return transform(source, specification.replacements)
  const original = transform(source, specification.replacements, true)
  if (digest(original) !== specification.hash || transform(original, specification.replacements) !== source) {
    throw new Error('Import plugin source changed; review the minimatch compatibility patch')
  }
  return source
}

const supportedVersions = new Set(['4.17.1', '4.20.5'])

async function resolvePluginDirectory() {
  const candidates = [
    fileURLToPath(new URL('../node_modules/eslint-plugin-import-x/', import.meta.url)),
    fileURLToPath(new URL('../node_modules/@nuxt/eslint-config/node_modules/eslint-plugin-import-x/', import.meta.url))
  ]
  for (const directory of candidates) {
    try {
      const manifest = JSON.parse(await readFile(resolve(directory, 'package.json'), 'utf8'))
      return { directory, manifest }
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') continue
      throw error
    }
  }
  return null
}

async function main() {
  const resolved = await resolvePluginDirectory()
  if (!resolved) {
    process.stdout.write('Skipping eslint-plugin-import-x compatibility patch (package not installed).\n')
    return
  }
  const { directory, manifest } = resolved
  if (!supportedVersions.has(manifest.version)) throw new Error('Review the minimatch patch for the new eslint-plugin-import-x version')
  const files = await Promise.all(Object.keys(specifications).map(async (filename) => {
    const path = resolve(directory, filename)
    const source = await readFile(path, 'utf8')
    return { path, source, patched: patchPluginSource(filename, source) }
  }))
  for (const file of files) {
    if (file.source !== file.patched) await writeFile(file.path, file.patched)
  }
  process.stdout.write(`Verified eslint-plugin-import-x ${manifest.version} minimatch 11 compatibility.\n`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main().catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
    process.exitCode = 1
  })
}
