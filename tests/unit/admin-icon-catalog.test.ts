import lucideIcons from '@iconify-json/lucide/icons.json'
import { ADMIN_ICON_CATALOG, ADMIN_ICON_CATEGORIES } from '../../app/config/adminIconCatalog'

describe('ADMIN_ICON_CATALOG', () => {
  it('uses unique Lucide icon names that exist in @iconify-json/lucide and satisfy backend regex constraint', () => {
    expect(ADMIN_ICON_CATALOG.length).toBeGreaterThanOrEqual(60)
    const availableIcons = new Set(Object.keys(lucideIcons.icons))
    const aliases = new Set(Object.keys((lucideIcons as { aliases?: Record<string, unknown> }).aliases ?? {}))
    const seen = new Set<string>()
    const validCategories = new Set(ADMIN_ICON_CATEGORIES)

    for (const entry of ADMIN_ICON_CATALOG) {
      expect(entry.name).toMatch(/^i-lucide-[a-z0-9-]+$/)
      expect(seen.has(entry.name), `Duplicate icon ${entry.name}`).toBe(false)
      seen.add(entry.name)

      const rawName = entry.name.replace(/^i-lucide-/, '')
      expect(availableIcons.has(rawName) || aliases.has(rawName), `Missing Lucide icon ${entry.name}`).toBe(true)
      expect(validCategories.has(entry.category)).toBe(true)
      expect(entry.labelZh.trim().length).toBeGreaterThan(0)
      expect(entry.labelEn.trim().length).toBeGreaterThan(0)
    }
  })
})
