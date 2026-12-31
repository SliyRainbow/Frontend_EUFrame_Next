import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { dirname, normalize, relative, resolve } from 'node:path'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import {
  MATERIAL_WEB_GROUP_TAGS,
  createMaterialWebLoader,
  registerMaterialWebLoader,
  resolveMaterialGroupsForPath,
  type MaterialWebGroupKey,
  type MaterialWebGroupLoaders
} from '../../app/runtime/materialWebLoader.client'
import { useMaterialWebGroups } from '../../app/composables/ui/useMaterialWebGroups'

const APP_ROOT = resolve(process.cwd(), 'app')

const LAZY_TAG_TO_GROUP = new Map<string, MaterialWebGroupKey>(
  (Object.entries(MATERIAL_WEB_GROUP_TAGS) as [MaterialWebGroupKey, readonly string[]][])
    .flatMap(([group, tags]) => tags.map(tag => [tag, group] as const))
)

function walkVueFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = resolve(dir, entry.name)
    if (entry.isDirectory()) walkVueFiles(fullPath, out)
    else if (entry.name.endsWith('.vue')) out.push(fullPath)
  }
  return out
}

function extractLazyGroupsFromVue(source: string): MaterialWebGroupKey[] {
  const groups = new Set<MaterialWebGroupKey>()
  for (const match of source.matchAll(/<(md-[a-z-]+)(?=[\s/>])/g)) {
    const group = LAZY_TAG_TO_GROUP.get(match[1]!)
    if (group) groups.add(group)
  }
  for (const match of source.matchAll(/:is="([^"]+)"/g)) {
    for (const tagMatch of match[1]!.matchAll(/md-[a-z-]+/g)) {
      const group = LAZY_TAG_TO_GROUP.get(tagMatch[0])
      if (group) groups.add(group)
    }
  }
  return [...groups].sort()
}

