import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

function readAppFile(relativePath: string): string {
  return readFileSync(resolve(process.cwd(), relativePath), 'utf8')
}

describe('admin review lazy-loaded editors and game inspector', () => {
  it('keeps type-specific media editors out of static imports in ReviewModeratorEditor.vue', () => {
    const source = readAppFile('app/components/admin/review/ReviewModeratorEditor.vue')

    for (const { component, guard } of [
      { component: 'ModeratorGalleryEditor.vue', guard: 'v-else-if="detail.type === \'GALLERY\'"' },
      { component: 'ModeratorGameEditor.vue', guard: 'v-else-if="detail.type === \'GAME\'"' },
      { component: 'ModeratorMusicEditor.vue', guard: 'v-else-if="detail.type === \'MUSIC\'"' },
      { component: 'ModeratorVideoEditor.vue', guard: 'v-if="detail.type === \'VIDEO\'"' }
    ]) {
      const tagName = component.replace(/\.vue$/, '')
      expect(source, component).not.toMatch(new RegExp(`^\\s*import\\s+[^\\n]*${component.replace('.', '\\.')}`, 'm'))
      expect(source, component).toContain(`defineAsyncComponent(() => import('./editor/${component}'))`)
      expect(source, component).toMatch(new RegExp(`<${tagName}\\b[^>]*${guard.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`))
    }
  })

  it('keeps InspectorGameDeliverables out of static imports in ReviewInspector.vue', () => {
    const source = readAppFile('app/components/admin/review/ReviewInspector.vue')

    expect(source).not.toMatch(/^\s*import\s+[^\n]*InspectorGameDeliverables\.vue/m)
    expect(source).toContain('defineAsyncComponent(() => import(\'./inspector/InspectorGameDeliverables.vue\'))')
    expect(source).toMatch(/<InspectorGameDeliverables\b[^>]*\bv-if="article\.content\.kind === 'GAME' && gameDeliverableInfo\.hasAny"/)
  })
})
