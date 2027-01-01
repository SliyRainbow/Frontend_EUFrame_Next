import { nextTick, ref } from 'vue'
import { useSafeImageState } from '../../../app/composables/ui/useSafeImageState'

describe('useSafeImageState', () => {
  it('sanitizes valid and unsafe image URLs', () => {
    const valid = useSafeImageState('https://cdn.example.com/cover.jpg')
    expect(valid.url.value).toBe('https://cdn.example.com/cover.jpg')
    expect(valid.hasImage.value).toBe(true)
    expect(valid.failed.value).toBe(false)

    const relative = useSafeImageState('  /covers/gallery-1.webp  ')
    expect(relative.url.value).toBe('/covers/gallery-1.webp')
    expect(relative.hasImage.value).toBe(true)

    const upgradedLegacyAvatar = useSafeImageState('http://q.qlogo.cn/g?b=qq&nk=1')
    expect(upgradedLegacyAvatar.url.value).toBe('https://q.qlogo.cn/g?b=qq&nk=1')
    expect(upgradedLegacyAvatar.hasImage.value).toBe(true)

    const unsafeScript = useSafeImageState('javascript:alert(1)')
    expect(unsafeScript.url.value).toBe('')
    expect(unsafeScript.hasImage.value).toBe(false)

    const unsafeHttp = useSafeImageState('http://untrusted.example.com/cover.jpg')
    expect(unsafeHttp.url.value).toBe('')
    expect(unsafeHttp.hasImage.value).toBe(false)

    const missing = useSafeImageState(null)
    expect(missing.url.value).toBe('')
    expect(missing.hasImage.value).toBe(false)
  })

  it('switches to fallback on error and resets automatically when the source ref changes', async () => {
    const source = ref<string | null | undefined>('/covers/first.jpg')
    const { url, failed, hasImage, onError } = useSafeImageState(source)

    expect(url.value).toBe('/covers/first.jpg')
    expect(hasImage.value).toBe(true)
    expect(failed.value).toBe(false)

    onError()
    expect(failed.value).toBe(true)
    expect(hasImage.value).toBe(false)

    source.value = '/covers/second.jpg'
    await nextTick()

    expect(url.value).toBe('/covers/second.jpg')
    expect(failed.value).toBe(false)
    expect(hasImage.value).toBe(true)
  })

  it('supports getter sources and resets failure when switching through an empty or unsafe URL', async () => {
    const props = ref<{ coverUrl?: string | null }>({ coverUrl: 'https://cdn.example.com/a.png' })
    const { url, failed, hasImage, onError } = useSafeImageState(() => props.value.coverUrl)

    onError()
    expect(failed.value).toBe(true)
    expect(hasImage.value).toBe(false)

    props.value = { coverUrl: 'javascript:void(0)' }
    await nextTick()
    expect(url.value).toBe('')
    expect(failed.value).toBe(false)
    expect(hasImage.value).toBe(false)

    props.value = { coverUrl: 'https://cdn.example.com/a.png' }
    await nextTick()
    expect(url.value).toBe('https://cdn.example.com/a.png')
    expect(failed.value).toBe(false)
    expect(hasImage.value).toBe(true)
  })
})
