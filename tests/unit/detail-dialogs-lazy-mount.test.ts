import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, ref } from 'vue'
import { resetNuxtImportMocks, setMockRoute } from '#imports'

const reportState = {
  isOpen: ref(false),
  submitting: ref(false),
  open: vi.fn<() => void>(),
  close: vi.fn<() => void>(),
  submit: vi.fn<() => Promise<void>>(async () => {})
}

const downloadState = {
  isOpen: ref(false),
  groups: ref<unknown[]>([]),
  downloading: ref(false),
  open: vi.fn<() => void>(),
  close: vi.fn<() => void>(),
  download: vi.fn<() => Promise<void>>(async () => {})
}

vi.mock('../../app/composables/moderation/useReportDialog', () => ({
  useReportDialog: () => reportState
}))

vi.mock('../../app/composables/content/useContentDownload', () => ({
  useContentDownload: () => downloadState
}))

vi.mock('../../app/composables/content/useVideoDetailPage', () => ({
  useVideoDetailPage: () => ({
    t: (key: string) => key,
    detail: ref({
      id: '101',
      type: 'VIDEO',
      title: 'Test Video',
      publishedAt: '',
      views: 0,
      description: '',
      actions: [],
      downloadGroups: [],
      player: { sourceUrl: '' },
      author: { id: '', nickname: '', avatarUrl: '' },
      episodes: [],
      tags: [],
      taxonomy: [],
      comments: [],
      recommendations: []
    }),
    activeActionKeys: ref<string[]>([]),
    busyKeys: ref<string[]>([]),
    showSkeleton: ref(false),
    loaded: ref(true),
    error: ref(null),
    refreshInitialDetail: vi.fn<() => Promise<void>>(async () => {}),
    handlePageAction: vi.fn<() => void>(),
    isRatingRestricted: ref(false),
    hasTitle: ref(true),
    titleLikeCount: ref(0),
    playerPanelRef: ref(null),
    activeEpisodeId: ref(''),
    apiBase: '',
    autoplayNext: ref(false),
    setAutoplayNext: vi.fn<() => void>(),
    autoplayCountdown: ref(null),
    handlePlayerEnded: vi.fn<() => void>(),
    cancelAutoplayCountdown: vi.fn<() => void>(),
    playNextNow: vi.fn<() => void>(),
    handleDanmakuSeek: vi.fn<() => void>(),
    windowDanmaku: ref<unknown[]>([]),
    handlePlaybackTime: vi.fn<() => void>(),
    watching: ref(0),
    isAuthenticated: ref(false),
    siteSettings: {
      settings: ref({
        content: { allowDanmaku: true, allowComments: true },
        registration: { allowRegistration: true }
      })
    },
    handleDanmakuSend: vi.fn<() => void>(),
    handleRequestAuth: vi.fn<() => void>(),
    hasAuthor: ref(false),
    followBusy: ref(false),
    isAuthorSelf: ref(false),
    composeDisabled: ref(false),
    handleFollowToggle: vi.fn<() => void>(),
    handleDirectMessage: vi.fn<() => void>(),
    handleComposeArticle: vi.fn<() => void>(),
    handleViewUserCenter: vi.fn<() => void>(),
    handleViewAuthor: vi.fn<() => void>(),
    hasEpisodes: ref(false),
    handleEpisodeSwitch: vi.fn<() => void>(),
    hasDescription: ref(false),
    hasRecommendations: ref(false),
    recommendationsPending: ref(false),
    commentTotalCount: ref(0),
    commentSubmitting: ref(false),
    commentHasMore: ref(false),
    commentLoadingMore: ref(false),
    targetCommentId: ref(''),
    commentLikingIds: ref<string[]>([]),
    commentExpandingIds: ref<string[]>([]),
    commentPinningIds: ref<string[]>([]),
    commentEditingIds: ref<string[]>([]),
    expandCommentChildren: vi.fn<() => void>(),
    commentsPending: ref(false),
    commentsError: ref(null),
    recommendationsError: ref(null),
    retrySection: vi.fn<() => void>(),
    commentSort: ref('latest'),
    handleCommentSubmit: vi.fn<() => Promise<{ ok: true }>>(async () => ({ ok: true })),
    handleCommentLike: vi.fn<() => void>(),
    handleCommentDelete: vi.fn<() => void>(),
    handleCommentEdit: vi.fn<() => void>(),
    handleCommentPin: vi.fn<() => void>(),
    handleLoadMoreComments: vi.fn<() => void>(),
    handleCommentSortChange: vi.fn<() => void>(),
    handleViewUser: vi.fn<() => void>()
  })
}))

