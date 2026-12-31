<script setup lang="ts">
/**
 * 主题编辑器：贴在右边的抽屉，不挡住页面——改什么整站就实时变成什么样，也可以一边改一边去别的页面看。
 *
 * 上面是几套预设（只换外观，不动自己排好的布局），中间按配色、背景、文字、布局、首页分页，
 * 底下保存或放弃。有没保存的改动时关抽屉、关标签页都会先问一句。
 * 「看看效果」先把抽屉收起来看整页（手机上抽屉占满屏幕，全靠它看改动），右下角一个按钮回到编辑。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from '#imports'
import ModalDialog from '../ui/ModalDialog.vue'
import ThemeBackgroundSection from './sections/ThemeBackgroundSection.vue'
import ThemeHomeSection from './sections/ThemeHomeSection.vue'
import ThemeLayoutSection from './sections/ThemeLayoutSection.vue'
import ThemePaletteSection from './sections/ThemePaletteSection.vue'
import ThemeTypographySection from './sections/ThemeTypographySection.vue'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useThemeEditor } from '../../composables/theme/useThemeEditor'
import { useMaterialWebGroups } from '../../composables/ui/useMaterialWebGroups'
import { applyPreset, THEME_PRESETS } from '../../features/theme/model/presets'
import { defaultThemeSettings } from '../../features/theme/model/settings'

const SECTIONS = ['palette', 'background', 'typography', 'layout', 'home'] as const
type Section = (typeof SECTIONS)[number]

const { t } = useI18n()
const editor = useThemeEditor()
const draft = editor.draft
const section = ref<Section>('palette')
const confirmingClose = ref(false)
const confirmingReset = ref(false)
/** 暂时收起抽屉看整页；草稿照样生效 */
const peeking = ref(false)

watch(editor.open, (open) => { if (!open) peeking.value = false })
useMaterialWebGroups(
  ['chips', 'outlined-button', 'outlined-text-field', 'select', 'slider', 'switch', 'tabs'],
  () => Boolean(editor.open.value && draft.value)
)

const sectionIndex = computed(() => SECTIONS.indexOf(section.value))

function onTabChange(event: Event) {
  const index = (event.target as EventTarget & { activeTabIndex?: number }).activeTabIndex ?? 0
  section.value = SECTIONS[index] ?? 'palette'
}

function requestClose() {
  if (editor.dirty.value) confirmingClose.value = true
  else editor.discard()
}

async function saveAndClose() {
  confirmingClose.value = false
  await editor.save()
}

function discardAndClose() {
  confirmingClose.value = false
  editor.discard()
}

/** 回到站点默认的样子（布局也恢复），保存之后才生效。 */
function resetToSiteDefault() {
  confirmingReset.value = false
  editor.replace(defaultThemeSettings())
}

// 退出登录、换了账号：草稿是上一个人的，直接作废（不问，也不存）
watch(useAuthSession().sessionKey, () => {
  confirmingClose.value = false
  confirmingReset.value = false
  if (editor.open.value) editor.discard()
})

function onKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape' || !editor.open.value || confirmingClose.value || confirmingReset.value) return
  if (peeking.value) peeking.value = false
  else requestClose()
}

function warnBeforeUnload(event: BeforeUnloadEvent) {
  if (editor.dirty.value) event.preventDefault()
}

let unloadBound = false
function syncUnloadGuard(dirty: boolean) {
  if (typeof window === 'undefined') return
  if (dirty && !unloadBound) {
    window.addEventListener('beforeunload', warnBeforeUnload)
    unloadBound = true
  } else if (!dirty && unloadBound) {
    window.removeEventListener('beforeunload', warnBeforeUnload)
    unloadBound = false
  }
}

watch(editor.dirty, syncUnloadGuard, { immediate: true })

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  syncUnloadGuard(false)
})
</script>

