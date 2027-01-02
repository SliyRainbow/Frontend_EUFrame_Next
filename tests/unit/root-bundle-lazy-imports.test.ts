import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, ref } from 'vue'
import { navigateTo, resetNuxtImportMocks, setMockRoute } from '#imports'
import { useAuthDialog } from '../../app/composables/auth/useAuthDialog'
import { useAuthDialogSync } from '../../app/composables/auth/useAuthDialogSync'
import { extendedLucideIconNames, lucideIcons } from '../../app/utils/lucideIcons'
import { extendedMdiIconNames, mdiIcons } from '../../app/utils/mdiIcons'

const sessionState = {
  currentUser: ref<{ id: string, role: string } | null>(null),
  isAuthenticated: ref(false),
  bootRefreshPending: ref(false)
}

vi.mock('../../app/composables/auth/useAuthSession', () => ({
  useAuthSession: () => sessionState
}))

function readAppFile(relativePath: string): string {
  return readFileSync(resolve(process.cwd(), relativePath), 'utf8')
}

describe('root entry lazy-loading regression guards', () => {
  it('keeps deferred overlays out of static imports in app/app.vue and preserves synchronous setup', () => {
    const source = readAppFile('app/app.vue')
    expect(source).not.toMatch(/^\s*import\s+[^\n]*MusicImmersiveOverlay\.vue/m)
    expect(source).not.toMatch(/^\s*import\s+[^\n]*AuthDialog\.vue/m)
    expect(source).toContain('defineAsyncComponent(() => import(\'./components/content/music/MusicImmersiveOverlay.vue\'))')
    expect(source).toContain('defineAsyncComponent(() => import(\'./components/auth/AuthDialog.vue\'))')
    expect(source).not.toMatch(/^\s*await\s+/m)
  })

  it('keeps AdminCommandPalette out of static imports in AppTopbar.vue', () => {
    const source = readAppFile('app/components/layout/AppTopbar.vue')
    expect(source).not.toMatch(/^\s*import\s+[^\n]*AdminCommandPalette\.vue/m)
    expect(source).toContain('defineAsyncComponent(() => import(\'./AdminCommandPalette.vue\'))')
  })

  it('keeps TopbarSearch out of static imports in AppTopbar.vue', () => {
    const source = readAppFile('app/components/layout/AppTopbar.vue')
    expect(source).not.toMatch(/^\s*import\s+[^\n]*TopbarSearch\.vue/m)
    expect(source).toContain('defineAsyncComponent(() => import(\'./TopbarSearch.vue\'))')
  })

  it('keeps MiniPlayerBar out of static imports in AppShell.vue', () => {
    const source = readAppFile('app/components/layout/AppShell.vue')
    expect(source).not.toMatch(/^\s*import\s+[^\n]*MiniPlayerBar\.vue/m)
    expect(source).toContain('defineAsyncComponent(() => import(\'./MiniPlayerBar.vue\'))')
  })

  it('keeps ImageLightbox out of static imports in ImageLightboxHost.vue', () => {
    const source = readAppFile('app/components/content/common/ImageLightboxHost.vue')
    expect(source).not.toMatch(/^\s*import\s+[^\n]*ImageLightbox\.vue/m)
    expect(source).toContain('defineAsyncComponent(() => import(\'./ImageLightbox.vue\'))')
  })

  it('keeps ImageLightbox out of static imports across detail, commerce, and editor views', () => {
    const cases = [
      {
        file: 'app/pages/community/topic/[id].vue',
        importPath: '../../../components/content/common/ImageLightbox.vue'
      },
      {
        file: 'app/components/content/detail/GalleryImageCollection.vue',
        importPath: '../common/ImageLightbox.vue'
      },
      {
        file: 'app/components/content/detail/GameDetailHero.vue',
        importPath: '../common/ImageLightbox.vue'
      },
      {
        file: 'app/components/commerce/ProductImageGallery.vue',
        importPath: '../content/common/ImageLightbox.vue'
      },
      {
        file: 'app/components/commerce/EvaluationPhotos.vue',
        importPath: '../content/common/ImageLightbox.vue'
      },
      {
        file: 'app/components/content/editor/GameShowcaseEditor.vue',
        importPath: '../common/ImageLightbox.vue'
      }
    ]

    for (const { file, importPath } of cases) {
      const source = readAppFile(file)
      expect(source, file).not.toMatch(/^\s*import\s+[^\n]*ImageLightbox\.vue/m)
      expect(source, file).toContain(`defineAsyncComponent(() => import('${importPath}'))`)
    }
  })

  it('keeps ShowcaseVideoPlayer out of static imports across detail, commerce, merchant, and admin views', () => {
    const cases = [
      {
        file: 'app/components/content/detail/GameDetailHero.vue',
        importPath: '../../media/ShowcaseVideoPlayer.vue'
      },
      {
        file: 'app/components/commerce/ProductImageGallery.vue',
        importPath: '../media/ShowcaseVideoPlayer.vue'
      },
      {
        file: 'app/components/merchant/ProductGalleryUploader.vue',
        importPath: '../media/ShowcaseVideoPlayer.vue'
      },
      {
        file: 'app/components/admin/commerce/AdminProductDetailDialog.vue',
        importPath: '../../media/ShowcaseVideoPlayer.vue'
      }
    ]

    for (const { file, importPath } of cases) {
      const source = readAppFile(file)
      expect(source, file).not.toMatch(/^\s*import\s+[^\n]*ShowcaseVideoPlayer\.vue/m)
      expect(source, file).toContain(`defineAsyncComponent(() => import('${importPath}'))`)
    }
  })

  it('keeps MediaAssetLibraryDialog out of static imports and v-if gated across editor and uploader components', () => {
    const cases = [
      {
        file: 'app/components/content/editor/MediaAssetField.vue',
        importPath: './MediaAssetLibraryDialog.vue',
        guard: 'libraryOpen'
      },
      {
        file: 'app/components/content/editor/ContentRichTextEditor.vue',
        importPath: './MediaAssetLibraryDialog.vue',
        guard: 'imageUpload && imageLibraryOpen'
      },
      {
        file: 'app/components/content/editor/GalleryImageEditor.vue',
        importPath: './MediaAssetLibraryDialog.vue',
        guard: 'libraryOpen'
      },
      {
        file: 'app/components/content/editor/GameShowcaseEditor.vue',
        importPath: './MediaAssetLibraryDialog.vue',
        guard: 'libraryOpen'
      },
      {
        file: 'app/components/merchant/SkuImagePicker.vue',
        importPath: '../content/editor/MediaAssetLibraryDialog.vue',
        guard: 'libraryOpen'
      },
      {
        file: 'app/components/merchant/ProductGalleryUploader.vue',
        importPath: '../content/editor/MediaAssetLibraryDialog.vue',
        guard: 'libraryOpen'
      },
      {
        file: 'app/components/admin/review/ReviewModeratorEditor.vue',
        importPath: '../../content/editor/MediaAssetLibraryDialog.vue',
        guard: 'mediaLibrary.open.value'
      },
      {
        file: 'app/components/admin/forum/AdminForumTopicModeratorEditor.vue',
        importPath: '../../content/editor/MediaAssetLibraryDialog.vue',
        guard: 'libraryOpen'
      }
    ]

    for (const { file, importPath, guard } of cases) {
      const source = readAppFile(file)
      expect(source, file).not.toMatch(/^\s*import\s+[^\n]*MediaAssetLibraryDialog\.vue/m)
      expect(source, file).toContain(`defineAsyncComponent(() => import('${importPath}'))`)
      expect(source, file).toMatch(new RegExp(`<MediaAssetLibraryDialog\\b[^>]*\\bv-if="${guard.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`))
    }
  })

  it('keeps ImageCropperDialog out of static imports in AccountHero.vue and ShopAvatarField.vue', () => {
    for (const file of [
      'app/components/account/AccountHero.vue',
      'app/components/commerce/ShopAvatarField.vue'
    ]) {
      const source = readAppFile(file)
      expect(source).not.toMatch(/^\s*import\s+[^\n]*ImageCropperDialog\.vue/m)
      expect(source).toContain('defineAsyncComponent(() => import(\'../shared/ImageCropperDialog.vue\'))')
    }
  })

  it('keeps SignInCalendar and popover body out of static imports in CheckInPopover.vue', () => {
    const source = readAppFile('app/components/layout/CheckInPopover.vue')
    expect(source).not.toMatch(/^\s*import\s+[^\n]*SignInCalendar\.vue/m)
    expect(source).not.toMatch(/^\s*import\s+[^\n]*CheckInPopoverPanel\.vue/m)
    expect(source).toContain('defineAsyncComponent(() => import(\'./CheckInPopoverPanel.vue\'))')
  })

  it('keeps creator editors out of static imports in app/pages/creator/new.vue', () => {
    const source = readAppFile('app/pages/creator/new.vue')
    expect(source).not.toMatch(/^\s*import\s+[^\n]*ContentEditorShell\.vue/m)
    expect(source).not.toMatch(/^\s*import\s+[^\n]*ForumTopicEditor\.vue/m)
    expect(source).toContain('defineAsyncComponent(() => import(\'../../components/content/editor/ContentEditorShell.vue\'))')
    expect(source).toContain('defineAsyncComponent(() => import(\'../../components/forum/ForumTopicEditor.vue\'))')
  })

  it('keeps HomeFollowingPanel and InterestOnboarding out of static imports in app/pages/index.vue', () => {
    const source = readAppFile('app/pages/index.vue')
    expect(source).not.toMatch(/^\s*import\s+[^\n]*HomeFollowingPanel\.vue/m)
    expect(source).not.toMatch(/^\s*import\s+[^\n]*InterestOnboarding\.vue/m)
    expect(source).toContain('defineAsyncComponent(() => import(\'../components/content/home/HomeFollowingPanel.vue\'))')
    expect(source).toContain('defineAsyncComponent(() => import(\'../components/recommendation/InterestOnboarding.vue\'))')
  })

  it('keeps CheckoutDialog out of static imports and latch-mounted on market detail and cart pages', () => {
    for (const file of [
      'app/pages/market/[id].vue',
      'app/pages/market/cart.vue'
    ]) {
      const source = readAppFile(file)
      expect(source, file).not.toMatch(/^\s*import\s+[^\n]*CheckoutDialog\.vue/m)
      expect(source, file).toContain('defineAsyncComponent(() => import(\'../../components/commerce/checkout/CheckoutDialog.vue\'))')
      expect(source, file).toMatch(/<CheckoutDialog\b[^>]*\bv-if="checkoutMounted"/)
    }
  })

  it('keeps buyer order detail and sub-view dialogs out of static imports and latch-mounted', () => {
    const ordersSource = readAppFile('app/pages/account/orders/index.vue')
    expect(ordersSource).not.toMatch(/^\s*import\s+[^\n]*OrderDetailDialog\.vue/m)
    expect(ordersSource).toContain('defineAsyncComponent(() => import(\'../../../components/commerce/OrderDetailDialog.vue\'))')
    expect(ordersSource).toMatch(/<OrderDetailDialog\b[^>]*\bv-if="orderDetailMounted"/)

    const detailSource = readAppFile('app/components/commerce/OrderDetailDialog.vue')
    expect(detailSource).not.toMatch(/^\s*import\s+[^\n]*AfterSaleRequestDialog\.vue/m)
    expect(detailSource).not.toMatch(/^\s*import\s+[^\n]*OrderLineEvaluationDialog\.vue/m)
    expect(detailSource).toContain('defineAsyncComponent(() => import(\'./AfterSaleRequestDialog.vue\'))')
    expect(detailSource).toContain('defineAsyncComponent(() => import(\'./OrderLineEvaluationDialog.vue\'))')
    expect(detailSource).toMatch(/<AfterSaleRequestDialog\b[^>]*\bv-if="afterSaleMounted\b/)
    expect(detailSource).toMatch(/<OrderLineEvaluationDialog\b[^>]*\bv-if="evaluationMounted"/)
  })

  it('keeps AfterSaleEvidenceUploader out of static imports and conditionally mounted on after-sale detail pages', () => {
    const cases = [
      {
        file: 'app/pages/account/after-sales/[id].vue',
        guard: /<AfterSaleEvidenceUploader\b[^>]*\bv-if="confirming === 'escalate'"/
      },
      {
        file: 'app/pages/merchant/after-sales/[id].vue',
        guard: /<AfterSaleEvidenceUploader\b[^>]*\bv-if="dialog === 'reject'"/
      }
    ]
    for (const { file, guard } of cases) {
      const source = readAppFile(file)
      expect(source, file).not.toMatch(/^\s*import\s+[^\n]*AfterSaleEvidenceUploader\.vue/m)
      expect(source, file).toContain('defineAsyncComponent(() => import(\'../../../components/commerce/AfterSaleEvidenceUploader.vue\'))')
      expect(source, file).toMatch(guard)
    }
  })

  it('keeps type-specific editors and ContentDraftPreviewDialog out of static imports in ContentEditorShell.vue', () => {
    const source = readAppFile('app/components/content/editor/ContentEditorShell.vue')
    for (const component of [
      'ContentDraftPreviewDialog.vue',
      'GalleryImageEditor.vue',
      'GameContentEditor.vue',
      'LiteratureChaptersEditor.vue',
      'MusicTrackEditor.vue',
      'VideoEpisodeEditor.vue'
    ]) {
      expect(source).not.toMatch(new RegExp(`^\\s*import\\s+[^\\n]*${component.replace('.', '\\.')}`, 'm'))
      expect(source).toContain(`defineAsyncComponent(() => import('./${component}'))`)
    }
    expect(source).toMatch(/<ContentDraftPreviewDialog\b[^>]*\bv-if="previewOpen"/)
  })

  it('keeps ReviewWorkbench, ReviewModeratorEditor, and media preview stages out of static imports in admin content review', () => {
    const panelSource = readAppFile('app/components/admin/content/AdminContentPanel.vue')
    expect(panelSource).not.toMatch(/^\s*import\s+[^\n]*ReviewWorkbench\.vue/m)
    expect(panelSource).toContain('defineAsyncComponent(() => import(\'../review/ReviewWorkbench.vue\'))')

    const workbenchSource = readAppFile('app/components/admin/review/ReviewWorkbench.vue')
    expect(workbenchSource).not.toMatch(/^\s*import\s+(?!type\b)[^\n]*ReviewModeratorEditor\.vue/m)
    expect(workbenchSource).toContain('defineAsyncComponent(() => import(\'./ReviewModeratorEditor.vue\'))')

    const previewSource = readAppFile('app/components/admin/review/ReviewArticlePreview.vue')
    for (const { name, importPath } of [
      { name: 'GalleryImageCollection.vue', importPath: '../../content/detail/GalleryImageCollection.vue' },
      { name: 'MusicPlayer.vue', importPath: '../../content/music/MusicPlayer.vue' },
      { name: 'VideoPlayerPanel.vue', importPath: '../../content/detail/VideoPlayerPanel.vue' },
      { name: 'ReviewGamePreview.vue', importPath: './preview/ReviewGamePreview.vue' },
      { name: 'ReviewLiteraturePreview.vue', importPath: './preview/ReviewLiteraturePreview.vue' },
      { name: 'ReviewVideoEpisodes.vue', importPath: './preview/ReviewVideoEpisodes.vue' }
    ]) {
      expect(previewSource, name).not.toMatch(new RegExp(`^\\s*import\\s+[^\\n]*${name.replace('.', '\\.')}`, 'm'))
      expect(previewSource, name).toContain(`defineAsyncComponent(() => import('${importPath}'))`)
    }
  })

  it('keeps ForumQuickPost out of static imports on app/pages/community/index.vue and gates UnsavedChangesGuard', () => {
    const communitySource = readAppFile('app/pages/community/index.vue')
    expect(communitySource).not.toMatch(/^\s*import\s+[^\n]*ForumQuickPost\.vue/m)
    expect(communitySource).toContain('defineAsyncComponent(() => import(\'../../components/forum/ForumQuickPost.vue\'))')
    expect(communitySource).toMatch(/<ForumQuickPost\b[^>]*\bv-if="isAuthenticated"/)

    const quickPostSource = readAppFile('app/components/forum/ForumQuickPost.vue')
    expect(quickPostSource).toMatch(/<UnsavedChangesGuard\b[^>]*\bv-if="isAuthenticated"/)
  })

  it('keeps ForumPollPanel and ForumModeratorMenu out of static imports on app/pages/community/topic/[id].vue', () => {
    const topicSource = readAppFile('app/pages/community/topic/[id].vue')
    expect(topicSource).not.toMatch(/^\s*import\s+[^\n]*ForumPollPanel\.vue/m)
    expect(topicSource).not.toMatch(/^\s*import\s+[^\n]*ForumModeratorMenu\.vue/m)
    expect(topicSource).toContain('defineAsyncComponent(() => import(\'../../../components/forum/ForumPollPanel.vue\'))')
    expect(topicSource).toContain('defineAsyncComponent(() => import(\'../../../components/forum/ForumModeratorMenu.vue\'))')
    expect(topicSource).toMatch(/<ForumModeratorMenu\b[^>]*\bv-if="canModerateTopic"/)
    expect(topicSource).toMatch(/<ForumPollPanel\b[^>]*\bv-if="topic\.poll"/)
  })

  it('keeps ForumSubjectPickerDialog and ModalDialog out of static imports in ForumSubjectPicker.vue', () => {
    const source = readAppFile('app/components/forum/ForumSubjectPicker.vue')
    expect(source).not.toMatch(/^\s*import\s+[^\n]*ForumSubjectPickerDialog\.vue/m)
    expect(source).not.toMatch(/^\s*import\s+[^\n]*ModalDialog\.vue/m)
    expect(source).not.toMatch(/^\s*import\s+[^\n]*useForumSubjectSearch/m)
    expect(source).toContain('defineAsyncComponent(() => import(\'./ForumSubjectPickerDialog.vue\'))')
    expect(source).toMatch(/<ForumSubjectPickerDialog\b[^>]*\bv-if="dialogMounted"/)
  })

  it('keeps AdminForumTopicWorkbench and AdminForumTopicModeratorEditor out of static imports in admin forum moderation', () => {
    const topicsSource = readAppFile('app/components/admin/forum/AdminForumTopics.vue')
    expect(topicsSource).not.toMatch(/^\s*import\s+[^\n]*AdminForumTopicWorkbench\.vue/m)
    expect(topicsSource).toContain('defineAsyncComponent(() => import(\'./AdminForumTopicWorkbench.vue\'))')

    const workbenchSource = readAppFile('app/components/admin/forum/AdminForumTopicWorkbench.vue')
    expect(workbenchSource).not.toMatch(/^\s*import\s+(?!type\b)[^\n]*AdminForumTopicModeratorEditor\.vue/m)
    expect(workbenchSource).toContain('defineAsyncComponent(() => import(\'./AdminForumTopicModeratorEditor.vue\'))')
  })

  it('keeps non-default tab components out of static imports and latch-mounts ConfirmDialogs on app/pages/user/[id].vue', () => {
    const source = readAppFile('app/pages/user/[id].vue')
    for (const { name, importPath } of [
      { name: 'CollectionFolderBar.vue', importPath: '../../components/user/CollectionFolderBar.vue' },
      { name: 'CollectionArticleCard.vue', importPath: '../../components/user/CollectionArticleCard.vue' },
      { name: 'ProductCard.vue', importPath: '../../components/commerce/ProductCard.vue' },
      { name: 'UserCommentCard.vue', importPath: '../../components/user/UserCommentCard.vue' },
      { name: 'UserTopicCard.vue', importPath: '../../components/user/UserTopicCard.vue' },
      { name: 'UserCard.vue', importPath: '../../components/user/UserCard.vue' }
    ]) {
      expect(source, name).not.toMatch(new RegExp(`^\\s*import\\s+[^\\n]*${name.replace('.', '\\.')}`, 'm'))
      expect(source, name).toContain(`defineAsyncComponent(() => import('${importPath}'))`)
    }
    expect(source).toMatch(/<ConfirmDialog\b[^>]*\bv-if="deleteFolderDialogMounted"/)
    expect(source).toMatch(/<ConfirmDialog\b[^>]*\bv-if="blockConfirmDialogMounted"/)
  })

  it('keeps CommentPanel out of static imports across all five primary content detail pages', () => {
    const cases = [
      {
        file: 'app/pages/video/[id].vue',
        importPath: '../../components/content/detail/CommentPanel.vue',
        guard: '!commentsError'
      },
      {
        file: 'app/pages/music/[id].vue',
        importPath: '../../components/content/detail/CommentPanel.vue',
        guard: '!commentsError'
      },
      {
        file: 'app/pages/gallery/[id].vue',
        importPath: '../../components/content/detail/CommentPanel.vue',
        guard: '!isRatingRestricted && !commentsError'
      },
      {
        file: 'app/pages/games/[id].vue',
        importPath: '../../components/content/detail/CommentPanel.vue',
        guard: '!isRatingRestricted && !commentsError'
      },
      {
        file: 'app/pages/literature/[id]/index.vue',
        importPath: '../../../components/content/detail/CommentPanel.vue',
        guard: '!isRatingRestricted && !commentsError'
      }
    ]

    for (const { file, importPath, guard } of cases) {
      const source = readAppFile(file)
      expect(source, `${file} should not statically import CommentPanel`).not.toMatch(/^\s*import\s+[^\n]*CommentPanel\.vue/m)
      expect(source, `${file} should define CommentPanel via defineAsyncComponent`).toContain(
        `defineAsyncComponent(() => import('${importPath}'))`
      )
      expect(source, `${file} should keep v-if="${guard}" guard on <CommentPanel>`).toMatch(
        new RegExp(`<CommentPanel\\b[^>]*\\bv-if="${guard.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`)
      )
    }
  })

  it('keeps gsap out of static imports and consolidates dynamic import(\'gsap\') into app/utils/gsap.ts', () => {
    const loaderSource = readAppFile('app/utils/gsap.ts')
    expect(loaderSource).not.toMatch(/^\s*import\s+(?!type\b)[^\n]*['"]gsap['"]/m)
    expect(loaderSource).toContain('import(\'gsap\')')

    for (const file of [
      'app/utils/routeTransition.ts',
      'app/composables/ui/useGsapReveal.ts',
      'app/components/content/home/HomeFeedPanel.vue',
      'app/components/commerce/ProductPrice.vue'
    ]) {
      const source = readAppFile(file)
      expect(source).not.toMatch(/^\s*import\s+(?!type\b)[^\n]*['"]gsap['"]/m)
      expect(source).not.toContain('import(\'gsap\')')
      expect(source).toContain('loadGsap')
    }

    for (const file of [
      'app/components/content/common/CardList.vue',
      'app/components/content/common/MasonryGrid.vue',
      'app/components/content/common/HorizontalShelf.vue'
    ]) {
      const source = readAppFile(file)
      expect(source).not.toMatch(/^\s*import\s+(?!type\b)[^\n]*['"]gsap['"]/m)
      expect(source).not.toContain('import(\'gsap\')')
      expect(source).toContain('useGsapReveal')
    }
  })

  it('keeps backoffice admin and merchant locale dictionaries out of static public locale entries', () => {
    for (const file of [
      'app/i18n/locales/zh-CN.ts',
      'app/i18n/locales/en-US.ts'
    ]) {
      const source = readAppFile(file)
      expect(source, file).not.toMatch(/^\s*import\s+[^\n]*\/admin['"]/m)
      expect(source, file).not.toMatch(/^\s*import\s+[^\n]*\/merchant['"]/m)
    }

    const loaderSource = readAppFile('app/i18n/loadScopedLocale.ts')
    expect(loaderSource).toContain('import(\'./locales/zh-CN/admin\')')
    expect(loaderSource).toContain('import(\'./locales/zh-CN/merchant\')')
    expect(loaderSource).toContain('import(\'./locales/en-US/admin\')')
    expect(loaderSource).toContain('import(\'./locales/en-US/merchant\')')
  })

  it('keeps extended Lucide icons out of static imports in app/utils/iconRegistry.ts', () => {
    const source = readAppFile('app/utils/iconRegistry.ts')
    expect(source).not.toMatch(/^\s*import\s+[^\n]*lucideIconsExtended/m)
    expect(source).toContain('import(\'./lucideIconsExtended\')')
  })

  it('keeps extended MDI icons out of static imports in app/utils/iconRegistry.ts', () => {
    const source = readAppFile('app/utils/iconRegistry.ts')
    expect(source).not.toMatch(/^\s*import\s+[^\n]*mdiIconsExtended/m)
    expect(source).toContain('import(\'./mdiIconsExtended\')')
  })

  it('keeps static core icon collections within the 25 KB root bundle byte budget', () => {
    const lucideBytes = Buffer.byteLength(readAppFile('app/utils/lucideIcons.ts'), 'utf8')
    const mdiBytes = Buffer.byteLength(readAppFile('app/utils/mdiIcons.ts'), 'utf8')
    expect(lucideBytes + mdiBytes).toBeLessThanOrEqual(25 * 1024)
  })

  it('keeps extended icon name sets in sync with extended collections and disjoint from eager icons', async () => {
    const { lucideIconsExtended } = await import('../../app/utils/lucideIconsExtended')
    const { mdiIconsExtended } = await import('../../app/utils/mdiIconsExtended')

    const eagerLucideNames = new Set([
      ...Object.keys(lucideIcons.icons),
      ...Object.keys(lucideIcons.aliases ?? {})
    ])
    const actualExtendedLucideNames = new Set([
      ...Object.keys(lucideIconsExtended.icons),
      ...Object.keys(lucideIconsExtended.aliases ?? {})
    ])

    expect([...extendedLucideIconNames].sort()).toEqual([...actualExtendedLucideNames].sort())
    for (const name of extendedLucideIconNames) {
      expect(eagerLucideNames.has(name), `Duplicate Lucide icon ${name}`).toBe(false)
    }

    const eagerMdiNames = new Set(Object.keys(mdiIcons.icons))
    const actualExtendedMdiNames = new Set(Object.keys(mdiIconsExtended.icons))

    expect([...extendedMdiIconNames].sort()).toEqual([...actualExtendedMdiNames].sort())
    for (const name of extendedMdiIconNames) {
      expect(eagerMdiNames.has(name), `Duplicate MDI icon ${name}`).toBe(false)
    }
  })
})

describe('useAuthDialogSync before AuthDialog loads', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    sessionState.currentUser.value = null
    sessionState.isAuthenticated.value = false
    sessionState.bootRefreshPending.value = false
    const dialog = useAuthDialog()
    dialog.closeAuthDialog()
    dialog.dismissedPath.value = ''
  })

  it('syncs route auth query and post-login role redirect without mounting AuthDialog', async () => {
    setMockRoute({ path: '/', query: {} })
    const Host = defineComponent({
      setup() {
        useAuthDialogSync()
        return () => h('div')
      }
    })
    const wrapper = mount(Host)

    setMockRoute({ path: '/', query: { auth: 'login', redirect: '/creator/content' } })
    await nextTick()
    expect(useAuthDialog().authDialog.value).toEqual({
      open: true,
      mode: 'login',
      redirect: '/creator/content'
    })

    sessionState.currentUser.value = { id: '42', role: 'USER' }
    sessionState.isAuthenticated.value = true
    await nextTick()
    expect(useAuthDialog().authDialog.value.open).toBe(false)
    expect(navigateTo).toHaveBeenCalledWith('/creator/content', { replace: true })

    wrapper.unmount()
  })
})

describe('lazy extended Lucide icon loading', () => {
  it('loads extended Lucide icons on demand via local chunk with zero network fetch calls', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const sampleExtended = [...extendedLucideIconNames][0]
    expect(sampleExtended).toBeTruthy()

    const { default: UIcon } = await import('../../app/components/ui/UIcon.vue')
    const { resolveLocalIconName } = await import('../../app/utils/iconRegistry')

    const movedSamples = [
      `i-lucide-${sampleExtended}`,
      'i-lucide-arrow-right',
      'i-lucide-loader-2',
      'i-lucide-check-circle-2',
      'i-lucide-more-horizontal'
    ]

    for (const iconName of movedSamples) {
      expect(resolveLocalIconName(iconName)).toBe(`lucide:${iconName.replace(/^i-lucide-/, '')}`)
    }

    const wrappers = movedSamples.map(iconName => mount(UIcon, {
      props: { name: iconName }
    }))
    await vi.dynamicImportSettled()
    await flushPromises()

    for (const wrapper of wrappers) {
      const svg = wrapper.get('svg')
      expect(svg.element.children.length).toBeGreaterThan(0)
      expect(svg.html()).toContain('currentColor')
    }
    expect(fetchSpy).not.toHaveBeenCalled()

    for (const wrapper of wrappers) wrapper.unmount()
    fetchSpy.mockRestore()
  })
})

describe('lazy extended MDI icon loading', () => {
  it('loads extended MDI icons on demand via local chunk with zero network fetch calls', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const sampleExtendedMdi = [...extendedMdiIconNames][0]
    expect(sampleExtendedMdi).toBeTruthy()

    const { default: UIcon } = await import('../../app/components/ui/UIcon.vue')
    const { resolveLocalIconName } = await import('../../app/utils/iconRegistry')

    expect(resolveLocalIconName(`i-mdi-${sampleExtendedMdi}`)).toBe(`mdi:${sampleExtendedMdi}`)
    expect(resolveLocalIconName('i-mdi-android')).toBe('mdi:android')
    expect(resolveLocalIconName('i-mdi-play')).toBe('mdi:play')
    expect(resolveLocalIconName('i-mdi-view-dashboard')).toBe('mdi:view-dashboard')

    const directWrapper = mount(UIcon, {
      props: { name: `i-mdi-${sampleExtendedMdi}` }
    })
    const movedPlatformWrapper = mount(UIcon, {
      props: { name: 'i-mdi-android' }
    })
    const dashboardWrapper = mount(UIcon, {
      props: { name: 'i-mdi-view-dashboard' }
    })
    await vi.dynamicImportSettled()
    await flushPromises()

    for (const wrapper of [directWrapper, movedPlatformWrapper, dashboardWrapper]) {
      const svg = wrapper.get('svg')
      expect(svg.element.children.length).toBeGreaterThan(0)
      expect(svg.html()).toContain('currentColor')
    }
    expect(fetchSpy).not.toHaveBeenCalled()

    directWrapper.unmount()
    movedPlatformWrapper.unmount()
    dashboardWrapper.unmount()
    fetchSpy.mockRestore()
  })
})
