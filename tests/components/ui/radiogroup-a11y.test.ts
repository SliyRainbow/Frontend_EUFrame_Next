import { flushPromises, mount } from '@vue/test-utils'
import { nextTick, ref } from 'vue'
import { resetNuxtImportMocks } from '#imports'
import GalleryImageEditor from '../../../app/components/content/editor/GalleryImageEditor.vue'
import ForumTopicEditor from '../../../app/components/forum/ForumTopicEditor.vue'
import ProductSkuWorkspaceSection from '../../../app/components/merchant/ProductSkuWorkspaceSection.vue'
import ThemeOptionChips from '../../../app/components/theme/ThemeOptionChips.vue'
import ThemeTypographySection from '../../../app/components/theme/sections/ThemeTypographySection.vue'
import EvaluationStars from '../../../app/components/commerce/EvaluationStars.vue'
import { createEmptySkuRow, type ProductVariantMode } from '../../../app/features/commerce/model/merchantProductEditor'
import type { GalleryLayout } from '../../../app/features/content/model/draft'
import type { Corners, ThemeFont } from '../../../app/features/theme/model/settings'

vi.mock('../../../app/composables/content/useGalleryImageUploads', async () => {
  const { ref: vueRef } = await import('vue')
  return {
    useGalleryImageUploads: () => ({
      pending: vueRef([]),
      rejection: vueRef(null),
      add: vi.fn(),
      retry: vi.fn(),
      dismiss: vi.fn(),
      clearRejection: vi.fn(),
      previewFor: () => undefined
    })
  }
})

vi.mock('../../../app/composables/auth/useAuthSession', async () => {
  const { ref: vueRef } = await import('vue')
  return {
    useAuthSession: () => ({
      sessionKey: vueRef('user-1'),
      isAuthenticated: vueRef(true),
      isBackoffice: vueRef(false)
    })
  }
})

vi.mock('../../../app/composables/forum/useForumBoards', async () => {
  const { ref: vueRef } = await import('vue')
  return {
    useForumBoards: () => ({
      boards: vueRef([{ slug: 'general', name: 'General' }]),
      load: async () => {}
    })
  }
})

vi.mock('../../../app/composables/ui/useFileUpload', async () => {
  const { ref: vueRef } = await import('vue')
  return {
    useFileUpload: () => ({
      uploading: vueRef(false),
      accept: vueRef('.png'),
      upload: vi.fn()
    })
  }
})

vi.mock('../../../app/composables/system/useUploadPolicy', () => ({
  useUploadPolicy: () => ({
    accept: () => 'image/*',
    hint: () => ''
  })
}))

const commonStubs = {
  UIcon: { props: ['name'], template: '<span />' },
  UMdSelect: { props: ['modelValue', 'testId'], template: '<div :data-testid="testId" />' },
  MediaAssetLibraryDialog: { template: '<div />' },
  ForumSubjectPicker: { props: ['modelValue'], template: '<input />' },
  ClientOnly: { template: '<slot />' },
  ContentRichTextEditor: { props: ['modelValue'], template: '<textarea />' },
  SkuImagePicker: { template: '<div />' },
  ThemeRangeField: { props: ['modelValue', 'testId'], template: '<div :data-testid="testId" />' }
}

