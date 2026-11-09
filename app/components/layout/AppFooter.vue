<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'
import { useSiteSettings } from '../../composables/system/useSiteSettings'
import { documentationRoutes } from '../../config/documentation'
import FooterQuote from './FooterQuote.vue'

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
const documentLinks = [
  { key: 'about', to: documentationRoutes.about, label: 'footer.about' },
  { key: 'privacy', to: documentationRoutes.privacy, label: 'footer.privacy' },
  { key: 'terms', to: documentationRoutes.terms, label: 'footer.terms' }
]
</script>

<template>
  <footer
    data-testid="app-footer"
    class="app-footer grid min-h-12 shrink-0 items-center gap-x-4 gap-y-1 px-4 py-2 text-xs"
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
      <span v-if="policeBeian" data-testid="footer-police">{{ policeBeian }}</span>
    </div>
    <FooterQuote class="app-footer__quote" />
    <nav class="app-footer__links" :aria-label="t('footer.navigation')">
      <NuxtLink v-for="link in documentLinks" :key="link.key" :data-testid="`footer-${link.key}`" :to="link.to" class="app-footer__link">{{ t(link.label) }}</NuxtLink>
      <a v-if="contactEmail" :href="`mailto:${contactEmail}`" class="app-footer__link">{{ t('footer.contact') }}</a>
      <NuxtLink data-testid="footer-documents" :to="documentationRoutes.index" class="app-footer__link app-footer__link--guide">
        {{ t('documentation.title') }}
      </NuxtLink>
    </nav>
  </footer>
</template>

<style scoped>
.app-footer {
  grid-template-columns: auto minmax(0, 1fr) auto;
  border-top: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 45%, transparent);
  background: var(--md-sys-color-surface);
  color: var(--md-sys-color-on-surface-variant);
}

.app-footer__identity { grid-column: 1; }
.app-footer__quote { grid-column: 2; }

.app-footer__links {
  grid-column: 3;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 0.125rem;
  min-width: 0;
  margin-left: auto;
}

.app-footer__link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 2rem;
  padding: 0.25rem 0.5rem;
  border-radius: var(--md-sys-shape-full);
  color: var(--md-sys-color-on-surface-variant);
  font-weight: 500;
  text-decoration: none;
  white-space: nowrap;
  transition: background-color 120ms ease, color 120ms ease;
}

.app-footer__link--guide {
  background: var(--md-sys-color-surface-container);
  color: var(--md-sys-color-on-surface);
}

.app-footer__link:hover,
.app-footer__link:focus-visible,
.app-footer__link[aria-current='page'] {
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
}

.app-footer__link:focus-visible,
.app-footer__registration:focus-visible {
  outline: 2px solid var(--md-sys-color-primary);
  outline-offset: 2px;
}

.app-footer__registration {
  color: inherit;
  text-decoration: none;
}

.app-footer__registration:hover {
  color: var(--md-sys-color-primary);
}

@media (max-width: 1023px) {
  .app-footer { grid-template-columns: minmax(0, 1fr); }
  .app-footer__quote { grid-column: 1; grid-row: 1; }
  .app-footer__identity { grid-column: 1; }
  .app-footer__links { grid-column: 1; }
}

@media (prefers-reduced-motion: reduce) {
  .app-footer__link { transition: none; }
}
</style>
