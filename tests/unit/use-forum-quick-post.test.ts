import { effectScope, ref } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { resetNuxtAppMock, useState } from '#imports'
import { ApiError } from '../../app/services/http'
import { defaultPublicSettings } from '../../app/composables/system/useSiteSettings'
import { useForumQuickPost } from '../../app/composables/forum/useForumQuickPost'
import { canPostToForumBoard } from '../../app/features/forum/model/topicWriting'
import type { ForumBoard, ForumTopicDetail } from '../../app/features/forum/api/forum'

const api = vi.hoisted(() => ({ createForumTopic: vi.fn(), upload: vi.fn() }))
vi.mock('../../app/features/forum/api/forum', () => ({ createForumTopic: api.createForumTopic }))
vi.mock('../../app/composables/ui/useFileUpload', () => ({
  useFileUpload: () => ({ accept: ref('.png'), upload: api.upload })
}))
const session = { sessionKey: ref('A'), isAuthenticated: ref(true), currentUser: ref({ id: '1', role: 'USER' }) }
vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => session }))
const board = (slug: string, postAccess: ForumBoard['postAccess'] = 'SIGNIN') => ({
  id: slug, slug, name: slug, postAccess
}) as ForumBoard
const detail = (status = 'PUBLISHED') => ({ id: '42', title: '测试帖子', status, boardSlug: 'general' }) as ForumTopicDetail
function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((done, fail) => { resolve = done; reject = fail })
  return { promise, resolve, reject }
}
let scope: ReturnType<typeof effectScope>
function setup() {
  const activeBoard = ref<string | null>('general')
  const boards = ref([board('general'), board('other'), board('vip', 'VIP'), board('mods', 'MODERATOR')])
  const form = scope.run(() => useForumQuickPost({ boards, activeBoard, canModerate: () => false }))!
  form.title.value = '测试帖子'
  form.text.value = '第一行 <script>alert(1)</script>\n第二行 & 内容'
  return { form, boards, activeBoard }
}

