<script setup lang="ts">
import { definePageMeta, useI18n } from '#imports'
import AdminWithdrawalsPanel from '../../../components/admin/commerce/AdminWithdrawalsPanel.vue'
import { useSeo } from '../../../composables/ui/useSeo'

definePageMeta({ layout: 'admin', middleware: ['backoffice', 'administrator'] })

const { t } = useI18n()
useSeo({ title: () => t('admin.withdrawals.title'), robots: 'noindex,nofollow' })
</script>

<template>
  <AdminWithdrawalsPanel />
</template>

<style scoped></style>
