describe('app/utils/gsap lazy loader', () => {
  afterEach(() => {
    vi.doUnmock('gsap')
  })

  it('deduplicates concurrent in-flight imports and caches the resolved instance', async () => {
    vi.resetModules()
    const gsapInstance = { to: vi.fn(), fromTo: vi.fn(), set: vi.fn(), killTweensOf: vi.fn() }
    let resolveGsap!: (mod: { gsap: typeof gsapInstance }) => void
    const gsapFactory = vi.fn(() => new Promise<{ gsap: typeof gsapInstance }>((resolve) => {
      resolveGsap = resolve
    }))
    vi.doMock('gsap', gsapFactory)

    const { getLoadedGsap, loadGsap } = await import('../../app/utils/gsap')
    expect(getLoadedGsap()).toBeNull()

    const first = loadGsap()
    const second = loadGsap()
    expect(first).toBe(second)
    await vi.waitFor(() => expect(gsapFactory).toHaveBeenCalledTimes(1))

    resolveGsap({ gsap: gsapInstance })
    const [resolvedFirst, resolvedSecond] = await Promise.all([first, second])
    expect(resolvedFirst).toBe(gsapInstance)
    expect(resolvedSecond).toBe(gsapInstance)
    expect(getLoadedGsap()).toBe(gsapInstance)

    const third = await loadGsap()
    expect(third).toBe(gsapInstance)
    expect(gsapFactory).toHaveBeenCalledTimes(1)
  })

  it('clears the in-flight promise on failure so subsequent calls can retry', async () => {
    vi.resetModules()
    const gsapInstance = { to: vi.fn(), fromTo: vi.fn(), set: vi.fn(), killTweensOf: vi.fn() }
    let attempts = 0
    const gsapFactory = vi.fn(() => {
      attempts += 1
      if (attempts === 1) {
        return Promise.reject(new Error('chunk load failed'))
      }
      return Promise.resolve({ gsap: gsapInstance })
    })
    vi.doMock('gsap', gsapFactory)

    const { getLoadedGsap, loadGsap } = await import('../../app/utils/gsap')

    await expect(loadGsap()).rejects.toThrow()
    expect(getLoadedGsap()).toBeNull()
    expect(gsapFactory).toHaveBeenCalledTimes(1)

    const retried = await loadGsap()
    expect(retried).toBe(gsapInstance)
    expect(getLoadedGsap()).toBe(gsapInstance)
    expect(gsapFactory).toHaveBeenCalledTimes(2)
  })
})
