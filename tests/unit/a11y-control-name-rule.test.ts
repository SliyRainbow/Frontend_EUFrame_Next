// @vitest-environment node
import { ESLint } from 'eslint'
import { resolve } from 'node:path'

const eslint = new ESLint()

async function a11yErrors(code: string, file = 'app/components/ui/A11yProbe.vue') {
  const results = await eslint.lintText(code, { filePath: resolve(file) })
  return results
    .flatMap(result => result.messages)
    .filter(message => message.ruleId === 'euframe/a11y-control-name')
}

describe('euframe/a11y-control-name ESLint rule', () => {
  it('flags unlabeled inputs, textareas, icon-only buttons, and md-icon-button controls', async () => {
    const invalidCases = [
      '<template><input type="text" placeholder="Search"></template>\n',
      '<template><label><span><UIcon name="i-lucide-mail" /></span><input type="email" placeholder="Email"></label></template>\n',
      '<template><textarea rows="3" placeholder="Write a comment" /></template>\n',
      '<template><button type="button" title="Show password"><UIcon name="i-lucide-eye" /></button></template>\n',
      '<template><md-icon-button type="button" :aria-expanded="open"><UIcon name="i-lucide-chevron-right" /></md-icon-button></template>\n'
    ]

    for (const fixture of invalidCases) {
      expect(await a11yErrors(fixture), fixture).not.toHaveLength(0)
    }
  })

  it('allows controls with programmatic names, hidden inputs, and buttons with visible text', async () => {
    const validCases = [
      '<template><input type="hidden" name="csrf" value="1"></template>\n',
      '<template><input type="file" class="hidden" accept="image/*"></template>\n',
      '<template><input type="search" :aria-label="placeholder" :placeholder="placeholder"></template>\n',
      '<template><textarea aria-labelledby="note-heading" /></template>\n',
      '<template><label><span>Email</span><input type="email"></label></template>\n',
      '<template><label for="user-name">Name</label><input id="user-name" type="text"></template>\n',
      '<template><FormField v-slot="{ id }" label="Reason"><input :id="id" type="text"></FormField></template>\n',
      '<template><AuthFieldShell v-slot="{ id }" icon="i-lucide-mail" label="Email"><input :id="id" type="email"></AuthFieldShell></template>\n',
      '<template><button type="button"><UIcon name="i-lucide-plus" aria-hidden="true" />Add</button></template>\n',
      '<template><button type="button" aria-label="Close"><UIcon name="i-lucide-x" aria-hidden="true" /></button></template>\n',
      '<template><md-icon-button type="button" aria-label="Expand group"><UIcon name="i-lucide-chevron-right" aria-hidden="true" /></md-icon-button></template>\n'
    ]

    for (const fixture of validCases) {
      expect(await a11yErrors(fixture), fixture).toHaveLength(0)
    }
  })
})