function extractRegisteredGroupsFromVue(source: string): MaterialWebGroupKey[] {
  const groups = new Set<MaterialWebGroupKey>()
  for (const match of source.matchAll(/useMaterialWebGroups\s*\(\s*\[([\s\S]*?)\]/g)) {
    for (const keyMatch of match[1]!.matchAll(/['"]([a-z-]+)['"]/g)) {
      const key = keyMatch[1] as MaterialWebGroupKey
      if (key in MATERIAL_WEB_GROUP_TAGS) groups.add(key)
    }
  }
  return [...groups]
}

function extractVueImports(filePath: string, source: string): string[] {
  const deps = new Set<string>()
  const dir = dirname(filePath)
  for (const match of source.matchAll(/import\s+(?:[\w*{}\s,]+\s+from\s+)?['"]([^'"]+\.vue)['"]/g)) {
    const target = normalize(resolve(dir, match[1]!))
    if (existsSync(target)) deps.add(target)
  }
  for (const match of source.matchAll(/import\(\s*['"]([^'"]+\.vue)['"]\s*\)/g)) {
    const target = normalize(resolve(dir, match[1]!))
    if (existsSync(target)) deps.add(target)
  }
  return [...deps]
}

function pageFileToRoutePath(filePath: string): string {
  const pagesDir = resolve(APP_ROOT, 'pages')
  const rel = relative(pagesDir, filePath).replaceAll('\\', '/').replace(/\.vue$/, '')
  const segments = rel
    .split('/')
    .filter((segment, index, all) => !(segment === 'index' && index === all.length - 1))
    .map(segment => segment.replace(/^\[([^\]]+)\]$/, 'sample'))
  return segments.length === 0 ? '/' : `/${segments.join('/')}`
}

function stubLoaders() {
  const calls: Record<MaterialWebGroupKey, number> = {
    'outlined-button': 0,
    'outlined-text-field': 0,
    'select': 0,
    'menu': 0,
    'chips': 0,
    'checkbox': 0,
    'switch': 0,
    'radio': 0,
    'tabs': 0,
    'list': 0,
    'progress': 0,
    'slider': 0,
    'divider': 0
  }
  const loaders = Object.fromEntries(
    (Object.keys(MATERIAL_WEB_GROUP_TAGS) as MaterialWebGroupKey[]).map(group => [
      group,
      vi.fn(async () => { calls[group]++ })
    ])
  ) as unknown as MaterialWebGroupLoaders
  return { calls, loaders }
}

describe('materialWebLoader', () => {
  afterEach(() => {
    registerMaterialWebLoader(null)
  })

  it('keeps public browsing routes free of lazy Material Web chunks', () => {
    for (const path of ['/', '/video', '/video/123', '/gallery', '/games', '/literature', '/auth/qq/complete', '/user/42']) {
      expect(resolveMaterialGroupsForPath(path)).toEqual([])
    }
  })

  it('preloads matching route families for form and workspace routes', () => {
    expect(resolveMaterialGroupsForPath('/account/addresses')).toContain('outlined-text-field')
    expect(resolveMaterialGroupsForPath('/account/addresses')).toContain('checkbox')
    expect(resolveMaterialGroupsForPath('/admin/users')).toContain('divider')
    expect(resolveMaterialGroupsForPath('/admin/users')).toContain('select')
    expect(resolveMaterialGroupsForPath('/admin/users')).toContain('slider')
    expect(resolveMaterialGroupsForPath('/market/cart')).toContain('checkbox')
    expect(resolveMaterialGroupsForPath('/music/99')).toEqual(['slider', 'list', 'progress', 'outlined-button'])
    expect(resolveMaterialGroupsForPath('/search')).toEqual(['chips', 'list', 'progress'])
    expect(resolveMaterialGroupsForPath('/docs')).toEqual(['outlined-button'])
    expect(resolveMaterialGroupsForPath('/docs/reference')).toEqual(['outlined-button'])
    expect(resolveMaterialGroupsForPath('/oauth/authorize')).toEqual(['outlined-button'])
  })

  it('scans DOM subtrees, deduplicates concurrent loads and shrinks remaining tags', async () => {
    const { calls, loaders } = stubLoaders()
    const loader = createMaterialWebLoader({ loaders, isDefined: () => false })

    const container = document.createElement('div')
    container.innerHTML = '<md-outlined-text-field></md-outlined-text-field><md-outlined-text-field></md-outlined-text-field><md-switch></md-switch>'

    await Promise.all([loader.scanNode(container), loader.scanNode(container)])

    expect(calls['outlined-text-field']).toBe(1)
    expect(calls.switch).toBe(1)
    expect(calls.slider).toBe(0)
    expect(loader.remainingTags()).not.toContain('md-outlined-text-field')
    expect(loader.remainingTags()).not.toContain('md-switch')
    expect(loader.remainingTags()).toContain('md-slider')
  })

  it('retries cleanly when a dynamic group load fails transiently', async () => {
    const { loaders } = stubLoaders()
    const onError = vi.fn()
    let attempt = 0
    loaders.slider = vi.fn(async () => {
      attempt++
      if (attempt === 1) throw new Error('network error')
    })

    const loader = createMaterialWebLoader({ loaders, isDefined: () => false, onError })
    await loader.ensureGroups(['slider'])
    expect(onError).toHaveBeenCalledOnce()
    expect(loader.remainingTags()).toContain('md-slider')

    await loader.ensureGroups(['slider'])
    expect(attempt).toBe(2)
    expect(loader.remainingTags()).not.toContain('md-slider')
  })

  it('observes dynamically inserted md-* elements and loads their chunks automatically', async () => {
    const { calls, loaders } = stubLoaders()
    const loader = createMaterialWebLoader({ loaders, isDefined: () => false })
    const host = document.createElement('div')
    document.body.appendChild(host)
    const stop = loader.observe(host)

    try {
      const dialog = document.createElement('div')
      dialog.innerHTML = '<md-outlined-select><md-select-option></md-select-option></md-outlined-select>'
      host.appendChild(dialog)
      await Promise.resolve()
      await Promise.resolve()
      expect(calls.select).toBe(1)
    } finally {
      stop()
      host.remove()
    }
  })

  it('deduplicates useMaterialWebGroups calls and respects conditional active gating', async () => {
    const { calls, loaders } = stubLoaders()
    const loader = createMaterialWebLoader({ loaders, isDefined: () => false })
    registerMaterialWebLoader(loader)

    const open = ref(false)
    const OverlayHost = defineComponent({
      setup() {
        useMaterialWebGroups(['progress', 'slider'], open)
        return () => h('div')
      }
    })
    const ImmediateHost = defineComponent({
      setup() {
        useMaterialWebGroups(['chips', 'chips'])
        return () => h('div')
      }
    })

    mount(OverlayHost)
    await nextTick()
    expect(calls.progress).toBe(0)
    expect(calls.slider).toBe(0)

    open.value = true
    await nextTick()
    await Promise.resolve()
    expect(calls.progress).toBe(1)
    expect(calls.slider).toBe(1)

    // Reopening or mounting another component with overlapping groups deduplicates cleanly.
    open.value = false
    await nextTick()
    open.value = true
    await nextTick()
    await Promise.resolve()
    expect(calls.progress).toBe(1)
    expect(calls.slider).toBe(1)

    mount(ImmediateHost)
    mount(ImmediateHost)
    await Promise.resolve()
    expect(calls.chips).toBe(1)
  })

  it('flushes buffered useMaterialWebGroups requests when the loader registers', async () => {
    const { calls, loaders } = stubLoaders()
    const EarlyHost = defineComponent({
      setup() {
        useMaterialWebGroups(['list'])
        return () => h('div')
      }
    })

    mount(EarlyHost)
    const loader = createMaterialWebLoader({ loaders, isDefined: () => false })
    registerMaterialWebLoader(loader)
    await Promise.resolve()
    await Promise.resolve()

    expect(calls.list).toBe(1)
  })

  it('does not attach a document.body MutationObserver or page:finish DOM scan in materialWeb.client.ts', () => {
    const pluginSource = readFileSync(resolve(APP_ROOT, 'plugins/materialWeb.client.ts'), 'utf8')
    expect(pluginSource).not.toMatch(/\.observe\s*\(/)
    expect(pluginSource).not.toMatch(/\bMutationObserver\b/)
    expect(pluginSource).not.toMatch(/\.scanNode\s*\(/)
    expect(pluginSource).not.toMatch(/page:finish/)
    expect(pluginSource).toMatch(/router\.beforeResolve/)
    expect(pluginSource).toMatch(/registerMaterialWebLoader\s*\(/)
  })

  it('covers every lazy md-* tag across app/**/*.vue via route preload rules or useMaterialWebGroups', () => {
    const vueFiles = walkVueFiles(APP_ROOT).sort()
    const directLazy = new Map<string, MaterialWebGroupKey[]>()
    const registered = new Map<string, MaterialWebGroupKey[]>()
    const imports = new Map<string, string[]>()

    for (const file of vueFiles) {
      const source = readFileSync(file, 'utf8')
      directLazy.set(file, extractLazyGroupsFromVue(source))
      registered.set(file, extractRegisteredGroupsFromVue(source))
      imports.set(file, extractVueImports(file, source))
    }

    const pagesDir = resolve(APP_ROOT, 'pages')
    const layoutsDir = resolve(APP_ROOT, 'layouts')
    const appVue = resolve(APP_ROOT, 'app.vue')
    const entryPoints = vueFiles.filter(
      file => file.startsWith(pagesDir) || file.startsWith(layoutsDir) || file === appVue
    )

    const visitedFiles = new Set<string>()
    const uncovered: string[] = []

    function walk(file: string, covered: ReadonlySet<MaterialWebGroupKey>, chain: string[]) {
      visitedFiles.add(file)
      const nextCovered = new Set(covered)
      for (const group of registered.get(file) ?? []) {
        nextCovered.add(group)
      }

      const missing = (directLazy.get(file) ?? []).filter(group => !nextCovered.has(group))
      if (missing.length > 0) {
        const relChain = [...chain, file].map(p => relative(APP_ROOT, p).replaceAll('\\', '/')).join(' -> ')
        uncovered.push(`${relChain} missing [${missing.join(', ')}]`)
      }

      for (const dep of imports.get(file) ?? []) {
        if (chain.includes(dep)) continue
        walk(dep, nextCovered, [...chain, file])
      }
    }

    for (const entry of entryPoints) {
      const initialCovered = new Set<MaterialWebGroupKey>(
        entry.startsWith(pagesDir) ? resolveMaterialGroupsForPath(pageFileToRoutePath(entry)) : []
      )
      walk(entry, initialCovered, [])
    }

    // Any standalone/unreferenced component with lazy md-* tags must self-register via useMaterialWebGroups.
    for (const file of vueFiles) {
      if (visitedFiles.has(file)) continue
      const selfCovered = new Set(registered.get(file) ?? [])
      const missing = (directLazy.get(file) ?? []).filter(group => !selfCovered.has(group))
      if (missing.length > 0) {
        const rel = relative(APP_ROOT, file).replaceAll('\\', '/')
        uncovered.push(`${rel} (unreferenced) missing [${missing.join(', ')}]`)
      }
    }

    expect(uncovered).toEqual([])
  })
})