describe('quick forum publishing', () => {
  it('publishes the selected subject and clears it when the account changes', async () => {
    const { form } = setup()
    form.topicName.value = '月下闲话'
    await form.submit()
    expect(api.createForumTopic.mock.lastCall![0]).toMatchObject({ topic: '月下闲话' })
    form.topicName.value = '另一个话题'
    expect(form.dirty.value).toBe(true)
    session.sessionKey.value = 'B'
    expect(form.topicName.value).toBe('')
    expect(form.dirty.value).toBe(false)
  })
  beforeEach(() => {
    resetNuxtAppMock()
    session.sessionKey.value = 'A'
    session.isAuthenticated.value = true
    session.currentUser.value = { id: '1', role: 'USER' }
    api.createForumTopic.mockReset().mockResolvedValue(detail())
    api.upload.mockReset().mockResolvedValue('/api/v1/media/123/content')
    scope = effectScope()
  })
  afterEach(() => scope.stop())

  it('escapes input into the canonical topic payload and submits only once while pending', async () => {
    const { form } = setup()
    const gate = deferred<ForumTopicDetail>()
    api.createForumTopic.mockReturnValueOnce(gate.promise)
    const saving = form.submit()
    expect(form.submitting.value).toBe(true)
    expect(await form.submit()).toBeNull()
    expect(api.createForumTopic).toHaveBeenCalledTimes(1)
    expect(api.createForumTopic.mock.lastCall![0]).toMatchObject({
      board: 'general', title: '测试帖子', type: 'DISCUSSION', viewAccess: 'PUBLIC', draft: false,
      content: '<p>第一行 &lt;script&gt;alert(1)&lt;/script&gt;<br>第二行 &amp; 内容</p>'
    })
    gate.resolve(detail())
    await saving
    expect(form.result.value?.status).toBe('PUBLISHED')
    expect(form.dirty.value).toBe(false)
  })

  it('preserves the entered data after failure and retries without duplicating a successful post', async () => {
    const { form } = setup()
    const failure = new ApiError(503, '暂时无法发布')
    api.createForumTopic.mockRejectedValueOnce(failure)
    expect(await form.submit()).toBeNull()
    expect(failure.silent).toBe(true)
    expect(form.title.value).toBe('测试帖子')
    expect(form.text.value).toContain('第二行')
    expect(form.error.value).toBeTruthy()
    expect((await form.submit())?.id).toBe('42')
    expect(form.title.value).toBe('')
    expect(api.createForumTopic).toHaveBeenCalledTimes(2)
  })

  it('preserves the chosen destination while editing and follows section changes for an empty form', async () => {
    const { form, activeBoard } = setup()
    activeBoard.value = 'other'
    await flushPromises()
    expect(form.board.value).toBe('general')
    form.title.value = ''
    form.text.value = ''
    activeBoard.value = null
    await flushPromises()
    expect(form.board.value).toBe('')
    activeBoard.value = 'other'
    await flushPromises()
    expect(form.board.value).toBe('other')
  })

  it('blocks empty, oversized and unauthorized submissions before sending', async () => {
    const { form } = setup()
    form.board.value = 'vip'
    expect(await form.submit()).toBeNull()
    expect(form.error.value).toContain('权限')
    form.board.value = 'missing'
    expect(await form.submit()).toBeNull()
    form.board.value = 'general'
    form.title.value = '一'
    expect(await form.submit()).toBeNull()
    form.title.value = '字'.repeat(121)
    expect(await form.submit()).toBeNull()
    form.title.value = '合理标题'
    form.text.value = ' '
    expect(await form.submit()).toBeNull()
    form.text.value = '字'.repeat(5001)
    expect(await form.submit()).toBeNull()
    expect(api.createForumTopic).not.toHaveBeenCalled()
  })

  it('does not submit during an upload and requires failed attachments to be resolved', async () => {
    const { form } = setup()
    const upload = deferred<string>()
    api.upload.mockReturnValueOnce(upload.promise)
    const adding = form.addImages([new File(['image'], 'image.png', { type: 'image/png' })])
    expect(form.uploading.value).toBe(true)
    expect(await form.submit()).toBeNull()
    upload.reject(new Error('上传失败'))
    await adding
    expect(form.images.value[0]?.state).toBe('failed')
    expect(await form.submit()).toBeNull()
    expect(form.error.value).toContain('图片')
    await form.retryImage(form.images.value[0]!.id)
    expect(form.error.value).toBeNull()
    expect(form.images.value[0]?.error).toBeNull()
    expect(form.cover.value).toBe('/api/v1/media/123/content')
    await form.submit()
    expect(api.createForumTopic.mock.lastCall![0]).toMatchObject({ coverImage: '/api/v1/media/123/content' })
    const submitted = new DOMParser().parseFromString(api.createForumTopic.mock.lastCall![0].content, 'text/html')
    expect(submitted.querySelector('img')?.getAttribute('src')).toBe('/api/v1/media/123/content')
    expect(submitted.querySelector('img')?.getAttribute('alt')).toBe('')
  })

  it('enforces the attachment limit and updates the cover after removing an image', async () => {
    const { form } = setup()
    await form.addImages(Array.from({ length: 7 }, (_, n) => new File(['x'], n + '.png')))
    expect(api.upload).not.toHaveBeenCalled()
    api.upload.mockResolvedValueOnce('/api/v1/media/1/content').mockResolvedValueOnce('/api/v1/media/2/content')
    await form.addImages([new File(['x'], 'one.png'), new File(['x'], 'two.png')])
    form.removeImage(form.images.value[0]!.id)
    expect(form.cover.value).toBe('/api/v1/media/2/content')
    expect(form.images.value).toHaveLength(1)
  })

  it('retains the server moderation status without pretending a pending topic is published', async () => {
    const { form } = setup()
    api.createForumTopic.mockResolvedValueOnce(detail('PENDING'))
    await form.submit()
    expect(form.result.value?.status).toBe('PENDING')
    expect(form.dirty.value).toBe(false)
  })

  it('clears account data and ignores old uploads and publish responses after session changes', async () => {
    const { form } = setup()
    const publish = deferred<ForumTopicDetail>()
    api.createForumTopic.mockReturnValueOnce(publish.promise)
    const saving = form.submit()
    const signal = api.createForumTopic.mock.lastCall![1].signal as AbortSignal
    session.sessionKey.value = 'B'
    expect(signal.aborted).toBe(true)
    expect(form.title.value).toBe('')
    publish.resolve(detail())
    expect(await saving).toBeNull()
    expect(form.result.value).toBeNull()
    const upload = deferred<string>()
    api.upload.mockReturnValueOnce(upload.promise)
    const adding = form.addImages([new File(['x'], 'private.png')])
    session.sessionKey.value = 'C'
    upload.resolve('/api/v1/media/1/content')
    await adding
    expect(form.images.value).toEqual([])
    expect(form.cover.value).toBe('')
  })

  it('does not report a completed submission from an unmounted page', async () => {
    const { form } = setup()
    const gate = deferred<ForumTopicDetail>()
    api.createForumTopic.mockReturnValueOnce(gate.promise)
    const saving = form.submit()
    scope.stop()
    gate.resolve(detail())
    expect(await saving).toBeNull()
    expect(form.result.value).toBeNull()
  })

  it('stops queued attachments after the account changes without altering the new draft', async () => {
    const { form } = setup()
    const first = deferred<string>()
    const second = deferred<string>()
    api.upload
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise)
    const adding = form.addImages([
      new File(['x'], 'first.png'),
      new File(['y'], 'second.png'),
      new File(['z'], 'third.png')
    ])
    session.sessionKey.value = 'B'
    form.title.value = '另一个账号的草稿'
    first.resolve('/api/v1/media/1/content')
    second.resolve('/api/v1/media/2/content')
    await adding
    expect(api.upload).toHaveBeenCalledTimes(2)
    expect(form.images.value).toEqual([])
    expect(form.title.value).toBe('另一个账号的草稿')
    expect(form.busy.value).toBe(false)
  })

  it('uploads up to 2 attachments concurrently, preserves selection and cover order, and retains partial successes', async () => {
    const { form } = setup()
    const gates = [deferred<string>(), deferred<string>(), deferred<string>(), deferred<string>()]
    let active = 0
    let peak = 0
    api.upload.mockImplementation(async () => {
      const gate = gates.shift()!
      active += 1
      peak = Math.max(peak, active)
      try {
        return await gate.promise
      } finally {
        active -= 1
      }
    })

    const [g1, g2, g3, g4] = gates
    const adding = form.addImages([
      new File(['1'], '1.png'),
      new File(['2'], '2.png'),
      new File(['3'], 'bad.png'),
      new File(['4'], '4.png')
    ])

    expect(api.upload).toHaveBeenCalledTimes(2)
    expect(active).toBe(2)

    // Second finishes before first
    g2!.resolve('/api/v1/media/2/content')
    await flushPromises()
    expect(api.upload).toHaveBeenCalledTimes(3)

    // Third fails, first finishes
    g3!.reject(new Error('上传失败'))
    g1!.resolve('/api/v1/media/1/content')
    await flushPromises()
    expect(api.upload).toHaveBeenCalledTimes(4)

    g4!.resolve('/api/v1/media/4/content')
    await adding

    expect(peak).toBe(2)
    expect(form.images.value.map(item => ({ name: item.name, state: item.state, url: item.url }))).toEqual([
      { name: '1.png', state: 'ready', url: '/api/v1/media/1/content' },
      { name: '2.png', state: 'ready', url: '/api/v1/media/2/content' },
      { name: 'bad.png', state: 'failed', url: '' },
      { name: '4.png', state: 'ready', url: '/api/v1/media/4/content' }
    ])
    expect(form.cover.value).toBe('/api/v1/media/1/content')
  })

  it('does not submit or upload without an authenticated session', async () => {
    const { form } = setup()
    session.isAuthenticated.value = false
    await form.addImages([new File(['x'], 'image.png')])
    expect(await form.submit()).toBeNull()
    expect(api.upload).not.toHaveBeenCalled()
    expect(api.createForumTopic).not.toHaveBeenCalled()
    expect(form.dirty.value).toBe(false)
  })

  it('blocks regular users when community new threads are closed while allowing board moderators', async () => {
    const settings = defaultPublicSettings()
    settings.community.allowNewThreads = false
    useState('site-settings', defaultPublicSettings).value = settings

    const { form } = setup()
    expect(form.postingRestrictionReason.value).toContain('暂停发布新帖')
    expect(await form.submit()).toBeNull()
    expect(api.createForumTopic).not.toHaveBeenCalled()

    const modForm = scope.run(() => useForumQuickPost({
      boards: ref([board('general')]),
      activeBoard: ref('general'),
      canModerate: () => true
    }))!
    modForm.title.value = '版主通知'
    modForm.text.value = '正常发布'
    expect(modForm.postingRestrictionReason.value).toBeNull()
    await modForm.submit()
    expect(api.createForumTopic).toHaveBeenCalledTimes(1)

    useState('site-settings', defaultPublicSettings).value = defaultPublicSettings()
  })
})

describe('forum posting gate hints', () => {
  it('distinguishes VIP access from board moderation and site-wide administration', () => {
    expect(canPostToForumBoard(board('vip', 'VIP'), 'USER', true)).toBe(false)
    expect(canPostToForumBoard(board('vip', 'VIP'), 'VIP', false)).toBe(true)
    expect(canPostToForumBoard(board('mod', 'MODERATOR'), 'USER', true)).toBe(true)
    expect(canPostToForumBoard(board('mod', 'MODERATOR'), 'VIP', false)).toBe(false)
    expect(canPostToForumBoard(board('mod', 'MODERATOR'), 'EDITOR', false)).toBe(true)
  })
})
