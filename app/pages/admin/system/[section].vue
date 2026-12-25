<script setup lang="ts">
import { computed } from 'vue'
import { definePageMeta, navigateTo, useI18n, useRoute } from '#imports'
import AdminSystemSectionPanel from '../../../components/admin/system/AdminSystemSectionPanel.vue'
import { canEditAdminSetting, resolveAdminSettingsEntry, type AdminSettingsEntry } from '../../../config/adminSettingsCatalog'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useSeo } from '../../../composables/ui/useSeo'

definePageMeta({
  layout: 'admin',
  middleware: ['backoffice']
})

const { t } = useI18n()
const route = useRoute()
const { isAdministrator } = useAuthSession()

const activeEntry = computed<AdminSettingsEntry | undefined>(() => {
  const param = Array.isArray(route.params.section) ? route.params.section[0] : route.params.section
  return resolveAdminSettingsEntry(typeof param === 'string' ? param : '')
})

if (!activeEntry.value || !canEditAdminSetting(activeEntry.value, isAdministrator.value)) {
  await navigateTo(isAdministrator.value ? '/admin/system' : '/admin', { replace: true })
}

useSeo({
  title: () => {
    const sectionTitle = activeEntry.value ? t(activeEntry.value.labelKey) : ''
    return sectionTitle ? `${sectionTitle} · ${t('admin.system.title')}` : t('admin.system.title')
  },
  robots: 'noindex,nofollow'
})
</script>

<template>
  <AdminSystemSectionPanel :entry="activeEntry" />
</template>
