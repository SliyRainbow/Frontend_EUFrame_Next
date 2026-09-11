<script setup lang="ts">
import { computed } from 'vue'
import { definePageMeta, useI18n } from '#imports'
import PageHeader from '../../../components/content/common/PageHeader.vue'
import { adminSettingsCatalog } from '../../../config/admin-settings-catalog'
import { useSeo } from '../../../composables/ui/useSeo'
import { useAuthSession } from '../../../composables/auth/useAuthSession'

definePageMeta({
  layout: 'admin',
  middleware: ['admin']
})

const { t } = useI18n()
const { isAdministrator } = useAuthSession()
const visibleEntries = computed(() => isAdministrator.value
  ? adminSettingsCatalog
  : adminSettingsCatalog.filter(entry => entry.id === 'announcement'))
useSeo({ title: () => t('admin.system.title'), robots: 'noindex,nofollow' })
</script>

<template>
  <section data-testid="admin-system-overview" class="space-y-5">
    <PageHeader
      icon="i-lucide-settings"
      :title="t('admin.system.title')"
      :description="t('admin.system.subtitle')"
    />

    <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <NuxtLink
        v-for="entry in visibleEntries"
        :key="entry.id"
        :to="entry.route"
        class="rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-5 transition-colors hover:bg-[var(--md-sys-color-surface-container)]"
      >
        <UIcon :name="entry.icon" class="size-5 text-blue-600 dark:text-blue-400" />
        <h2 class="mt-3 font-bold text-slate-900 dark:text-slate-100">{{ t(entry.labelKey) }}</h2>
        <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">{{ t(entry.descriptionKey) }}</p>
      </NuxtLink>
    </div>
  </section>
</template>
