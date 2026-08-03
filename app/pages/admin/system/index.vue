<script setup lang="ts">
import { definePageMeta, useI18n } from '#imports'
import PageHeader from '../../../components/content/common/PageHeader.vue'
import { adminSettingsCatalog } from '../../../config/admin-settings-catalog'
import { useSeo } from '../../../composables/ui/useSeo'

definePageMeta({
  layout: 'admin',
  middleware: ['super-admin']
})

const { t } = useI18n()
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
        v-for="entry in adminSettingsCatalog"
        :key="entry.id"
        :to="entry.route"
        class="rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-5 shadow-sm transition hover:border-blue-200 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-800"
      >
        <UIcon :name="entry.icon" class="size-5 text-blue-600 dark:text-blue-400" />
        <h2 class="mt-3 font-bold text-slate-900 dark:text-slate-100">{{ t(entry.labelKey) }}</h2>
        <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">{{ t(entry.descriptionKey) }}</p>
      </NuxtLink>
    </div>
  </section>
</template>
