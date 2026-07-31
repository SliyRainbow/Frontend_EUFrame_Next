<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'
import { useSiteSettings } from '../../composables/system/useSiteSettings'

/**
 * 页脚：版权与备案信息来自站点设置（site_basic），未配置时回退到 i18n 文案。
 * 备案号仅在配置后展示，符合工信部 / 公安备案的页脚展示惯例。
 */
const { t } = useI18n()
const { site } = useSiteSettings()

const copyright = computed(() => site.value.copyright?.trim() || t('footer.copyright'))
const icpBeian = computed(() => site.value.icpBeian?.trim() || '')
const policeBeian = computed(() => site.value.policeBeian?.trim() || '')
const contactEmail = computed(() => site.value.contactEmail?.trim() || '')
</script>

<template>
  <footer
    data-testid="app-footer"
    class="flex h-10 items-center justify-between bg-slate-50 px-4 text-xs text-slate-400 dark:bg-slate-950 dark:text-slate-500"
  >
    <div class="flex items-center gap-3 truncate">
      <span data-testid="footer-copyright">{{ copyright }}</span>
      <a
        v-if="icpBeian"
        data-testid="footer-icp"
        href="https://beian.miit.gov.cn/"
        target="_blank"
        rel="noopener noreferrer"
        class="hover:text-slate-600 dark:hover:text-slate-300"
      >{{ icpBeian }}</a>
      <span v-if="policeBeian" data-testid="footer-police">{{ policeBeian }}</span>
    </div>
    <nav class="flex items-center gap-3" aria-label="Footer links">
      <span class="cursor-default">{{ t('footer.terms') }}</span>
      <span class="cursor-default">{{ t('footer.privacy') }}</span>
      <a v-if="contactEmail" :href="`mailto:${contactEmail}`">{{ t('footer.contact') }}</a>
      <span v-else class="cursor-default">{{ t('footer.contact') }}</span>
    </nav>
  </footer>
</template>