describe('Radiogroup keyboard navigation & focus sync across all six components', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
  })

  it('GalleryImageEditor supports roving tabindex, arrow keys, and DOM focus sync on layout options', async () => {
    const layout = ref<GalleryLayout>('MASONRY')
    const wrapper = mount({
      components: { GalleryImageEditor },
      setup() {
        return { layout }
      },
      template: `<GalleryImageEditor :images="[]" :layout="layout" cover-asset-id="" :issues="[]" @update:layout="layout = $event" />`
    }, { global: { stubs: commonStubs }, attachTo: document.body })

    const group = wrapper.get('[role="radiogroup"]')
    const masonry = wrapper.get('[data-testid="gallery-layout-masonry"]')
    const grid = wrapper.get('[data-testid="gallery-layout-grid"]')
    const slideshow = wrapper.get('[data-testid="gallery-layout-slideshow"]')

    expect(masonry.attributes('tabindex')).toBe('0')
    expect(grid.attributes('tabindex')).toBe('-1')
    expect(slideshow.attributes('tabindex')).toBe('-1')
    expect(masonry.attributes('aria-checked')).toBe('true')

    await group.trigger('keydown', { key: 'ArrowRight' })
    await nextTick()
    expect(layout.value).toBe('GRID')
    expect(grid.attributes('aria-checked')).toBe('true')
    expect(grid.attributes('tabindex')).toBe('0')
    expect(masonry.attributes('tabindex')).toBe('-1')
    expect(document.activeElement).toBe(grid.element)

    await group.trigger('keydown', { key: 'End' })
    await nextTick()
    expect(layout.value).toBe('SLIDESHOW')
    expect(document.activeElement).toBe(slideshow.element)

    // Wraps back to first option
    await group.trigger('keydown', { key: 'ArrowDown' })
    await nextTick()
    expect(layout.value).toBe('MASONRY')
    expect(document.activeElement).toBe(masonry.element)

    wrapper.unmount()
  })

  it('ForumTopicEditor supports roving tabindex, arrow keys, and DOM focus sync on poll mode options', async () => {
    const wrapper = mount(ForumTopicEditor, {
      props: { initialPoll: true },
      global: { stubs: commonStubs },
      attachTo: document.body
    })
    await flushPromises()

    const group = wrapper.get('[role="radiogroup"]')
    const single = wrapper.get('[data-testid="editor-poll-kind-single"]')
    const multiple = wrapper.get('[data-testid="editor-poll-kind-multiple"]')
    const pk = wrapper.get('[data-testid="editor-poll-kind-pk"]')

    expect(single.attributes('tabindex')).toBe('0')
    expect(multiple.attributes('tabindex')).toBe('-1')
    expect(pk.attributes('tabindex')).toBe('-1')
    expect(single.attributes('aria-checked')).toBe('true')

    await group.trigger('keydown', { key: 'ArrowRight' })
    await nextTick()
    expect(multiple.attributes('aria-checked')).toBe('true')
    expect(multiple.attributes('tabindex')).toBe('0')
    expect(single.attributes('tabindex')).toBe('-1')
    expect(document.activeElement).toBe(multiple.element)

    await group.trigger('keydown', { key: 'ArrowLeft' })
    await nextTick()
    expect(single.attributes('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(single.element)

    // Wrap around backward to PK
    await group.trigger('keydown', { key: 'ArrowUp' })
    await nextTick()
    expect(pk.attributes('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(pk.element)

    wrapper.unmount()
  })

  it('ProductSkuWorkspaceSection navigates variant modes and blocks selection/focus when disabled', async () => {
    const mode = ref<ProductVariantMode>('SINGLE')
    const disabled = ref(false)
    const wrapper = mount({
      components: { ProductSkuWorkspaceSection },
      setup() {
        return {
          mode,
          disabled,
          singleSku: createEmptySkuRow(''),
          multiSkus: [createEmptySkuRow('')]
        }
      },
      template: `
        <ProductSkuWorkspaceSection
          :variant-mode="mode"
          :single-sku="singleSku"
          :multi-skus="multiSkus"
          :gallery-urls="[]"
          :disabled="disabled"
          @update:variant-mode="mode = $event"
        />
      `
    }, { global: { stubs: commonStubs }, attachTo: document.body })

    const group = wrapper.get('[role="radiogroup"]')
    const singleBtn = wrapper.get('[data-testid="product-variant-mode-single"]')
    const multipleBtn = wrapper.get('[data-testid="product-variant-mode-multiple"]')

    expect(singleBtn.attributes('tabindex')).toBe('0')
    expect(multipleBtn.attributes('tabindex')).toBe('-1')

    await group.trigger('keydown', { key: 'ArrowRight' })
    await nextTick()
    expect(mode.value).toBe('MULTIPLE')
    expect(multipleBtn.attributes('aria-checked')).toBe('true')
    expect(multipleBtn.attributes('tabindex')).toBe('0')
    expect(singleBtn.attributes('tabindex')).toBe('-1')
    expect(document.activeElement).toBe(multipleBtn.element)

    // Disable the workspace: arrow keys must not switch mode or move focus
    disabled.value = true
    await nextTick()
    expect(singleBtn.attributes('tabindex')).toBe('-1')
    expect(multipleBtn.attributes('tabindex')).toBe('-1')

    ;(document.activeElement as HTMLElement | null)?.blur()
    await group.trigger('keydown', { key: 'ArrowLeft' })
    await nextTick()
    expect(mode.value).toBe('MULTIPLE')
    expect(document.activeElement).not.toBe(singleBtn.element)

    wrapper.unmount()
  })

  it('ThemeOptionChips syncs v-model, aria-checked, roving tabindex, and focus across native radio button chips', async () => {
    const model = ref<'sharp' | 'rounded' | 'pill'>('sharp')
    const wrapper = mount({
      components: { ThemeOptionChips },
      setup() {
        return {
          model,
          options: [
            { value: 'sharp', label: 'Sharp' },
            { value: 'rounded', label: 'Rounded' },
            { value: 'pill', label: 'Pill' }
          ] as const
        }
      },
      template: `<ThemeOptionChips v-model="model" :options="options" label="Corners" test-id-prefix="corners" />`
    }, { global: { stubs: commonStubs }, attachTo: document.body })

    expect(wrapper.findAll('md-filter-chip')).toHaveLength(0)
    expect(wrapper.findAll('md-chip-set')).toHaveLength(0)

    const chipGroup = wrapper.get('div[role="radiogroup"]')
    const sharp = wrapper.get('button[role="radio"][data-testid="corners-sharp"]')
    const rounded = wrapper.get('button[role="radio"][data-testid="corners-rounded"]')
    const pill = wrapper.get('button[role="radio"][data-testid="corners-pill"]')

    expect(sharp.attributes('tabindex')).toBe('0')
    expect(rounded.attributes('tabindex')).toBe('-1')
    expect(pill.attributes('tabindex')).toBe('-1')
    expect(sharp.attributes('aria-checked')).toBe('true')
    expect(sharp.classes()).toContain('ui-chip--selected')
    expect(rounded.attributes('aria-checked')).toBe('false')
    expect(rounded.classes()).not.toContain('ui-chip--selected')

    await chipGroup.trigger('keydown', { key: 'ArrowRight' })
    await nextTick()
    expect(model.value).toBe('rounded')
    expect(rounded.attributes('aria-checked')).toBe('true')
    expect(rounded.classes()).toContain('ui-chip--selected')
    expect(sharp.attributes('aria-checked')).toBe('false')
    expect(sharp.classes()).not.toContain('ui-chip--selected')
    expect(rounded.attributes('tabindex')).toBe('0')
    expect(sharp.attributes('tabindex')).toBe('-1')
    expect(document.activeElement).toBe(rounded.element)

    await chipGroup.trigger('keydown', { key: 'End' })
    await nextTick()
    expect(model.value).toBe('pill')
    expect(pill.attributes('aria-checked')).toBe('true')
    expect(pill.classes()).toContain('ui-chip--selected')
    expect(document.activeElement).toBe(pill.element)

    wrapper.unmount()
  })

  it('ThemeTypographySection supports roving tabindex, arrow keys, and DOM focus sync on font options', async () => {
    const font = ref<ThemeFont>('SYSTEM')
    const scale = ref(100)
    const corners = ref<Corners>('MEDIUM')
    const wrapper = mount({
      components: { ThemeTypographySection },
      setup() {
        return { font, scale, corners }
      },
      template: `<ThemeTypographySection v-model:font="font" v-model:scale="scale" v-model:corners="corners" />`
    }, { global: { stubs: commonStubs }, attachTo: document.body })

    const fontRadiogroup = wrapper.findAll('[role="radiogroup"]')[0]!
    const defaultBtn = wrapper.get('[data-testid="theme-typography-font-default"]')
    const systemBtn = wrapper.get('[data-testid="theme-typography-font-system"]')
    const serifBtn = wrapper.get('[data-testid="theme-typography-font-serif"]')

    expect(defaultBtn.attributes('tabindex')).toBe('-1')
    expect(systemBtn.attributes('tabindex')).toBe('0')
    expect(serifBtn.attributes('tabindex')).toBe('-1')
    expect(systemBtn.attributes('aria-checked')).toBe('true')

    await fontRadiogroup.trigger('keydown', { key: 'ArrowDown' })
    await nextTick()
    expect(font.value).toBe('SERIF')
    expect(serifBtn.attributes('aria-checked')).toBe('true')
    expect(serifBtn.attributes('tabindex')).toBe('0')
    expect(systemBtn.attributes('tabindex')).toBe('-1')
    expect(document.activeElement).toBe(serifBtn.element)

    await fontRadiogroup.trigger('keydown', { key: 'Home' })
    await nextTick()
    expect(font.value).toBe('DEFAULT')
    expect(document.activeElement).toBe(defaultBtn.element)

    wrapper.unmount()
  })

  it('EvaluationStars clamps 1-5 without wrapping and moves DOM focus to newly checked star button', async () => {
    const score = ref(2)
    const wrapper = mount({
      components: { EvaluationStars },
      setup() {
        return { score }
      },
      template: `<EvaluationStars :score="score" editable @update:score="score = $event" />`
    }, { global: { stubs: commonStubs }, attachTo: document.body })

    const group = wrapper.get('[data-testid="evaluation-stars-input"]')
    const star = (n: number) => wrapper.get(`[data-testid="evaluation-star-${n}"]`)

    expect(star(2).attributes('tabindex')).toBe('0')
    expect(star(1).attributes('tabindex')).toBe('-1')
    expect(star(3).attributes('tabindex')).toBe('-1')

    await group.trigger('keydown', { key: 'ArrowRight' })
    await nextTick()
    expect(score.value).toBe(3)
    expect(star(3).attributes('aria-checked')).toBe('true')
    expect(star(3).attributes('tabindex')).toBe('0')
    expect(star(2).attributes('tabindex')).toBe('-1')
    expect(document.activeElement).toBe(star(3).element)

    await group.trigger('keydown', { key: 'End' })
    await nextTick()
    expect(score.value).toBe(5)
    expect(document.activeElement).toBe(star(5).element)

    // Clamps at 5 (no wrap)
    await group.trigger('keydown', { key: 'ArrowRight' })
    await nextTick()
    expect(score.value).toBe(5)
    expect(document.activeElement).toBe(star(5).element)

    await group.trigger('keydown', { key: 'Home' })
    await nextTick()
    expect(score.value).toBe(1)
    expect(document.activeElement).toBe(star(1).element)

    // Clamps at 1 (no wrap)
    await group.trigger('keydown', { key: 'ArrowDown' })
    await nextTick()
    expect(score.value).toBe(1)
    expect(document.activeElement).toBe(star(1).element)

    wrapper.unmount()
  })
})
