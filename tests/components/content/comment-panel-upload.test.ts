import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { resetNuxtImportMocks } from '#imports'
import CommentPanel from '../../../app/components/content/detail/CommentPanel.vue'
import { useAuthSession } from '../../../app/composables/auth/useAuthSession'

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const uploader = vi.hoisted(() => ({ upload: vi.fn() }))
vi.mock('../../../app/composables/ui/useFileUpload', () => ({
  useFileUpload: () => ({
    uploading: ref(false),
    upload: uploader.upload,
    accept: ref('image/*')
  })
}))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    MentionPicker: { props: ['open'], template: '<div />' }
  }
}

function makeImage(name: string): File {
  return new File(['x'], name, { type: 'image/png' })
}

describe('CommentPanel concurrent image batch uploads', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    uploader.upload.mockReset()
    for (const spy of Object.values(feedback)) spy.mockClear()
    const session = useAuthSession() as unknown as {
      authToken: { value: string | null }
      currentUser: { value: unknown }
    }
    session.authToken.value = 'test-token'
    session.currentUser.value = { id: 'me', nickname: '我', username: 'me' }
  })

  it('uploads up to 2 comment images concurrently, preserves selection order, and keeps partial successes', async () => {
    const resolves: Array<(url: string) => void> = []
    const rejects: Array<(err: Error) => void> = []
    let active = 0
    let peak = 0
    uploader.upload.mockImplementation(() => {
      active += 1
      peak = Math.max(peak, active)
      return new Promise<string>((resolve, reject) => {
        resolves.push((url) => { active -= 1; resolve(url) })
        rejects.push((err) => { active -= 1; reject(err) })
      })
    })

    const onSubmitComment = vi.fn(async () => ({ ok: true as const }))
    const wrapper = mount(CommentPanel, {
      global,
      props: { comments: [], allowCreation: true, multiline: true, onSubmitComment }
    })

    const input = wrapper.get('input[type="file"]')
    Object.defineProperty(input.element, 'files', {
      value: [makeImage('1.png'), makeImage('2.png'), makeImage('bad.png'), makeImage('4.png')],
      configurable: true
    })
    await input.trigger('change')

    expect(uploader.upload).toHaveBeenCalledTimes(2)
    expect(active).toBe(2)

    // Second finishes before first
    resolves[1]!('/api/v1/media/2/content')
    await flushPromises()
    expect(uploader.upload).toHaveBeenCalledTimes(3)

    // Third fails, first finishes
    rejects[2]!(new Error('格式不支持'))
    resolves[0]!('/api/v1/media/1/content')
    await flushPromises()
    expect(uploader.upload).toHaveBeenCalledTimes(4)

    resolves[3]!('/api/v1/media/4/content')
    await flushPromises()

    expect(peak).toBe(2)
    expect(feedback.error).toHaveBeenCalledTimes(1)

    const imgs = wrapper.findAll('[data-testid="comment-attachments"] img').map(img => img.attributes('src'))
    expect(imgs).toEqual([
      '/api/v1/media/1/content',
      '/api/v1/media/2/content',
      '/api/v1/media/4/content'
    ])
  })
})
