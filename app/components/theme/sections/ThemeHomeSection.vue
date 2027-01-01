<script setup lang="ts">
/**
 * 首页：顶部横幅（标准、矮一些或不要，换图、写自己的标题）、信息流频道的先后与显隐、先看哪个，
 * 以及宽屏上每行几列。改的时候可以直接去首页看效果，编辑器不会关。
 */
import { computed, ref } from 'vue'
import { useI18n, useRouter } from '#imports'
import ThemeOptionChips from '../ThemeOptionChips.vue'
import ThemeOrderList from '../ThemeOrderList.vue'
import { useSiteSettings } from '../../../composables/system/useSiteSettings'
import { useFileUpload } from '../../../composables/ui/useFileUpload'
import { HOME_FEEDS, visibleFeeds } from '../../../features/theme/model/layout'
import {
  COLUMNS_RANGE,
  HERO_DISPLAYS,
  HERO_SUBTITLE_MAX_LENGTH,
  HERO_TITLE_MAX_LENGTH,
  isThemeImageUrl,
  type HeroDisplay,
  type HomeHero,
  type HomeLayout
} from '../../../features/theme/model/settings'
import { isAbortError } from '../../../utils/abortError'
import { textOf } from '../../../utils/controlValue'
import { resolveErrorMessage } from '../../../utils/errorMessage'

const home = defineModel<HomeLayout>('home', { required: true })

const { t } = useI18n()
const router = useRouter()
const siteSettings = useSiteSettings()
const uploader = useFileUpload()
const fileInput = ref<HTMLInputElement | null>(null)
const uploadError = ref<string | null>(null)

/** 频道的文案键（与首页标签同一份） */
const FEED_LABELS: Record<(typeof HOME_FEEDS)[number], string> = {
  recommended: 'home.recommended',
  latest: 'home.latest',
  following: 'home.following'
}

const displayOptions = computed(() => HERO_DISPLAYS.map(value => ({ value, label: t(`theme.home.displays.${value}`) })))
const feedEntries = computed(() => HOME_FEEDS.map(key => ({ key, label: t(FEED_LABELS[key]) })))
const initialOptions = computed(() => visibleFeeds(home.value.feeds).map(key => ({ value: key, label: t(FEED_LABELS[key]) })))
const initial = computed(() => {
  const shown = visibleFeeds(home.value.feeds)
  return shown.find(key => key === home.value.feeds.initial) ?? shown[0]!
})
const columnOptions = computed(() => Array.from(
  { length: COLUMNS_RANGE.max - COLUMNS_RANGE.min + 1 },
  (_, index) => ({ value: COLUMNS_RANGE.min + index, label: t('theme.home.columnsOption', { count: COLUMNS_RANGE.min + index }) })
))
/** 地址已过 isThemeImageUrl（不含引号、括号、空白），未单独上传个人横幅时与首页保持一致优先使用站点配置的 homeHeroUrl。 */
const defaultHeroImage = computed(() => {
  const configured = siteSettings.site.value.homeHeroUrl?.trim()
  return configured && isThemeImageUrl(configured) ? configured : '/home/hero.png'
})
const heroPreview = computed(() => `url("${home.value.hero.image ?? defaultHeroImage.value}")`)

function updateHero(patch: Partial<HomeHero>) {
  home.value = { ...home.value, hero: { ...home.value.hero, ...patch } }
}

function updateFeeds(patch: Partial<HomeLayout['feeds']>) {
  home.value = { ...home.value, feeds: { ...home.value.feeds, ...patch } }
}

function pickImage() {
  if (uploader.uploading.value) return
  uploadError.value = null
  fileInput.value?.click()
}

async function onFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  try {
    // 主题只给自己看，用到的图也只给自己看
    const url = await uploader.upload(file, { visibility: 'private' })
    if (!isThemeImageUrl(url)) throw new Error(t('theme.background.imageRejected'))
    updateHero({ image: url })
  } catch (reason) {
    if (isAbortError(reason)) return
    uploadError.value = resolveErrorMessage(reason, t, 'theme.background.uploadFailed')
  }
}
</script>

