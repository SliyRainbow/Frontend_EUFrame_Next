import { computed, nextTick } from 'vue'
import { useSafeImageSet } from '../../../app/composables/ui/useSafeImageSet'

describe('useSafeImageSet', () => {
  it('sanitizes valid and unsafe image URLs', () => {
    const images = useSafeImageSet()

    expect(images.resolve('https://cdn.example.com/cover.jpg')).toBe('https://cdn.example.com/cover.jpg')
    expect(images.has('https://cdn.example.com/cover.jpg')).toBe(true)

    expect(images.resolve('  /covers/gallery-1.webp  ')).toBe('/covers/gallery-1.webp')
    expect(images.has('  /covers/gallery-1.webp  ')).toBe(true)

    expect(images.resolve('http://q.qlogo.cn/g?b=qq&nk=1')).toBe('https://q.qlogo.cn/g?b=qq&nk=1')
    expect(images.has('http://q.qlogo.cn/g?b=qq&nk=1')).toBe(true)

    expect(images.resolve('javascript:alert(1)')).toBe('')
    expect(images.has('javascript:alert(1)')).toBe(false)

    expect(images.resolve('http://untrusted.example.com/cover.jpg')).toBe('')
    expect(images.has('http://untrusted.example.com/cover.jpg')).toBe(false)

    expect(images.resolve('')).toBe('')
    expect(images.resolve(null)).toBe('')
    expect(images.resolve(undefined)).toBe('')
    expect(images.has(null)).toBe(false)
    expect(images.has(undefined)).toBe(false)
  })

  it('tracks failed URLs independently and triggers reactive updates', async () => {
    const images = useSafeImageSet()
    const firstUrl = 'https://cdn.example.com/first.jpg'
    const secondUrl = 'https://cdn.example.com/second.jpg'

    const hasFirst = computed(() => images.has(firstUrl))
    const resolvedFirst = computed(() => images.resolve(firstUrl))
    const hasSecond = computed(() => images.has(secondUrl))

    expect(hasFirst.value).toBe(true)
    expect(resolvedFirst.value).toBe(firstUrl)
    expect(hasSecond.value).toBe(true)

    images.markFailed(firstUrl)
    await nextTick()

    expect(hasFirst.value).toBe(false)
    expect(resolvedFirst.value).toBe('')
    expect(hasSecond.value).toBe(true)
    expect(images.resolve(secondUrl)).toBe(secondUrl)
  })

  it('ignores empty, whitespace, nullish, and unsafe inputs in markFailed', () => {
    const images = useSafeImageSet()
    const validUrl = '/covers/valid.jpg'

    images.markFailed('')
    images.markFailed('   ')
    images.markFailed(null)
    images.markFailed(undefined)
    images.markFailed('javascript:void(0)')

    expect(images.has(validUrl)).toBe(true)
    expect(images.resolve(validUrl)).toBe(validUrl)
  })

  it('clears failed URLs and restores reactivity', async () => {
    const images = useSafeImageSet()
    const firstUrl = '/covers/one.jpg'
    const secondUrl = '/covers/two.jpg'

    const hasFirst = computed(() => images.has(firstUrl))
    const hasSecond = computed(() => images.has(secondUrl))

    // Calling clear on an empty set is a safe no-op.
    images.clear()
    expect(hasFirst.value).toBe(true)

    images.markFailed(firstUrl)
    images.markFailed(secondUrl)
    await nextTick()

    expect(hasFirst.value).toBe(false)
    expect(hasSecond.value).toBe(false)

    images.clear()
    await nextTick()

    expect(hasFirst.value).toBe(true)
    expect(hasSecond.value).toBe(true)
    expect(images.resolve(firstUrl)).toBe(firstUrl)
    expect(images.resolve(secondUrl)).toBe(secondUrl)
  })
})
