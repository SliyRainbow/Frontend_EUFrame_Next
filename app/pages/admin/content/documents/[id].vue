<script setup lang="ts">
import { computed } from 'vue'
import { definePageMeta, useI18n, useRoute } from '#imports'
import DocumentationEditor from '../../../../components/admin/documentation/DocumentationEditor.vue'
import { useSeo } from '../../../../composables/ui/useSeo'

definePageMeta({ layout: 'admin', middleware: ['backoffice'] })
const { t } = useI18n()
const route = useRoute()
const id = computed(() => String(route.params.id ?? 'new'))
useSeo({ title: () => t('documentation.edit'), robots: 'noindex,nofollow' })
</script>

<template>
  <DocumentationEditor :id="id" />
</template>
