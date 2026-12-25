<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'
import { useSiteSettings } from '../../composables/system/useSiteSettings'
import FooterQuote from './FooterQuote.vue'

/**
 * 页脚：版权与备案信息来自站点设置（site_basic），未配置时回退到 i18n 文案；
 * 用户文档与协议说明已统一收敛至侧栏底部，PC 端页脚保持「左侧版权备案 ↔ 右侧一言」两端对齐。
 */
const { t } = useI18n()
const { site } = useSiteSettings()

const copyright = computed(() => site.value.copyright?.trim() || t('footer.copyright'))
const icpBeian = computed(() => site.value.icpBeian?.trim() || '')
const policeBeian = computed(() => site.value.policeBeian?.trim() || '')
</script>

<template>
  <footer
    data-testid="app-footer"
    class="app-footer grid min-h-12 shrink-0 items-center gap-x-6 gap-y-1 px-4 py-2 text-xs sm:px-5 lg:px-8"
  >
    <div class="app-footer__identity flex min-w-0 flex-wrap items-center justify-start gap-x-3 gap-y-1 break-words">
      <span data-testid="footer-copyright">{{ copyright }}</span>
      <a
        v-if="icpBeian"
        data-testid="footer-icp"
        href="https://beian.miit.gov.cn/"
        target="_blank"
        rel="noopener noreferrer"
        class="app-footer__registration"
      >{{ icpBeian }}</a>
      <a
        v-if="policeBeian"
        data-testid="footer-police"
        href="https://beian.mps.gov.cn/#/query/webSearch"
        target="_blank"
        rel="noopener noreferrer"
        class="app-footer__registration"
      >{{ policeBeian }}</a>
    </div>
    <FooterQuote class="app-footer__quote" />
  </footer>
</template>

<style scoped>
.app-footer {
  grid-template-columns: auto minmax(0, 1fr);
  background: transparent;
  color: var(--md-sys-color-on-surface-variant);
}

.app-footer__identity { grid-column: 1; }
.app-footer__quote {
  grid-column: 2;
  justify-self: end;
  min-width: 0;
  max-width: 100%;
}

.app-footer__registration {
  color: inherit;
  text-decoration: none;
}

.app-footer__registration:hover {
  color: var(--md-sys-color-primary);
}

.app-footer__registration:focus-visible {
  outline: 2px solid var(--md-sys-color-primary);
  outline-offset: 2px;
}

@media (max-width: 1023px) {
  .app-footer {
    grid-template-columns: minmax(0, 1fr);
    gap: 0.25rem;
    padding-top: 0.75rem;
    padding-bottom: max(0.75rem, env(safe-area-inset-bottom));
  }
  .app-footer__quote {
    grid-column: 1;
    grid-row: 1;
    justify-self: stretch;
  }
  .app-footer__identity {
    grid-column: 1;
    grid-row: 2;
    font-size: 0.6875rem;
    opacity: 0.8;
  }
}
</style>
