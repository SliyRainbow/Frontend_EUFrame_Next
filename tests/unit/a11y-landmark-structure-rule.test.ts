// @vitest-environment node
import { ESLint } from 'eslint'
import { resolve } from 'node:path'

const eslint = new ESLint()

async function landmarkErrors(code: string, file = 'app/components/ui/LandmarkProbe.vue') {
  const results = await eslint.lintText(code, { filePath: resolve(file) })
  return results
    .flatMap(result => result.messages)
    .filter(message => message.ruleId === 'euframe/a11y-landmark-structure')
}

describe('euframe/a11y-landmark-structure ESLint rule', () => {
  it('forbids <main> outside the explicit root-shell allowlist', async () => {
    const template = '<template><main>Content</main></template>\n'
    const disallowedFiles = [
      'app/components/ui/LandmarkProbe.vue',
      'app/components/content/detail/ContentDetailLayout.vue',
      'app/pages/docs/index.vue',
      'app/pages/creator/index.vue'
    ]

    for (const file of disallowedFiles) {
      const errors = await landmarkErrors(template, file)
      expect(errors, file).toHaveLength(1)
      expect(errors[0]!.message).toContain('<main>')
    }

    const allowedFiles = [
      'app/components/layout/AppShell.vue',
      'app/error.vue',
      'app/pages/setup.vue',
      'app/components/system/SiteMaintenanceState.vue'
    ]

    for (const file of allowedFiles) {
      expect(await landmarkErrors(template, file), file).toHaveLength(0)
    }
  })

  it('flags visible <nav> and <aside> elements missing aria-label or aria-labelledby', async () => {
    const invalidCases = [
      '<template><nav><a href="/docs">Docs</a></nav></template>\n',
      '<template><aside><p>Related</p></aside></template>\n',
      '<template><nav aria-label="">Links</nav></template>\n',
      '<template><aside aria-label="   ">Sidebar</aside></template>\n',
      '<template><nav :aria-label="\'\'">Links</nav></template>\n'
    ]

    for (const fixture of invalidCases) {
      expect(await landmarkErrors(fixture), fixture).toHaveLength(1)
    }
  })

  it('allows labeled <nav> and <aside> landmarks and ignores aria-hidden subtrees', async () => {
    const validCases = [
      '<template><nav aria-label="Pagination"><button type="button">Next</button></nav></template>\n',
      '<template><nav :aria-label="label"><a href="/docs">Docs</a></nav></template>\n',
      '<template><aside aria-labelledby="toc-heading"><h2 id="toc-heading">Contents</h2></aside></template>\n',
      '<template><aside :aria-labelledby="headingId"><p>Sidebar</p></aside></template>\n',
      '<template><div aria-hidden="true"><aside>Skeleton rail</aside><nav>Skeleton nav</nav><main>Skeleton main</main></div></template>\n',
      '<template><aside aria-hidden="true">Hidden rail</aside></template>\n'
    ]

    for (const fixture of validCases) {
      expect(await landmarkErrors(fixture), fixture).toHaveLength(0)
    }
  })
})
