import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { nextTick, ref } from 'vue'
import { navigateTo, resetNuxtImportMocks } from '#imports'
import ForumTopicEditor from '../../app/components/forum/ForumTopicEditor.vue'
import { useForumQuickPostHandoff } from '../../app/composables/forum/useForumQuickPostHandoff'
import type { ForumTopicDetail } from '../../app/features/forum/api/forum'

const api = vi.hoisted(() => ({ createForumTopic: vi.fn(), fetchForumTopic: vi.fn(), publishForumTopic: vi.fn(), updateForumTopic: vi.fn() }))
const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('../../app/features/forum/api/forum', () => api)
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))
const session = { sessionKey: ref('A'), isAuthenticated: ref(true) }
vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => session }))
vi.mock('../../app/composables/forum/useForumBoards', () => ({ useForumBoards: () => ({
  boards: ref([{ slug: 'general', name: 'General' }, { slug: 'water', name: 'Water' }]), load: async () => {}
}) }))
vi.mock('../../app/composables/ui/useFileUpload', () => ({ useFileUpload: () => ({ uploading: ref(false), accept: ref('.png'), upload: vi.fn() }) }))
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
    UMdSelect: { props: ['modelValue', 'testId'], template: '<div :data-testid="testId" :data-value="modelValue" />' },
    ForumSubjectPicker: { props: ['modelValue'], template: '<input data-testid="editor-subject" :value="modelValue" />' },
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
})
