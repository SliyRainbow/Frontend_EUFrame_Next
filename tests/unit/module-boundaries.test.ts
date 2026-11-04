// @vitest-environment node
import { ESLint } from 'eslint'
import { resolve } from 'node:path'

const eslint = new ESLint()

async function boundaryErrors(file: string, code: string) {
  const results = await eslint.lintText(code, { filePath: resolve(file) })
  return results.flatMap(result => result.messages).filter(message => message.ruleId === 'no-restricted-imports')
}

describe('frontend module boundaries', () => {
  it('rejects test fixture imports from production modules with both relative and aliased paths', async () => {
    for (const source of ['../../../tests/fixtures/video-detail', '~~/tests/fixtures/video-detail']) {
      expect(await boundaryErrors('app/composables/content/boundary-probe.ts',
        "export { createVideoDetailFixture } from '" + source + "'\n")).not.toHaveLength(0)
    }
    expect(await boundaryErrors('server/api/boundary-probe.ts',
      "export { createVideoDetailFixture } from '../../tests/fixtures/video-detail'\n")).not.toHaveLength(0)
  })

  it('keeps transport independent of UI state', async () => {
    expect(await boundaryErrors('app/features/content/api/boundary-probe.ts',
      "export { useAuthSession } from '../../../composables/auth/useAuthSession'\n")).not.toHaveLength(0)
  })

  it('rejects runtime transport and Vue state in a model while allowing shared contract types', async () => {
    expect(await boundaryErrors('app/features/content/model/boundary-probe.ts',
      "export { ref } from 'vue'\n")).not.toHaveLength(0)
    expect(await boundaryErrors('app/features/content/model/boundary-probe.ts',
      "export { unwrap } from '../../../services/http'\n")).not.toHaveLength(0)
    expect(await boundaryErrors('app/features/content/model/boundary-probe.ts',
      "export type { ApiResult } from '../../../services/http'\n")).toHaveLength(0)
  })
})
