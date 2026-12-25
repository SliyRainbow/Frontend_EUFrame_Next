<script setup lang="ts">
/**
 * 系统设置中心分类导航栏：
 * - 桌面宽屏（`xl+`）呈现为左侧吸顶分类树与即时字段检索框；
 * - 窄屏与移动端（`< xl`）折叠为紧凑分组切换条与模态选择器，避免 15 个导航项将主表单推离首屏。
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import ModalDialog from '../../ui/ModalDialog.vue'
import SearchField from '../../ui/SearchField.vue'
import {
  adminSettingsCatalog,
  adminSettingsCategoriesFor,
  fieldsForAdminSettingsEntry,
  type AdminSettingsEntry
} from '../../../config/adminSettingsCatalog'

const props = defineProps<{
  activeId?: string
}>()

const { t } = useI18n()
const keyword = ref('')
const mobilePickerOpen = ref(false)

watch(() => props.activeId, () => {
  mobilePickerOpen.value = false
})

const activeEntry = computed(() => adminSettingsCatalog.find(entry => entry.id === props.activeId))

function matchesQuery(entry: AdminSettingsEntry, query: string): boolean {
  if (!query) return true
  const haystacks: string[] = [
    entry.id,
    entry.configKey,
    t(entry.labelKey),
    t(entry.descriptionKey)
  ]
  for (const field of fieldsForAdminSettingsEntry(entry)) {
    haystacks.push(field.key, t(`admin.system.fields.${entry.configKey}.${field.key}`))
    if (field.hasHelp) {
      haystacks.push(t(`admin.system.help.${entry.configKey}.${field.key}`))
    }
  }
  return haystacks.some(text => text.toLowerCase().includes(query))
}

const filteredCategories = computed(() => {
  const query = keyword.value.trim().toLowerCase()
  return adminSettingsCategoriesFor(true)
    .map(group => ({
      category: group.category,
      entries: group.entries.filter(entry => matchesQuery(entry, query))
    }))
    .filter(group => group.entries.length > 0)
})
</script>

<!-- Material Web components expose native named slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <div>
    <!-- 窄屏与移动端紧凑分组切换栏 -->
    <div
      data-testid="admin-settings-mobile-bar"
      class="admin-surface-card flex items-center justify-between gap-3 px-4 py-3 xl:hidden"
    >
      <div class="flex min-w-0 items-center gap-2.5">
        <span class="grid size-8 shrink-0 place-items-center rounded-xl bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]">
          <UIcon :name="activeEntry?.icon ?? 'i-lucide-settings'" class="size-4" />
        </span>
        <div class="min-w-0">
          <p class="m-0 truncate text-sm font-bold text-[var(--md-sys-color-on-surface)]">
            {{ activeEntry ? t(activeEntry.labelKey) : t('admin.system.title') }}
          </p>
          <p class="m-0 truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('admin.system.entryCount', { count: adminSettingsCatalog.length }) }}
          </p>
        </div>
      </div>
      <md-filled-tonal-button
        type="button"
        class="shrink-0"
        data-testid="admin-settings-mobile-picker-trigger"
        @click="mobilePickerOpen = true"
      >
        <UIcon slot="icon" name="i-lucide-chevrons-up-down" />
        {{ t('admin.system.allSettings') }}
      </md-filled-tonal-button>
    </div>

    <!-- 桌面端左侧吸顶导航树 -->
    <aside
      data-testid="admin-settings-rail"
      class="admin-surface-card hidden flex-col gap-3 p-3 xl:sticky xl:top-0 xl:flex xl:max-h-[calc(100dvh-7.5rem)] xl:overflow-y-auto"
    >
      <SearchField
        v-model="keyword"
        test-id="admin-settings-rail-search"
        :placeholder="t('admin.system.searchPlaceholder')"
        class="!w-full !max-w-none"
      />

      <nav v-if="filteredCategories.length" :aria-label="t('admin.system.title')" class="space-y-3.5">
        <section v-for="group in filteredCategories" :key="group.category.key">
          <div class="flex items-center gap-1.5 px-2 pb-1 text-[11px] font-bold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
            <UIcon :name="group.category.icon" class="size-3.5 shrink-0 opacity-75" />
            <span class="truncate">{{ t(group.category.labelKey) }}</span>
          </div>
          <div class="space-y-0.5">
            <NuxtLink
              v-for="entry in group.entries"
              :key="entry.id"
              :to="entry.route"
              :data-testid="`admin-settings-rail-link-${entry.id}`"
              :class="[
                'relative flex h-9 items-center gap-2.5 rounded-xl px-2.5 text-[13px] no-underline transition-colors',
                entry.id === activeId
                  ? 'bg-[var(--md-sys-color-secondary-container)] font-semibold text-[var(--md-sys-color-on-secondary-container)]'
                  : 'font-medium text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-[var(--md-sys-color-on-surface)]'
              ]"
            >
              <md-ripple />
              <UIcon :name="entry.icon" class="size-4 shrink-0" />
              <span class="min-w-0 flex-1 truncate">{{ t(entry.labelKey) }}</span>
            </NuxtLink>
          </div>
        </section>
      </nav>

      <p v-else class="px-2 py-4 text-center text-xs text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('admin.system.searchEmpty') }}
      </p>
    </aside>

    <!-- 窄屏配置分组选择模态弹层 -->
    <ModalDialog
      :open="mobilePickerOpen"
      max-width="28rem"
      icon="i-lucide-settings"
      :title="t('admin.system.title')"
      data-testid="admin-settings-mobile-picker-dialog"
      @close="mobilePickerOpen = false"
    >
      <div class="space-y-4">
        <label class="ui-dialog-field">
          <UIcon name="i-lucide-search" class="size-4 shrink-0 text-[var(--md-sys-color-on-surface-variant)]" />
          <input
            v-model="keyword"
            type="search"
            class="ui-dialog-field__input"
            :placeholder="t('admin.system.searchPlaceholder')"
            :aria-label="t('admin.system.searchPlaceholder')"
          >
        </label>

        <nav v-if="filteredCategories.length" :aria-label="t('admin.system.title')" class="max-h-[55dvh] space-y-3.5 overflow-y-auto pr-1">
          <section v-for="group in filteredCategories" :key="group.category.key">
            <div class="flex items-center gap-1.5 px-2 pb-1 text-[11px] font-bold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)]">
              <UIcon :name="group.category.icon" class="size-3.5 shrink-0 opacity-75" />
              <span class="truncate">{{ t(group.category.labelKey) }}</span>
            </div>
            <div class="space-y-1">
              <NuxtLink
                v-for="entry in group.entries"
                :key="entry.id"
                :to="entry.route"
                :class="[
                  'flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm no-underline transition-colors',
                  entry.id === activeId
                    ? 'bg-[var(--md-sys-color-secondary-container)] font-semibold text-[var(--md-sys-color-on-secondary-container)]'
                    : 'font-medium text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)]'
                ]"
                @click="mobilePickerOpen = false"
              >
                <UIcon :name="entry.icon" class="size-4 shrink-0" />
                <span class="min-w-0 flex-1 truncate">{{ t(entry.labelKey) }}</span>
                <UIcon v-if="entry.id === activeId" name="i-lucide-check" class="size-4 shrink-0" />
              </NuxtLink>
            </div>
          </section>
        </nav>
        <p v-else class="py-6 text-center text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('admin.system.searchEmpty') }}
        </p>
      </div>
      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="mobilePickerOpen = false">
          {{ t('admin.common.close') }}
        </button>
      </template>
    </ModalDialog>
  </div>
</template>
