import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import { Minimatch } from 'minimatch'
import importPlugin from 'eslint-plugin-import-x'
import { ESLint } from 'eslint'
import { describe, expect, it } from 'vitest'
import { createInternalModuleMatcher } from '../../scripts/patch-import-plugin.mjs'

describe('minimatch 11 import rule compatibility', () => {
  it.each([
    ['@org/package/**', '@org/package', true],
    ['@org/package/**', '@org/package/internal', true],
    ['@org/{package/**,other}', '@org/package', true],
    ['@org/{package/**,other}', '@org/other', true],
    ['@org/{package/**,other}', '@org/unrelated', false],
    ['api/service/**', 'api/service', true],
    ['api/service/**/**', 'api/service', true],
    ['!**/package/**', '@org/package', false],
    ['!**/package/**', '@org/package/internal', false],
    ['!**/package/**', '@org/other', true],
    ['#comment', '#comment', false]
  ])('matches %s against %s without constructing a regexp', (pattern, candidate, expected) => {
    expect(createInternalModuleMatcher(pattern, Minimatch)?.test(candidate)).toBe(expected)
  })

  it('keeps empty patterns ignored', () => {
    expect(createInternalModuleMatcher('', Minimatch)).toBeUndefined()
  })

  it('loads the plugin through both ESM and CommonJS', () => {
    const require = createRequire(import.meta.url)
    expect(importPlugin.rules['no-internal-modules']).toBeDefined()
    expect(require('eslint-plugin-import-x').rules['no-internal-modules']).toBeDefined()
  })

  it.each(['lib/rules/no-internal-modules.js', 'lib/index.cjs'])('verifies the native install-time integrity check for %s', (filename) => {
    const script = `
      import assert from 'node:assert/strict';
      import { readFile } from 'node:fs/promises';
      import { resolve } from 'node:path';
      import { patchPluginSource } from './scripts/patch-import-plugin.mjs';
      const filename = process.argv[1];
      const source = await readFile(resolve('node_modules/eslint-plugin-import-x', filename), 'utf8');
      assert.equal(patchPluginSource(filename, source), source);
      assert.throws(() => patchPluginSource(filename, source + '\\nmodified'));
    `
    expect(() => execFileSync(process.execPath, ['--input-type=module', '-e', script, filename])).not.toThrow()
  })

  it('still enforces the installed no-internal-modules rule', async () => {
    const eslint = new ESLint({
      overrideConfigFile: true,
      overrideConfig: {
        plugins: { 'import-x': importPlugin },
        rules: { 'import-x/no-internal-modules': ['error', { forbid: ['@org/package/**'] }] }
      }
    })
    const results = await eslint.lintText('import value from "@org/package/internal"', { filePath: 'dependency-probe.js' })
    expect(results.flatMap(result => result.messages).filter(message => message.ruleId === 'import-x/no-internal-modules')).toHaveLength(1)
  })
})
