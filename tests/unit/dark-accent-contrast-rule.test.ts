// @vitest-environment node
import { ESLint } from 'eslint'
import { resolve } from 'node:path'

const eslint = new ESLint()

async function contrastErrors(code: string, file = 'app/components/ui/ContrastProbe.vue') {
  const results = await eslint.lintText(code, { filePath: resolve(file) })
  return results
    .flatMap(result => result.messages)
    .filter(message => message.ruleId === 'euframe/dark-accent-contrast')
}

describe('euframe/dark-accent-contrast ESLint rule', () => {
  it('flags static class attributes pairing text-white with dark-mode pastel MD3 accent fills', async () => {
    const cases = [
      '<template><button class="bg-blue-600 text-white">Save</button></template>\n',
      '<template><button class="bg-blue-500 text-white">Send</button></template>\n',
      '<template><span class="bg-red-500 text-white">3</span></template>\n',
      '<template><button class="bg-emerald-600 text-white hover:bg-emerald-700">Approve</button></template>\n',
      '<template><button class="bg-green-500 text-white">Confirm</button></template>\n',
      '<template><button class="bg-amber-600 text-white">Warn</button></template>\n',
      '<template><button class="text-white hover:bg-[var(--md-sys-color-error)]">Remove</button></template>\n',
      '<template><button class="bg-black/65 text-white hover:bg-[var(--md-sys-color-error)]">Remove</button></template>\n'
    ]

    for (const fixture of cases) {
      expect(await contrastErrors(fixture), fixture).not.toHaveLength(0)
    }
  })

  it('flags dynamic :class bindings (array, ternary, object) with unguarded accent text-white pairs', async () => {
    const cases = [
      `<template><div :class="['rounded-md', signed ? 'is-checked bg-blue-600 text-white dark:bg-blue-500' : 'bg-slate-100']" /></template>\n`,
      `<template><button :class="['inline-flex bg-blue-600 text-white', burst && 'send-burst']">Send</button></template>\n`,
      `<template><span :class="{ 'bg-red-500 text-white': unread > 0 }">1</span></template>\n`,
      `<template><button class="text-white" :class="active ? 'bg-emerald-600' : 'bg-slate-800'">Approve</button></template>\n`
    ]

    for (const fixture of cases) {
      expect(await contrastErrors(fixture), fixture).not.toHaveLength(0)
    }
  })

  it('allows shared MD3 surface primitives, dark overrides, and dark media overlays', async () => {
    const validCases = [
      '<template><button class="ui-surface--primary rounded-xl px-4">Save</button></template>\n',
      '<template><button class="ui-surface--success rounded-full px-3">Approve</button></template>\n',
      '<template><span class="ui-surface--error rounded-full px-1">9</span></template>\n',
      '<template><button class="ui-hover-surface--error rounded">Remove</button></template>\n',
      '<template><span class="bg-black/55 text-white">2</span></template>\n',
      '<template><div class="bg-gradient-to-t from-black/75 via-black/45 to-transparent text-white">Caption</div></template>\n',
      '<template><button class="bg-blue-600 text-white dark:bg-blue-300 dark:text-[var(--md-sys-color-on-primary)]">Login</button></template>\n',
      '<template><button class="bg-blue-600 text-white dark:bg-slate-900">Action</button></template>\n',
      `<template><div :class="['rounded-md', signed ? 'is-checked bg-blue-600 text-white dark:bg-blue-500 dark:text-[var(--md-sys-color-on-primary)]' : 'bg-slate-100']" /></template>\n`,
      '<template><button class="text-white hover:bg-[var(--md-sys-color-error)] hover:text-[var(--md-sys-color-on-error)]">Remove</button></template>\n'
    ]

    for (const fixture of validCases) {
      expect(await contrastErrors(fixture), fixture).toHaveLength(0)
    }
  })
})
