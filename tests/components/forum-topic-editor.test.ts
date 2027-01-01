import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { nextTick, ref } from 'vue'
import { navigateTo, resetNuxtImportMocks } from '#imports'
import ForumTopicEditor from '../../app/components/forum/ForumTopicEditor.vue'
import UnsavedChangesGuard from '../../app/components/ui/UnsavedChangesGuard.vue'
import { useForumQuickPostHandoff } from '../../app/composables/forum/useForumQuickPostHandoff'
import type { ForumTopicDetail } from '../../app/features/forum/api/forum'

const api = vi.hoisted(() => ({ createForumTopic: vi.fn(), fetchForumTopic: vi.fn(), publishForumTopic: vi.fn(), updateForumTopic: vi.fn() }))
const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
const boardsApi = vi.hoisted(() => ({ load: vi.fn<() => Promise<void>>(async () => {}) }))
const uploadApi = vi.hoisted(() => ({ upload: vi.fn<(file: File) => Promise<string>>() }))
vi.mock('../../app/features/forum/api/forum', () => api)
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))
const session = { sessionKey: ref('A'), isAuthenticated: ref(true) }
vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => session }))
vi.mock('../../app/composables/forum/useForumBoards', () => ({ useForumBoards: () => ({
  boards: ref([{ slug: 'general', name: 'General' }, { slug: 'water', name: 'Water' }]), load: boardsApi.load
}) }))
vi.mock('../../app/composables/ui/useFileUpload', () => ({ useFileUpload: () => ({ uploading: ref(false), accept: ref('.png'), upload: uploadApi.upload }) }))
vi.mock('../../app/composables/system/useUploadPolicy', () => ({ useUploadPolicy: () => ({ hint: () => '' }) }))

function detail(title: string): ForumTopicDetail {
  return { id: '1', title, status: 'DRAFT', type: 'DISCUSSION', boardSlug: 'general', contentHtml: '<p>Private draft body</p>',
    coverImage: '', viewAccess: 'PUBLIC', labels: [], poll: null } as ForumTopicDetail
}
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => { resolve = done })
  return { promise, resolve }
}
let wrapper: VueWrapper
function setup(topicId?: string, extraProps: { initialBoard?: string, initialPoll?: boolean } = {}) {
  wrapper = mount(ForumTopicEditor, { props: { topicId, ...extraProps }, global: { stubs: {
    UIcon: true,
    UMdSelect: { name: 'UMdSelect', props: ['modelValue', 'testId'], emits: ['update:modelValue'], template: '<div :data-testid="testId" :data-value="modelValue" />' },
    ForumSubjectPicker: {
      props: ['modelValue'],
      emits: ['update:modelValue'],
      template: '<input data-testid="editor-subject" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />'
    },
    ClientOnly: { template: '<slot />' },
    ContentRichTextEditor: { props: ['modelValue'], emits: ['update:modelValue'],
      template: '<textarea data-testid="body" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />' }
  } } })
}
async function fill() {
  await wrapper.get('[data-testid="editor-title"]').setValue('New topic')
  await wrapper.get('[data-testid="body"]').setValue('<p>New body</p>')
}