function readAppFile(relativePath: string): string {
  return readFileSync(resolve(process.cwd(), relativePath), 'utf8')
}

interface DialogLazyCase {
  file: string
  dialogs: Array<{
    component: string
    importPath: string
    latchVar: string
  }>
}

const DETAIL_DIALOG_CASES: DialogLazyCase[] = [
  {
    file: 'app/pages/video/[id].vue',
    dialogs: [
      {
        component: 'ReportDialog',
        importPath: '../../components/moderation/ReportDialog.vue',
        latchVar: 'reportDialogMounted'
      },
      {
        component: 'ContentDownloadDialog',
        importPath: '../../components/content/detail/ContentDownloadDialog.vue',
        latchVar: 'downloadDialogMounted'
      }
    ]
  },
  {
    file: 'app/pages/music/[id].vue',
    dialogs: [
      {
        component: 'ReportDialog',
        importPath: '../../components/moderation/ReportDialog.vue',
        latchVar: 'reportDialogMounted'
      },
      {
        component: 'ContentDownloadDialog',
        importPath: '../../components/content/detail/ContentDownloadDialog.vue',
        latchVar: 'downloadDialogMounted'
      }
    ]
  },
  {
    file: 'app/pages/gallery/[id].vue',
    dialogs: [
      {
        component: 'ReportDialog',
        importPath: '../../components/moderation/ReportDialog.vue',
        latchVar: 'reportDialogMounted'
      },
      {
        component: 'ContentDownloadDialog',
        importPath: '../../components/content/detail/ContentDownloadDialog.vue',
        latchVar: 'downloadDialogMounted'
      }
    ]
  },
  {
    file: 'app/pages/games/[id].vue',
    dialogs: [
      {
        component: 'ReportDialog',
        importPath: '../../components/moderation/ReportDialog.vue',
        latchVar: 'reportDialogMounted'
      },
      {
        component: 'ContentDownloadDialog',
        importPath: '../../components/content/detail/ContentDownloadDialog.vue',
        latchVar: 'downloadDialogMounted'
      }
    ]
  },
  {
    file: 'app/pages/literature/[id]/index.vue',
    dialogs: [
      {
        component: 'ReportDialog',
        importPath: '../../../components/moderation/ReportDialog.vue',
        latchVar: 'reportDialogMounted'
      },
      {
        component: 'ContentDownloadDialog',
        importPath: '../../../components/content/detail/ContentDownloadDialog.vue',
        latchVar: 'downloadDialogMounted'
      }
    ]
  },
  {
    file: 'app/pages/literature/[id]/chapters/[chapterId].vue',
    dialogs: [
      {
        component: 'ReportDialog',
        importPath: '../../../../components/moderation/ReportDialog.vue',
        latchVar: 'reportDialogMounted'
      }
    ]
  },
  {
    file: 'app/pages/community/topic/[id].vue',
    dialogs: [
      {
        component: 'ReportDialog',
        importPath: '../../../components/moderation/ReportDialog.vue',
        latchVar: 'reportDialogMounted'
      }
    ]
  },
  {
    file: 'app/pages/user/[id].vue',
    dialogs: [
      {
        component: 'ReportDialog',
        importPath: '../../components/moderation/ReportDialog.vue',
        latchVar: 'reportDialogMounted'
      },
      {
        component: 'CollectionFolderFormDialog',
        importPath: '../../components/user/CollectionFolderFormDialog.vue',
        latchVar: 'folderFormDialogMounted'
      },
      {
        component: 'CollectionMoveDialog',
        importPath: '../../components/user/CollectionMoveDialog.vue',
        latchVar: 'moveDialogMounted'
      }
    ]
  }
]

