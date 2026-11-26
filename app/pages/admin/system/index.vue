<script setup lang="ts">
import { computed } from 'vue'
import { definePageMeta, useI18n } from '#imports'
import PageHeader from '../../../components/content/common/PageHeader.vue'
import { adminSettingsFor } from '../../../config/admin-settings-catalog'
import { useSeo } from '../../../composables/ui/useSeo'
import { useAuthSession } from '../../../composables/auth/useAuthSession'

definePageMeta({
  layout: 'admin',
  middleware: ['admin']
})

const { t } = useI18n()
const { isAdministrator } = useAuthSession()
const visibleEntries = computed(() => adminSettingsFor(isAdministrator.value))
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
        class="group rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-5 transition-colors hover:bg-[var(--md-sys-color-surface-container)]"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="grid size-10 place-items-center rounded-xl bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]">
            <UIcon :name="entry.icon" class="size-5" />
          </span>
          <UIcon name="i-lucide-arrow-up-right" class="size-4 text-[var(--md-sys-color-on-surface-variant)] opacity-60 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--md-sys-color-primary)] group-hover:opacity-100" />
        </div>
        <h2 class="mt-3.5 font-bold text-[var(--md-sys-color-on-surface)]">{{ t(entry.labelKey) }}</h2>
        <p class="mt-1 text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ t(entry.descriptionKey) }}</p>
      </NuxtLink>
    </div>
  </section>
</template>
