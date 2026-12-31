// @vitest-environment node
import { ESLint } from 'eslint'
import { resolve } from 'node:path'

const eslint = new ESLint()

async function boundaryErrors(file: string, code: string) {
  const results = await eslint.lintText(code, { filePath: resolve(file) })
  return results
    .flatMap(result => result.messages)
    .filter(message => message.ruleId === 'no-restricted-imports' || message.ruleId === 'euframe/domain-boundary')
}

async function filenameErrors(file: string, code: string) {
  const results = await eslint.lintText(code, { filePath: resolve(file) })
  return results.flatMap(result => result.messages).filter(message => message.ruleId === 'euframe/filename-case')
}

describe('frontend module boundaries', () => {
  it('rejects test fixture imports from production modules with both relative and aliased paths', async () => {
    for (const source of ['../../../tests/fixtures/video-detail', '~~/tests/fixtures/video-detail']) {
      expect(await boundaryErrors('app/composables/content/boundary-probe.ts',
        'export { createVideoDetailFixture } from \'' + source + '\'\n')).not.toHaveLength(0)
    }
    expect(await boundaryErrors('server/api/boundary-probe.ts',
      'export { createVideoDetailFixture } from \'../../tests/fixtures/video-detail\'\n')).not.toHaveLength(0)
  })

  it('keeps transport independent of UI state', async () => {
    expect(await boundaryErrors('app/features/content/api/boundary-probe.ts',
      'export { useAuthSession } from \'../../../composables/auth/useAuthSession\'\n')).not.toHaveLength(0)
  })

  it('keeps shared transport independent of business features', async () => {
    for (const source of ['../features/user/api/profile', '~/features/user/api/profile']) {
      expect(await boundaryErrors('app/services/boundary-probe.ts',
        'export { fetchUserProfile } from \'' + source + '\'\n')).not.toHaveLength(0)
    }
    expect(await boundaryErrors('app/features/user/api/boundary-probe.ts',
      'export { unwrap } from \'../../../services/http\'\n')).toHaveLength(0)
  })

  it('keeps API clients independent of Nuxt hooks and browser resource owners', async () => {
    for (const source of ['vue', 'pinia', '#imports', '#app', '../../../runtime/message-center.client']) {
      expect(await boundaryErrors('app/features/message/api/boundary-probe.ts',
        'export { ref } from \'' + source + '\'\n')).not.toHaveLength(0)
    }
  })

  it('rejects runtime transport and Vue state in a model while allowing shared contract types', async () => {
    expect(await boundaryErrors('app/features/content/model/boundary-probe.ts',
      'export { ref } from \'vue\'\n')).not.toHaveLength(0)
    expect(await boundaryErrors('app/features/content/model/boundary-probe.ts',
      'export { unwrap } from \'../../../services/http\'\n')).not.toHaveLength(0)
    expect(await boundaryErrors('app/features/content/model/boundaryProbe.ts',
      'export type { ApiData } from \'../../../services/http\'\n')).toHaveLength(0)
  })

  it('keeps horizontal media infrastructure independent of vertical business domains', async () => {
    expect(await boundaryErrors('app/features/media/player/boundaryProbe.ts',
      'export type { ContentArticleDetail } from \'../../content/model/article\'\n')).not.toHaveLength(0)
    expect(await boundaryErrors('app/features/media/api/boundaryProbe.ts',
      'export type { StorefrontProduct } from \'../../commerce/model/storefront\'\n')).not.toHaveLength(0)
  })

  it('prevents commerce domain modules from coupling to content domain modules while allowing shared media contracts', async () => {
    expect(await boundaryErrors('app/features/commerce/model/boundaryProbe.ts',
      'export type { ContentArticleDetail } from \'../../content/model/article\'\n')).not.toHaveLength(0)
    expect(await boundaryErrors('app/features/commerce/model/boundaryProbe.ts',
      'export type { MediaAssetSummary } from \'../../media/model/asset\'\n')).toHaveLength(0)
  })

  it('prevents user domain modules from depending on commerce while allowing commerce to consume user wallet contracts', async () => {
    expect(await boundaryErrors('app/features/user/api/boundaryProbe.ts',
      'export type { WalletRecharge } from \'../../commerce/api/walletRecharge\'\n')).not.toHaveLength(0)
    expect(await boundaryErrors('app/features/commerce/api/boundaryProbe.ts',
      'export type { WalletRechargeStatus } from \'../../user/api/wallet\'\n')).toHaveLength(0)
  })

  it('enforces unidirectional wallet-pay shared kernel and isolates decoration from content-pass', async () => {
    expect(await boundaryErrors('app/features/wallet-pay/model/boundaryProbe.ts',
      'export type { DecorationItem } from \'../../decoration/model/decoration\'\n')).not.toHaveLength(0)
    expect(await boundaryErrors('app/features/wallet-pay/model/boundaryProbe.ts',
      'export type { MyPass } from \'../../content-pass/model/contentPass\'\n')).not.toHaveLength(0)
    expect(await boundaryErrors('app/features/decoration/model/boundaryProbe.ts',
      'export type { MyPass } from \'../../content-pass/model/contentPass\'\n')).not.toHaveLength(0)
    expect(await boundaryErrors('app/features/content-pass/model/boundaryProbe.ts',
      'export type { DecorationItem } from \'../../decoration/model/decoration\'\n')).not.toHaveLength(0)
    expect(await boundaryErrors('app/features/decoration/model/boundaryProbe.ts',
      'export type { WalletPriced } from \'../../wallet-pay/model/walletPrice\'\n')).toHaveLength(0)
    expect(await boundaryErrors('app/features/content-pass/model/boundaryProbe.ts',
      'export type { WalletPriced } from \'../../wallet-pay/model/walletPrice\'\n')).toHaveLength(0)
  })

  it('keeps ui primitives and shared components decoupled from vertical business domains', async () => {
    expect(await boundaryErrors('app/components/ui/BoundaryProbe.vue',
      '<script setup lang="ts">\nimport type { Order } from \'../../features/commerce/model/order\'\nvoid ({} as Order)\n</script>\n<template><div /></template>\n')).not.toHaveLength(0)
    expect(await boundaryErrors('app/components/shared/BoundaryProbe.vue',
      '<script setup lang="ts">\nimport { REPORT_REASONS } from \'../../features/moderation/api/reports\'\nvoid REPORT_REASONS\n</script>\n<template><div /></template>\n')).not.toHaveLength(0)
    expect(await boundaryErrors('app/components/shared/BoundaryProbe.vue',
      '<script setup lang="ts">\nimport { sanitizeRichText } from \'../../features/content/presentation/richTextSanitizer\'\nvoid sanitizeRichText\n</script>\n<template><div /></template>\n')).toHaveLength(0)
  })

  it('enforces camelCase for non-route TypeScript modules and PascalCase for Vue components', async () => {
    expect(await filenameErrors('app/utils/fragmented-mp4-mse.ts', 'export const x = 1\n')).not.toHaveLength(0)
    expect(await filenameErrors('app/features/media/player/fmp4Session.ts', 'export const x = 1\n')).toHaveLength(0)
    expect(await filenameErrors('app/runtime/musicPlayer.client.ts', 'export const x = 1\n')).toHaveLength(0)
    expect(await filenameErrors('app/components/media/showcase-video.vue', '<template><div /></template>\n')).not.toHaveLength(0)
    expect(await filenameErrors('app/components/media/ShowcaseVideoPlayer.vue', '<template><div /></template>\n')).toHaveLength(0)
  })
})