describe('forum editor request ownership', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    useForumQuickPostHandoff().clear()
    session.sessionKey.value = 'A'
    session.isAuthenticated.value = true
    Object.values(api).forEach(mock => mock.mockReset())
    Object.values(feedback).forEach(mock => mock.mockReset())
    boardsApi.load.mockReset().mockResolvedValue(undefined)
    uploadApi.upload.mockReset()
  })
  afterEach(() => wrapper?.unmount())

  it('clears the old account draft immediately and rejects its late read', async () => {
    const first = deferred<ForumTopicDetail>()
    const second = deferred<ForumTopicDetail>()
    api.fetchForumTopic.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
    setup('1')
    await flushPromises()
    session.sessionKey.value = 'B'
    await flushPromises()
    first.resolve(detail('Private account A'))
    await flushPromises()
    expect(wrapper.get<HTMLInputElement>('[data-testid="editor-title"]').element.value).toBe('')
    expect(wrapper.get('[data-testid="editor-submit"]').attributes('disabled')).toBeDefined()
    second.resolve(detail('Private account B'))
    await flushPromises()
    expect(wrapper.get<HTMLInputElement>('[data-testid="editor-title"]').element.value).toBe('Private account B')
    expect(api.fetchForumTopic.mock.calls[0]![1].signal.aborted).toBe(true)
  })

  it('does not continue from update to publish under a different session', async () => {
    const updating = deferred<ForumTopicDetail>()
    api.fetchForumTopic.mockResolvedValue(detail('Private account A'))
    api.updateForumTopic.mockReturnValueOnce(updating.promise)
    api.publishForumTopic.mockResolvedValue({ id: '1', status: 'PUBLISHED' })
    setup('1')
    await flushPromises()
    await wrapper.get('[data-testid="editor-submit"]').trigger('click')
    session.isAuthenticated.value = false
    session.sessionKey.value = 'guest'
    await nextTick()
    updating.resolve(detail('Private account A'))
    await flushPromises()
    expect(api.publishForumTopic).not.toHaveBeenCalled()
    expect(navigateTo).not.toHaveBeenCalled()
    expect(feedback.success).not.toHaveBeenCalled()
    expect(wrapper.get<HTMLInputElement>('[data-testid="editor-title"]').element.value).toBe('')
  })

  it('never navigates from an editor that was disposed while a draft was saving', async () => {
    const saving = deferred<ForumTopicDetail>()
    api.createForumTopic.mockReturnValueOnce(saving.promise)
    setup()
    await flushPromises()
    await fill()
    await wrapper.get('[data-testid="editor-save-draft"]').trigger('click')
    wrapper.unmount()
    saving.resolve(detail('created'))
    await flushPromises()
    expect(navigateTo).not.toHaveBeenCalled()
    expect(feedback.success).not.toHaveBeenCalled()
    expect(api.createForumTopic.mock.calls[0]![1].signal.aborted).toBe(true)
  })

  it('keeps writes disabled when loading the edit target fails', async () => {
    api.fetchForumTopic.mockRejectedValueOnce(new Error('Unavailable')).mockResolvedValueOnce(detail('Recovered draft'))
    setup('1')
    await flushPromises()
    await fill()
    expect(wrapper.get('[data-testid="editor-submit"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="editor-save-draft"]').attributes('disabled')).toBeDefined()
    expect(api.updateForumTopic).not.toHaveBeenCalled()
    await wrapper.get('[data-testid="editor-retry"]').trigger('click')
    await flushPromises()
    expect(wrapper.get<HTMLInputElement>('[data-testid="editor-title"]').element.value).toBe('Recovered draft')
    expect(wrapper.get('[data-testid="editor-submit"]').attributes('disabled')).toBeUndefined()
  })

  it('loads a replacement topic without retaining the prior private text', async () => {
    api.fetchForumTopic.mockResolvedValueOnce(detail('First topic')).mockResolvedValueOnce({ ...detail('Second topic'), id: '2' })
    setup('1')
    await flushPromises()
    await wrapper.setProps({ topicId: '2' })
    await flushPromises()
    expect(wrapper.get<HTMLInputElement>('[data-testid="editor-title"]').element.value).toBe('Second topic')
    expect(api.fetchForumTopic.mock.lastCall![0]).toBe('2')
  })

  it('saves and publishes the same loaded draft once, then navigates to its detail', async () => {
    api.fetchForumTopic.mockResolvedValue({ ...detail('Draft'), viewAccess: 'VIP', topicViewAccess: 'PUBLIC' })
    api.updateForumTopic.mockResolvedValue(detail('Draft'))
    api.publishForumTopic.mockResolvedValue({ id: '1', status: 'PUBLISHED' })
    setup('1')
    await flushPromises()
    await wrapper.get('[data-testid="editor-submit"]').trigger('click')
    await flushPromises()
    expect(api.updateForumTopic).toHaveBeenCalledTimes(1)
    expect(api.updateForumTopic.mock.lastCall![1].viewAccess).toBe('PUBLIC')
    expect(api.publishForumTopic).toHaveBeenCalledTimes(1)
    expect(api.publishForumTopic.mock.lastCall![0]).toBe('1')
    expect(navigateTo).toHaveBeenCalledWith('/community/topic/1')
  })

  it('keeps an incomplete poll in the editor until the author fixes or removes it', async () => {
    setup()
    await flushPromises()
    await fill()
    await wrapper.get('[data-testid="editor-poll-toggle"]').setValue(true)
    await wrapper.get('[data-testid="editor-save-draft"]').trigger('click')
    expect(wrapper.find('[data-testid="editor-error"]').exists()).toBe(true)
    expect(api.createForumTopic).not.toHaveBeenCalled()
  })

  it('returns a newly submitted topic awaiting review to the management list', async () => {
    api.createForumTopic.mockResolvedValue({ id: '1', status: 'PENDING' })
    setup()
    await flushPromises()
    await fill()
    await wrapper.get('[data-testid="editor-submit"]').trigger('click')
    await flushPromises()
    expect(navigateTo).toHaveBeenCalledWith('/creator/topics')
  })

  it('consumes a quick-post handoff draft once, converts text and images to HTML, and toggles poll when initialPoll is true', async () => {
    useForumQuickPostHandoff().save({
      board: 'water',
      type: 'QUESTION',
      title: '从快捷发帖带来的标题',
      topicName: '周末创作',
      text: '第一行 <tag>\n第二行',
      images: ['/api/v1/media/88/content'],
      cover: '/api/v1/media/88/content'
    }, 'A')

    setup(undefined, { initialBoard: 'general', initialPoll: true })
    await flushPromises()

    expect(wrapper.get<HTMLInputElement>('[data-testid="editor-title"]').element.value).toBe('从快捷发帖带来的标题')
    expect(wrapper.get<HTMLTextAreaElement>('[data-testid="body"]').element.value).toBe(
      '<p>第一行 &lt;tag&gt;<br>第二行</p><p><img src="/api/v1/media/88/content" alt="" loading="lazy" decoding="async"></p>'
    )
    expect(wrapper.get('[data-testid="editor-board"]').attributes('data-value')).toBe('water')
    expect(wrapper.get<HTMLInputElement>('[data-testid="editor-subject"]').element.value).toBe('周末创作')
    expect(wrapper.get<HTMLInputElement>('[data-testid="editor-poll-toggle"]').element.checked).toBe(true)
    expect(wrapper.find('img[src="/api/v1/media/88/content"]').exists()).toBe(true)

    // Mounting again (simulating a refresh/re-entry) must not re-inject stale handoff data
    wrapper.unmount()
    setup(undefined, { initialBoard: 'general' })
    await flushPromises()
    expect(wrapper.get<HTMLInputElement>('[data-testid="editor-title"]').element.value).toBe('')
    expect(wrapper.get<HTMLTextAreaElement>('[data-testid="body"]').element.value).toBe('')
    expect(wrapper.get<HTMLInputElement>('[data-testid="editor-poll-toggle"]').element.checked).toBe(false)
  })

  it('drops handoff payload when sessionKey does not match or changes', async () => {
    useForumQuickPostHandoff().save({
      board: 'water',
      type: 'DISCUSSION',
      title: '账号 A 的私密草稿',
      topicName: '',
      text: '私密正文',
      images: [],
      cover: ''
    }, 'A')

    session.sessionKey.value = 'B'
    setup()
    await flushPromises()

    expect(wrapper.get<HTMLInputElement>('[data-testid="editor-title"]').element.value).toBe('')
    expect(wrapper.get<HTMLTextAreaElement>('[data-testid="body"]').element.value).toBe('')
    expect(useForumQuickPostHandoff().pending.value).toBeNull()
  })

  it('starts board catalog and topic detail fetches concurrently in edit mode', async () => {
    const boardsReady = deferred<void>()
    const topicReady = deferred<ForumTopicDetail>()
    boardsApi.load.mockReturnValueOnce(boardsReady.promise)
    api.fetchForumTopic.mockReturnValueOnce(topicReady.promise)

    setup('42')
    await nextTick()

    expect(boardsApi.load).toHaveBeenCalledTimes(1)
    expect(api.fetchForumTopic).toHaveBeenCalledTimes(1)
    expect(api.fetchForumTopic.mock.calls[0]![0]).toBe('42')
    expect(wrapper.getComponent(UnsavedChangesGuard).props('dirty')).toBe(false)

    topicReady.resolve(detail('Loaded concurrently'))
    await flushPromises()
    // Form waits for both promises to finish before committing loaded state
    expect(wrapper.get<HTMLInputElement>('[data-testid="editor-title"]').element.value).toBe('')

    boardsReady.resolve()
    await flushPromises()
    expect(wrapper.get<HTMLInputElement>('[data-testid="editor-title"]').element.value).toBe('Loaded concurrently')
    expect(wrapper.getComponent(UnsavedChangesGuard).props('dirty')).toBe(false)
  })

  it('aborts and ignores stale concurrent edit responses when topicId changes in flight', async () => {
    const boardsFirst = deferred<void>()
    const topicFirst = deferred<ForumTopicDetail>()
    const boardsSecond = deferred<void>()
    const topicSecond = deferred<ForumTopicDetail>()
    boardsApi.load.mockReturnValueOnce(boardsFirst.promise).mockReturnValueOnce(boardsSecond.promise)
    api.fetchForumTopic.mockReturnValueOnce(topicFirst.promise).mockReturnValueOnce(topicSecond.promise)

    setup('1')
    await nextTick()
    expect(api.fetchForumTopic).toHaveBeenCalledTimes(1)

    await wrapper.setProps({ topicId: '2' })
    await nextTick()
    expect(api.fetchForumTopic).toHaveBeenCalledTimes(2)
    expect(api.fetchForumTopic.mock.calls[0]![1].signal.aborted).toBe(true)

    boardsFirst.resolve()
    topicFirst.resolve(detail('Stale first topic'))
    await flushPromises()
    expect(wrapper.get<HTMLInputElement>('[data-testid="editor-title"]').element.value).toBe('')

    boardsSecond.resolve()
    topicSecond.resolve({ ...detail('Fresh second topic'), id: '2' })
    await flushPromises()
    expect(wrapper.get<HTMLInputElement>('[data-testid="editor-title"]').element.value).toBe('Fresh second topic')
    expect(wrapper.getComponent(UnsavedChangesGuard).props('dirty')).toBe(false)
  })

  it('tracks dirty state accurately across all editable fields without JSON.stringify', async () => {
    api.fetchForumTopic.mockResolvedValueOnce({
      ...detail('Original title'),
      coverImage: '/api/v1/media/1/content',
      labels: [
        { kind: 'TOPIC', name: 'Original subject' },
        { kind: 'TAG', name: 'tag1' }
      ],
      poll: {
        kind: 'SINGLE',
        endAt: null,
        voterCount: 0,
        options: [{ label: 'Option A' }, { label: 'Option B' }]
      }
    } as unknown as ForumTopicDetail)
    api.updateForumTopic.mockResolvedValue(detail('Original title'))

    setup('1')
    await flushPromises()

    const isDirty = () => wrapper.getComponent(UnsavedChangesGuard).props('dirty')
    expect(isDirty()).toBe(false)

    const stringifySpy = vi.spyOn(JSON, 'stringify')
    try {
      // Title edit and revert
      await wrapper.get('[data-testid="editor-title"]').setValue('Edited title')
      expect(isDirty()).toBe(true)
      await wrapper.get('[data-testid="editor-title"]').setValue('Original title')
      expect(isDirty()).toBe(false)

      // Content edit and revert
      await wrapper.get('[data-testid="body"]').setValue('<p>Updated body</p>')
      expect(isDirty()).toBe(true)
      await wrapper.get('[data-testid="body"]').setValue('<p>Private draft body</p>')
      expect(isDirty()).toBe(false)

      // Board select edit and revert
      const selects = wrapper.findAllComponents({ name: 'UMdSelect' })
      const boardSelect = selects.find(c => c.props('testId') === 'editor-board')!
      boardSelect.vm.$emit('update:modelValue', 'water')
      await nextTick()
      expect(isDirty()).toBe(true)
      boardSelect.vm.$emit('update:modelValue', 'general')
      await nextTick()
      expect(isDirty()).toBe(false)

      // Type toggle and revert
      await wrapper.get('[data-testid="editor-type-question"]').trigger('click')
      expect(isDirty()).toBe(true)
      await wrapper.get('[data-testid="editor-type-discussion"]').trigger('click')
      expect(isDirty()).toBe(false)

      // View access select and revert
      const accessSelect = selects.find(c => c.props('testId') === 'editor-view-access')!
      accessSelect.vm.$emit('update:modelValue', 'VIP')
      await nextTick()
      expect(isDirty()).toBe(true)
      accessSelect.vm.$emit('update:modelValue', 'PUBLIC')
      await nextTick()
      expect(isDirty()).toBe(false)

      // Subject edit and revert
      await wrapper.get('[data-testid="editor-subject"]').setValue('Changed subject')
      expect(isDirty()).toBe(true)
      await wrapper.get('[data-testid="editor-subject"]').setValue('Original subject')
      expect(isDirty()).toBe(false)

      // Tag add and remove
      await wrapper.get('[data-testid="editor-tag-input"]').setValue('tag2')
      await wrapper.get('[data-testid="editor-tag-input"]').trigger('keydown.enter')
      expect(isDirty()).toBe(true)
      const tagRemoveButtons = wrapper.findAll('button').filter(b => b.attributes('aria-label')?.includes('tag2'))
      await tagRemoveButtons[0]!.trigger('click')
      expect(isDirty()).toBe(false)

      // Poll kind, duration, in-place option edit, and toggle
      await wrapper.get('[data-testid="editor-poll-kind-multiple"]').trigger('click')
      expect(isDirty()).toBe(true)
      await wrapper.get('[data-testid="editor-poll-kind-single"]').trigger('click')
      expect(isDirty()).toBe(false)

      const durationSelect = wrapper.findAllComponents({ name: 'UMdSelect' }).find(c => c.props('testId') === 'editor-poll-duration')!
      durationSelect.vm.$emit('update:modelValue', '7')
      await nextTick()
      expect(isDirty()).toBe(true)
      durationSelect.vm.$emit('update:modelValue', '0')
      await nextTick()
      expect(isDirty()).toBe(false)

      const pollOptionInputs = wrapper.findAll('[data-testid="forum-poll-card"] input[type="text"]')
      await pollOptionInputs[0]!.setValue('Option A edited')
      expect(isDirty()).toBe(true)
      await pollOptionInputs[0]!.setValue('Option A')
      expect(isDirty()).toBe(false)

      await wrapper.get('[data-testid="editor-poll-toggle"]').setValue(false)
      expect(isDirty()).toBe(true)
      await wrapper.get('[data-testid="editor-poll-toggle"]').setValue(true)
      expect(isDirty()).toBe(false)

      // Cover image removal marks dirty, and saving draft resets baseline
      await wrapper.get('.forum-field-cover button:not([data-testid="editor-cover-upload"])').trigger('click')
      expect(isDirty()).toBe(true)

      expect(stringifySpy).not.toHaveBeenCalled()

      await wrapper.get('[data-testid="editor-save-draft"]').trigger('click')
      await flushPromises()
      expect(isDirty()).toBe(false)
    } finally {
      stringifySpy.mockRestore()
    }
  })
})