<template>
  <section data-testid="theme-home-section" class="space-y-6">
    <div class="space-y-3">
      <p class="text-sm font-medium text-[var(--md-sys-color-on-surface)]">
        {{ t('theme.home.hero') }}
      </p>
      <ThemeOptionChips
        :model-value="home.hero.display"
        :options="displayOptions"
        :label="t('theme.home.hero')"
        test-id-prefix="theme-home-display"
        @update:model-value="(display: HeroDisplay) => updateHero({ display })"
      />
      <template v-if="home.hero.display !== 'HIDDEN'">
        <div data-testid="theme-home-hero-preview" class="h-20 rounded-[var(--md-sys-shape-medium)] bg-cover bg-center" :style="{ backgroundImage: heroPreview }" />
        <input ref="fileInput" data-testid="theme-home-hero-file" type="file" class="hidden" :accept="uploader.accept.value" @change="onFile">
        <div class="flex flex-wrap gap-2">
          <md-outlined-button data-testid="theme-home-hero-upload" :disabled="uploader.uploading.value || undefined" @click="pickImage">
            {{ uploader.uploading.value ? t('theme.background.uploading') : t('theme.home.heroImage') }}
          </md-outlined-button>
          <md-text-button v-if="home.hero.image" data-testid="theme-home-hero-default-image" @click="updateHero({ image: null })">
            {{ t('theme.home.heroDefaultImage') }}
          </md-text-button>
        </div>
        <p v-if="uploadError" role="alert" class="text-sm text-[var(--md-sys-color-error)]">
          {{ uploadError }}
        </p>
        <md-outlined-text-field
          data-testid="theme-home-hero-title"
          class="w-full"
          :label="t('theme.home.heroTitle')"
          :placeholder="t('home.heroTitle')"
          :value="home.hero.title ?? ''"
          :maxlength="HERO_TITLE_MAX_LENGTH"
          @input="updateHero({ title: textOf($event) || null })"
        />
        <md-outlined-text-field
          data-testid="theme-home-hero-subtitle"
          class="w-full"
          :label="t('theme.home.heroSubtitle')"
          :placeholder="t('home.heroSubtitle')"
          :value="home.hero.subtitle ?? ''"
          :maxlength="HERO_SUBTITLE_MAX_LENGTH"
          @input="updateHero({ subtitle: textOf($event) || null })"
        />
      </template>
    </div>

    <div class="space-y-3">
      <p class="text-sm font-medium text-[var(--md-sys-color-on-surface)]">
        {{ t('theme.home.feeds') }}
      </p>
      <ThemeOrderList
        :entries="feedEntries"
        :order="home.feeds.order"
        :hidden="home.feeds.hidden"
        :min-visible="1"
        test-id-prefix="theme-home-feed"
        @update:order="order => updateFeeds({ order })"
        @update:hidden="hidden => updateFeeds({ hidden })"
      />
      <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('theme.home.initialFeed') }}
      </p>
      <ThemeOptionChips
        :model-value="initial"
        :options="initialOptions"
        :label="t('theme.home.initialFeed')"
        test-id-prefix="theme-home-initial"
        @update:model-value="initial => updateFeeds({ initial })"
      />
    </div>

    <div class="space-y-2">
      <p class="text-sm font-medium text-[var(--md-sys-color-on-surface)]">
        {{ t('theme.home.columns') }}
      </p>
      <ThemeOptionChips
        :model-value="home.columns"
        :options="columnOptions"
        :label="t('theme.home.columns')"
        test-id-prefix="theme-home-columns"
        @update:model-value="columns => (home = { ...home, columns })"
      />
    </div>

    <md-outlined-button data-testid="theme-home-visit" @click="router.push('/')">
      {{ t('theme.home.visit') }}
    </md-outlined-button>
  </section>
</template>
