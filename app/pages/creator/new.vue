<script setup lang="ts">
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { definePageMeta, useI18n, useRoute, useRouter } from '#imports'
import { useSeo } from '../../composables/ui/useSeo'
import { useSiteSettings } from '../../composables/system/useSiteSettings'
import { isCreatorPublishTypeEnabled } from '../../features/system/model/sitePolicy'
import { createSameLayoutPageTransition } from '../../utils/routeTransition'
import { CONTENT_DRAFT_TYPES, createContentDraft, isContentDraftType, type ContentDraftType } from '../../features/content/model/draft'
import { CONTENT_TYPE_ICONS } from '../../features/content/presentation/typeIcons'

const ContentEditorShell = defineAsyncComponent(() => import('../../components/content/editor/ContentEditorShell.vue'))
const ForumTopicEditor = defineAsyncComponent(() => import('../../components/forum/ForumTopicEditor.vue'))

definePageMeta({ layout: 'default', layoutProps: { mode: 'creator' }, middleware: 'auth' })

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const siteSettings = useSiteSettings()
const draft = ref<ReturnType<typeof createContentDraft> | null>(null)
const editorHeading = ref<HTMLElement | null>(null)
const ALL_PICKER_TYPES = [...CONTENT_DRAFT_TYPES, 'FORUM'] as const
const pickerTypes = computed(() =>
  ALL_PICKER_TYPES.filter(type => isCreatorPublishTypeEnabled(type, siteSettings.modules.value))
)
const pickerIcon = (type: ContentDraftType | 'FORUM') => type === 'FORUM' ? 'i-lucide-messages-square' : CONTENT_TYPE_ICONS[type]

useSeo({
  title: () => t('creator.new.seoTitle'),
  description: () => t('creator.new.seoDescription'),
  robots: 'noindex,follow'
})

/** 论坛帖不走 content 草稿模型，仅通过 query 切到独立的发帖表单（编辑已有帖子时即使模块暂停仍可查看草稿）。 */
const isForum = computed(() =>
  route.query.type === 'FORUM'
  && (Boolean(forumTopicId.value) || isCreatorPublishTypeEnabled('FORUM', siteSettings.modules.value))
)
/** ?topic=id 进入论坛帖编辑模式（我的帖子/详情页"编辑"入口）。 */
const forumTopicId = computed(() => {
  const raw = route.query.topic
  const value = Array.isArray(raw) ? raw[0] : raw
  return typeof value === 'string' && /^[1-9]\d*$/.test(value) ? value : undefined
})
const forumInitialBoard = computed(() => {
  const raw = route.query.board
  const value = Array.isArray(raw) ? raw[0] : raw
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
})
const forumInitialPoll = computed(() => {
  const raw = route.query.poll
  const value = Array.isArray(raw) ? raw[0] : raw
  return value === '1' || value === 'true'
})

// 类型选择卡与各编辑器之间的切换复用全站统一的页面过渡（?type= 变化不触发路由级动画）。
const stepTransition = createSameLayoutPageTransition(() => {})
const stepKey = computed(() => draft.value ? `editor-${draft.value.type}` : isForum.value ? 'forum' : 'picker')

function choose(type: ContentDraftType | 'FORUM') {
  void router.push({ path: '/creator/new', query: { type } })
}

watch(
  () => [route.query.type, siteSettings.modules.value] as const,
  ([value, modules]) => {
    const candidate = isContentDraftType(value) ? value : null
    const type = candidate && isCreatorPublishTypeEnabled(candidate, modules) ? candidate : null
    if (type === draft.value?.type || (!type && !draft.value)) return
    // 新小说自带第一章，标题按界面语言给出
    draft.value = type ? createContentDraft(type, { firstChapterTitle: t('creator.literature.chapters.defaultTitle', { number: 1 }) }) : null
  },
  { immediate: true }
)

function focusEditorHeading() {
  editorHeading.value?.focus({ preventScroll: true })
}

function saved(articleId: string) {
  void router.replace(`/creator/${articleId}`)
}
</script>

<template>
  <div data-testid="creator-new-page" class="relative overflow-x-clip">
    <Transition v-bind="stepTransition" @after-enter="focusEditorHeading">
      <div :key="stepKey" data-testid="creator-new-stage">
        <section v-if="!draft && !isForum" data-testid="creator-type-picker" class="mx-auto max-w-3xl py-4 sm:py-8">
          <button type="button" class="mb-5 inline-flex h-10 items-center gap-2 rounded-full px-3 text-sm font-medium text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)]" @click="router.push('/creator')">
            <UIcon name="i-lucide-arrow-left" class="size-4" />
            {{ t('creator.actions.back') }}
          </button>
          <header class="mb-6">
            <h1 class="text-2xl font-bold">
              {{ t('creator.new.title') }}
            </h1>
            <p class="mt-2 text-sm text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('creator.new.description') }}
            </p>
          </header>
          <div class="grid gap-4 sm:grid-cols-2">
            <button v-for="type in pickerTypes" :key="type" :data-testid="`creator-type-${type.toLowerCase()}`" type="button" class="group flex min-h-40 flex-col items-start justify-between rounded-lg bg-[var(--md-sys-color-surface-container-lowest)] p-5 text-left transition-colors motion-reduce:transition-none hover:bg-[var(--md-sys-color-surface-container-low)]" @click="choose(type)">
              <span class="grid size-12 place-items-center rounded-lg bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]"><UIcon :name="pickerIcon(type)" class="size-6" /></span>
              <span>
                <span class="block text-base font-semibold">{{ t(`creator.types.${type}.label`) }}</span>
                <span class="mt-1 block text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ t(`creator.types.${type}.description`) }}</span>
              </span>
            </button>
          </div>
        </section>

        <section v-else-if="isForum" data-testid="creator-forum-step">
          <ForumTopicEditor
            :key="forumTopicId ?? 'new'"
            :topic-id="forumTopicId"
            :initial-board="forumInitialBoard"
            :initial-poll="forumInitialPoll"
          />
        </section>

        <section v-else data-testid="creator-editor-step">
          <span ref="editorHeading" tabindex="-1" class="sr-only">{{ t(`creator.types.${draft!.type}.label`) }}</span>
          <ContentEditorShell :initial-draft="draft!" @saved="saved" @submitted="saved" />
        </section>
      </div>
    </Transition>
  </div>
</template>