<template>
  <Transition name="theme-editor">
    <aside
      v-if="editor.open.value && draft"
      v-show="!peeking"
      data-testid="theme-editor"
      role="complementary"
      :aria-label="t('theme.editor.title')"
      class="theme-editor fixed inset-y-0 right-0 z-[60] flex w-full flex-col bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface)] sm:w-[25rem]"
    >
      <header class="flex items-start gap-3 border-b border-[var(--md-sys-color-outline-variant)] px-5 py-4">
        <UIcon name="i-lucide-palette" class="mt-0.5 size-6 shrink-0 text-[var(--md-sys-color-primary)]" />
        <div class="min-w-0 flex-1">
          <h2 class="text-base font-bold">
            {{ t('theme.editor.title') }}
          </h2>
          <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('theme.editor.subtitle') }}
          </p>
        </div>
        <md-icon-button data-testid="theme-editor-peek" :aria-label="t('theme.editor.peek')" :title="t('theme.editor.peek')" @click="peeking = true">
          <UIcon name="i-lucide-eye" class="size-5" />
        </md-icon-button>
        <md-icon-button data-testid="theme-editor-close" :aria-label="t('theme.editor.close')" @click="requestClose">
          <UIcon name="i-lucide-x" class="size-5" />
        </md-icon-button>
      </header>

      <div class="border-b border-[var(--md-sys-color-outline-variant)] px-5 py-3">
        <p class="mb-2 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('theme.editor.presets') }}
        </p>
        <div class="flex gap-2 overflow-x-auto pb-1">
          <md-assist-chip
            v-for="preset in THEME_PRESETS"
            :key="preset.key"
            :data-testid="`theme-preset-${preset.key}`"
            :label="t(`theme.presets.${preset.key}`)"
            @click="editor.replace(applyPreset(draft, preset))"
          />
        </div>
      </div>

      <md-tabs data-testid="theme-editor-tabs" :active-tab-index="sectionIndex" :aria-label="t('theme.editor.sections')" @change="onTabChange">
        <md-secondary-tab v-for="key in SECTIONS" :key="key" :data-testid="`theme-editor-tab-${key}`">
          {{ t(`theme.editor.tabs.${key}`) }}
        </md-secondary-tab>
      </md-tabs>

      <div class="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        <ThemePaletteSection v-if="section === 'palette'" v-model:palette="draft.palette" />
        <ThemeBackgroundSection v-else-if="section === 'background'" v-model:background="draft.background" :palette="draft.palette" />
        <ThemeTypographySection
          v-else-if="section === 'typography'"
          v-model:font="draft.font"
          v-model:scale="draft.scale"
          v-model:corners="draft.corners"
        />
        <ThemeLayoutSection v-else-if="section === 'layout'" v-model:sidebar="draft.sidebar" v-model:topbar="draft.topbar" />
        <ThemeHomeSection v-else v-model:home="draft.home" />
      </div>

      <footer class="flex flex-wrap items-center gap-2 border-t border-[var(--md-sys-color-outline-variant)] px-5 py-3">
        <md-text-button data-testid="theme-editor-reset" @click="confirmingReset = true">
          {{ t('theme.editor.reset') }}
        </md-text-button>
        <span class="flex-1" />
        <md-outlined-button data-testid="theme-editor-discard" :disabled="editor.busy.value || undefined" @click="editor.discard()">
          {{ t('theme.editor.discard') }}
        </md-outlined-button>
        <md-filled-button data-testid="theme-editor-save" :disabled="editor.busy.value || undefined" @click="editor.save()">
          {{ editor.busy.value ? t('theme.editor.saving') : t('theme.editor.save') }}
        </md-filled-button>
      </footer>
    </aside>
  </Transition>

  <md-filled-button
    v-if="editor.open.value && draft && peeking"
    data-testid="theme-editor-resume"
    class="theme-editor-resume fixed bottom-20 right-6 z-[60]"
    @click="peeking = false"
  >
    {{ t('theme.editor.resume') }}
  </md-filled-button>

  <ModalDialog :open="confirmingClose" data-testid="theme-editor-close-dialog" icon="i-lucide-triangle-alert" :title="t('theme.editor.unsavedTitle')" @close="confirmingClose = false">
    <p class="ui-dialog-lead">
      {{ t('theme.editor.unsavedMessage') }}
    </p>
    <template #actions>
      <button type="button" data-testid="theme-editor-close-discard" class="ui-dialog-btn ui-dialog-btn--text" @click="discardAndClose">
        {{ t('theme.editor.discard') }}
      </button>
      <button type="button" data-testid="theme-editor-close-stay" class="ui-dialog-btn ui-dialog-btn--text" @click="confirmingClose = false">
        {{ t('theme.editor.keepEditing') }}
      </button>
      <button type="button" data-testid="theme-editor-close-save" class="ui-dialog-btn ui-dialog-btn--primary" @click="saveAndClose">
        {{ t('theme.editor.save') }}
      </button>
    </template>
  </ModalDialog>

  <ModalDialog :open="confirmingReset" data-testid="theme-editor-reset-dialog" icon="i-lucide-rotate-ccw" :title="t('theme.editor.resetTitle')" @close="confirmingReset = false">
    <p class="ui-dialog-lead">
      {{ t('theme.editor.resetMessage') }}
    </p>
    <template #actions>
      <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="confirmingReset = false">
        {{ t('common.cancel') }}
      </button>
      <button type="button" data-testid="theme-editor-reset-confirm" class="ui-dialog-btn ui-dialog-btn--danger" @click="resetToSiteDefault">
        {{ t('theme.editor.reset') }}
      </button>
    </template>
  </ModalDialog>
</template>

<style scoped>
.theme-editor {
  box-shadow: -4px 0 16px rgb(0 0 0 / 0.12);
}

.theme-editor-resume {
  box-shadow: 0 4px 12px rgb(0 0 0 / 0.2);
}

.theme-editor-enter-active,
.theme-editor-leave-active {
  transition: transform 320ms var(--md-motion-emphasized-decelerate);
}

.theme-editor-leave-active {
  transition-duration: 200ms;
  transition-timing-function: var(--md-motion-emphasized-accelerate);
}

.theme-editor-enter-from,
.theme-editor-leave-to {
  transform: translateX(100%);
}

@media (prefers-reduced-motion: reduce) {
  .theme-editor-enter-active,
  .theme-editor-leave-active {
    transition: none;
  }
}
</style>
