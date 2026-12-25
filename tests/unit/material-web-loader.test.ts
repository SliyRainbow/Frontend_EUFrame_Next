import {
  MATERIAL_WEB_GROUP_TAGS,
  createMaterialWebLoader,
  resolveMaterialGroupsForPath,
  type MaterialWebGroupKey,
  type MaterialWebGroupLoaders
} from '../../app/runtime/materialWebLoader.client'

function stubLoaders() {
  const calls: Record<MaterialWebGroupKey, number> = {
    'outlined-button': 0,
    'outlined-text-field': 0,
    select: 0,
    menu: 0,
    chips: 0,
    checkbox: 0,
    switch: 0,
    radio: 0,
    tabs: 0,
    list: 0,
    progress: 0,
    slider: 0,
    divider: 0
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
  it('keeps public browsing routes free of lazy Material Web chunks', () => {
    for (const path of ['/', '/video', '/video/123', '/gallery', '/games', '/literature', '/docs', '/auth/qq/complete', '/user/42']) {
      expect(resolveMaterialGroupsForPath(path)).toEqual([])
    }
  })

  it('preloads matching route families for form and workspace routes', () => {
    expect(resolveMaterialGroupsForPath('/account/addresses')).toContain('outlined-text-field')
    expect(resolveMaterialGroupsForPath('/account/addresses')).toContain('checkbox')
    expect(resolveMaterialGroupsForPath('/admin/users')).toContain('divider')
    expect(resolveMaterialGroupsForPath('/admin/users')).toContain('select')
    expect(resolveMaterialGroupsForPath('/music/99')).toEqual(['slider', 'progress', 'outlined-button'])
    expect(resolveMaterialGroupsForPath('/search')).toEqual(['chips', 'list', 'progress'])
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
})
