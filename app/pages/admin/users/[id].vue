<script setup lang="ts">
import { computed } from 'vue'
import { definePageMeta, useI18n, useRoute } from '#imports'
import AdminUserDetailPanel from '../../../components/admin/users/AdminUserDetailPanel.vue'
import { useSeo } from '../../../composables/ui/useSeo'
import { routeParamId } from '../../../utils/id'

definePageMeta({ layout: 'admin', middleware: ['backoffice'] })

const { t } = useI18n()
const route = useRoute()
const userId = computed(() => routeParamId(route.params.id))

useSeo({ title: () => t('admin.users.detail.title'), robots: 'noindex,nofollow' })
</script>

<template>
  <AdminUserDetailPanel :user-id="userId" />
</template>