describe('public detail pages lazy-load and latch-mount secondary dialogs', () => {
  it('avoids static dialog imports and uses defineAsyncComponent + v-if latch guards across all eight pages', () => {
    for (const { file, dialogs } of DETAIL_DIALOG_CASES) {
      const source = readAppFile(file)
      for (const { component, importPath, latchVar } of dialogs) {
        expect(source, `${file} should not statically import ${component}`).not.toMatch(
          new RegExp(`^\\s*import\\s+[^\\n]*${component}\\.vue`, 'm')
        )
        expect(source, `${file} should define ${component} via defineAsyncComponent`).toContain(
          `defineAsyncComponent(() => import('${importPath}'))`
        )
        expect(source, `${file} should guard <${component}> with v-if="${latchVar}"`).toMatch(
          new RegExp(`<${component}\\b[^>]*\\bv-if="${latchVar}"`)
        )
      }
    }
  })

  describe('runtime latch-mount behavior on video/[id].vue', () => {
    const ModalDialogStub = defineComponent({
      name: 'ModalDialog',
      inheritAttrs: false,
      props: { open: { type: Boolean, required: true } },
      setup(props, { attrs }) {
        return () => h('div', {
          'data-testid': attrs['data-testid'],
          'data-open': String(props.open)
        })
      }
    })

    const pageStubs = {
      ContentDetailLayout: true,
      ArticleActionRail: true,
      VideoPlayerPanel: true,
      AuthorCompactBar: true,
      AuthorProfileCard: true,
      VideoEpisodeList: true,
      VideoDanmakuList: true,
      ContentRecommendationList: true,
      CommentPanel: true,
      ContentDescription: true,
      ContentDetailHeader: true,
      ContentTagList: true,
      ContentTaxonomyList: true,
      ContentRatingGate: true,
      LoadErrorState: true,
      FormField: true,
      EmptyState: true,
      UIcon: true,
      ModalDialog: ModalDialogStub
    }

    beforeEach(() => {
      resetNuxtImportMocks()
      setMockRoute({ path: '/video/101', params: { id: '101' } })
      reportState.isOpen.value = false
      downloadState.isOpen.value = false
    })

    it('does not mount closed dialogs on initial render, mounts on first open, and keeps them mounted after close', async () => {
      const { default: VideoDetailPage } = await import('../../app/pages/video/[id].vue')
      const wrapper = mount(VideoDetailPage, {
        global: {
          stubs: pageStubs
        }
      })

      await vi.dynamicImportSettled()
      await flushPromises()

      expect(wrapper.find('[data-testid="report-dialog"]').exists()).toBe(false)
      expect(wrapper.find('[data-testid="content-download-dialog"]').exists()).toBe(false)

      // Open ReportDialog: loads and mounts only ReportDialog
      reportState.isOpen.value = true
      await nextTick()
      await vi.dynamicImportSettled()
      await flushPromises()

      expect(wrapper.get('[data-testid="report-dialog"]').attributes('data-open')).toBe('true')
      expect(wrapper.find('[data-testid="content-download-dialog"]').exists()).toBe(false)

      // Close ReportDialog: stays mounted (latch preserved for close animations)
      reportState.isOpen.value = false
      await nextTick()

      expect(wrapper.get('[data-testid="report-dialog"]').attributes('data-open')).toBe('false')

      // Open ContentDownloadDialog: loads and mounts it
      downloadState.isOpen.value = true
      await nextTick()
      await vi.dynamicImportSettled()
      await flushPromises()

      expect(wrapper.get('[data-testid="content-download-dialog"]').attributes('data-open')).toBe('true')

      // Close ContentDownloadDialog: stays mounted with open=false
      downloadState.isOpen.value = false
      await nextTick()

      expect(wrapper.get('[data-testid="content-download-dialog"]').attributes('data-open')).toBe('false')

      wrapper.unmount()
    })

    it('mounts immediately when dialog state is already open on initial render', async () => {
      reportState.isOpen.value = true
      const { default: VideoDetailPage } = await import('../../app/pages/video/[id].vue')
      const wrapper = mount(VideoDetailPage, {
        global: {
          stubs: pageStubs
        }
      })

      await vi.dynamicImportSettled()
      await flushPromises()

      expect(wrapper.get('[data-testid="report-dialog"]').attributes('data-open')).toBe('true')
      expect(wrapper.find('[data-testid="content-download-dialog"]').exists()).toBe(false)

      wrapper.unmount()
    })
  })
})
