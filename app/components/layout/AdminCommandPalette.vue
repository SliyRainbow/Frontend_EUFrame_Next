<script setup lang="ts">
/**
 * 后台工作区（管理后台 / 商户中心）全局命令与功能检索面板（Command Palette Modal）。
 *
 * - 顶栏右侧仅放置内边距均衡的紧凑胶囊触发器，与顶栏左侧动态面包屑分区清晰、互不挤压；
 * - 点击触发器、移动端搜索按钮或按下 `Ctrl + K`（macOS 为 `⌘ + K`）均弹出独立居中命令浮窗；
 * - 管理端支持按六大业务职能域与底层配置字段（如 SMTP、下载、限流）深度检索，
 *   商户端支持按经营分组与子功能（如登记发货、退货地址、运费、提现、收款账户、满减）直达跳转。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n, useRoute, useRouter } from '#imports'
import { adminNavigationPages, navigationGroupsForAdmin } from '../../config/adminNavigation'
import { merchantCommandCatalog } from '../../config/merchantNavigation'
import {
  adminSettingsCatalog,
  fieldsForAdminSettingsEntry,
  type AdminSettingsEntry
} from '../../config/adminSettingsCatalog'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useMerchantWorkspace } from '../../composables/commerce/useMerchantWorkspace'
import { useCombobox } from '../../composables/ui/useCombobox'
import { useDialogFocusTrap } from '../../composables/ui/useDialogFocusTrap'

interface CommandFieldTerm {
  key: string
  label: string
  help: string
  to?: string
}

interface CommandEntry {
  id: string
  to: string
  label: string
  icon: string
  groupKey: string
  groupLabel: string
  subtitle?: string
  fields: CommandFieldTerm[]
  matchedField?: string
}

interface CommandGroup {
  key: string
  label: string
  items: Array<CommandEntry & { flatIndex: number }>
}

const props = withDefaults(defineProps<{
  scope?: 'admin' | 'merchant'
}>(), {
  scope: 'admin'
})

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const { isAdministrator } = useAuthSession()
const merchant = props.scope === 'merchant' ? useMerchantWorkspace() : null
const isMerchant = computed(() => props.scope === 'merchant')

const isOpen = ref(false)
const keyword = ref('')
const triggerRef = ref<HTMLButtonElement | null>(null)
const panelRef = ref<HTMLElement | null>(null)
const inputRef = ref<HTMLInputElement | null>(null)
const resultsRef = ref<HTMLElement | null>(null)

const settingsByRoute = new Map<string, AdminSettingsEntry>(
  adminSettingsCatalog.map(entry => [entry.route, entry])
)

function cleanPath(to: string): string {
  return to.split(/[?#]/)[0] ?? to
}

function buildFieldTerms(entry: AdminSettingsEntry | undefined): CommandFieldTerm[] {
  if (!entry) return []
  return fieldsForAdminSettingsEntry(entry).map(field => ({
    key: field.key,
    label: t(`admin.system.fields.${entry.configKey}.${field.key}`),
    help: field.hasHelp ? t(`admin.system.help.${entry.configKey}.${field.key}`) : ''
  }))
}

/**
 * 按当前工作区（`admin` / `merchant`）与账号经营权限构建分组命令目录。
 */
const catalogEntries = computed<CommandEntry[]>(() => {
  if (isMerchant.value) {
    return merchantCommandCatalog({ canCreateProducts: !merchant?.suspended.value }).map(entry => ({
      id: entry.id,
      to: entry.to,
      label: t(entry.labelKey),
      icon: entry.icon,
      groupKey: entry.groupKey,
      groupLabel: t(entry.groupLabelKey),
      subtitle: t(entry.descriptionKey),
      fields: entry.fields.map(field => ({
        key: field.key,
        label: t(field.labelKey),
        help: field.helpKey ? t(field.helpKey) : '',
        to: field.to
      }))
    }))
  }

  const pages = adminNavigationPages(navigationGroupsForAdmin(isAdministrator.value))
  return pages.map(page => {
    const normalizedPath = cleanPath(page.to)
    const setting = settingsByRoute.get(normalizedPath)
    const commentScopeFields: CommandFieldTerm[] = normalizedPath === '/admin/comments'
      ? [
          { key: 'works', label: t('admin.comments.scopes.works'), help: t('admin.comments.description'), to: '/admin/comments' },
          { key: 'forum', label: t('admin.comments.scopes.forum'), help: t('admin.forumReplies.description'), to: '/admin/comments?scope=forum' },
          { key: 'commerce', label: t('admin.comments.scopes.commerce'), help: t('admin.evaluations.description'), to: '/admin/comments?scope=commerce' }
        ]
      : []
    return {
      id: page.key,
      to: page.to,
      label: t(page.labelKey),
      icon: setting?.icon ?? page.icon,
      groupKey: page.groupKey,
      groupLabel: t(page.groupLabelKey),
      subtitle: setting
        ? t(setting.descriptionKey)
        : page.parentLabelKey
          ? t(page.parentLabelKey)
          : undefined,
      fields: setting ? buildFieldTerms(setting) : commentScopeFields
    }
  })
})

const flatResults = computed<CommandEntry[]>(() => {
  const all = catalogEntries.value
  const kw = keyword.value.trim().toLowerCase()
  if (!kw) return all

  const direct = all.filter(
    entry => entry.label.toLowerCase().includes(kw) || entry.id.toLowerCase().includes(kw)
  )
  if (direct.length > 0) return direct

  const fieldOrSubtitleMatched: CommandEntry[] = []
  for (const entry of all) {
    const matchedField = entry.fields.find(
      field => field.key.toLowerCase().includes(kw) || field.label.toLowerCase().includes(kw)
    )
    if (matchedField) {
      fieldOrSubtitleMatched.push({
        ...entry,
        to: matchedField.to ?? entry.to,
        matchedField: matchedField.label
      })
      continue
    }
    if (entry.subtitle?.toLowerCase().includes(kw)) {
      fieldOrSubtitleMatched.push(entry)
    }
  }
  if (fieldOrSubtitleMatched.length > 0) return fieldOrSubtitleMatched

  const helpMatched: CommandEntry[] = []
  for (const entry of all) {
    const matchedHelp = entry.fields.find(field => field.help.toLowerCase().includes(kw))
    if (matchedHelp) {
      helpMatched.push({
        ...entry,
        to: matchedHelp.to ?? entry.to,
        matchedField: matchedHelp.label
      })
    }
  }
  if (helpMatched.length > 0) return helpMatched

  if (
    !isMerchant.value
    && isAdministrator.value
    && (t('admin.system.title').toLowerCase().includes(kw) || 'system settings'.includes(kw))
  ) {
    const systemOverview = all.find(entry => cleanPath(entry.to) === '/admin/system')
    if (systemOverview) return [systemOverview]
  }
  return []
})

const groupedResults = computed<CommandGroup[]>(() => {
  const map = new Map<string, CommandGroup>()
  flatResults.value.forEach((entry, flatIndex) => {
    let group = map.get(entry.groupKey)
    if (!group) {
      group = { key: entry.groupKey, label: entry.groupLabel, items: [] }
      map.set(entry.groupKey, group)
    }
    group.items.push({ ...entry, flatIndex })
  })
  return Array.from(map.values())
})

const hasResults = computed(() => isOpen.value && groupedResults.value.length > 0)
const {
  activeIndex,
  inputAttrs: comboboxInputAttrs,
  listboxAttrs: comboboxListboxAttrs,
  optionAttrs: comboboxOptionAttrs,
  groupAttrs: comboboxGroupAttrs,
  groupLabelId: comboboxGroupLabelId,
  moveActive: moveComboboxActive,
  setActiveIndex: setComboboxActiveIndex,
  resetActive: resetComboboxActive
} = useCombobox({
  isOpen: hasResults,
  itemCount: () => flatResults.value.length,
  idPrefix: () => (isMerchant.value ? 'merchant-command-palette' : 'admin-command-palette'),
  initialIndex: 0
})

watch(keyword, () => {
  resetComboboxActive(0)
})

watch(() => route.fullPath, () => {
  if (isOpen.value) close()
})

function scrollActiveIntoView() {
  nextTick(() => {
    const el = resultsRef.value?.querySelector<HTMLElement>(`[data-command-index="${activeIndex.value}"]`)
    el?.scrollIntoView?.({ block: 'nearest' })
  })
}

async function open() {
  if (isOpen.value) {
    inputRef.value?.focus()
    return
  }
  isOpen.value = true
  resetComboboxActive(0)
  await nextTick()
}

function close() {
  if (!isOpen.value) return
  isOpen.value = false
  keyword.value = ''
  resetComboboxActive(0)
}

const { handleKeydown: handleDialogKeydown } = useDialogFocusTrap({
  open: isOpen,
  container: panelRef,
  initialFocus: inputRef,
  fallbackFocus: triggerRef,
  trapTab: true,
  onClose: close
})

function clearQuery() {
  keyword.value = ''
  resetComboboxActive(0)
  inputRef.value?.focus()
}

function selectEntry(entry: CommandEntry | undefined) {
  if (!entry) return
  const destination = entry.to
  close()
  void router.push(destination)
}

function moveActive(delta: number) {
  if (moveComboboxActive(delta) < 0) return
  scrollActiveIntoView()
}

function onKeydown(event: KeyboardEvent) {
  if (event.isComposing) return
  switch (event.key) {
    case 'ArrowDown':
      event.preventDefault()
      moveActive(1)
      break
    case 'ArrowUp':
      event.preventDefault()
      moveActive(-1)
      break
    case 'Enter':
      event.preventDefault()
      selectEntry(flatResults.value[activeIndex.value] ?? flatResults.value[0])
      break
  }
}

function onGlobalKeydown(event: KeyboardEvent) {
  if (!event.altKey && !event.shiftKey && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    if (isOpen.value) close()
    else void open()
    return
  }
  if (isOpen.value && event.key === 'Escape' && !event.isComposing && !event.defaultPrevented) {
    event.preventDefault()
    close()
  }
}

onMounted(() => {
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', onGlobalKeydown)
  }
})

onBeforeUnmount(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', onGlobalKeydown)
  }
})

defineExpose({ open, close })
</script>

<template>
  <button
    ref="triggerRef"
    type="button"
    :data-testid="isMerchant ? 'merchant-command-trigger' : 'admin-command-trigger'"
    :aria-label="t(isMerchant ? 'topbar.merchantCommandTitle' : 'topbar.adminCommandTitle')"
    :aria-expanded="isOpen"
    aria-haspopup="dialog"
    class="hidden h-9 shrink-0 cursor-pointer items-center gap-2.5 rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] pl-3 pr-1.5 text-xs text-[var(--md-sys-color-on-surface-variant)] transition-colors hover:border-[var(--md-sys-color-outline)] hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-[var(--md-sys-color-on-surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-primary)] sm:inline-flex"
    @click="open"
  >
    <UIcon name="i-lucide-search" class="size-3.5 shrink-0 opacity-80" />
    <span class="pr-2 font-medium">{{ t(isMerchant ? 'topbar.merchantSearchPlaceholder' : 'topbar.adminSearchPlaceholder') }}</span>
    <kbd
      data-testid="topbar-search-shortcut"
      aria-hidden="true"
      class="inline-flex h-6 shrink-0 select-none items-center whitespace-nowrap rounded-md border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-2 font-sans text-[11px] font-semibold leading-none text-[var(--md-sys-color-on-surface-variant)] dark:bg-[var(--md-sys-color-surface-container-highest)]"
    >
      Ctrl K
    </kbd>
  </button>

  <Teleport to="body">
    <Transition name="admin-cmd-palette">
      <div
        v-if="isOpen"
        :data-testid="isMerchant ? 'merchant-command-dialog' : 'admin-command-dialog'"
        role="dialog"
        aria-modal="true"
        :aria-label="t(isMerchant ? 'topbar.merchantCommandTitle' : 'topbar.adminCommandTitle')"
        class="fixed inset-0 z-[70] flex items-start justify-center px-3 pt-[7vh] sm:px-4 sm:pt-[12vh]"
        @keydown="handleDialogKeydown"
      >
        <div
          :data-testid="isMerchant ? 'merchant-command-backdrop' : 'admin-command-backdrop'"
          class="admin-cmd-palette__scrim absolute inset-0 bg-slate-950/45 backdrop-blur-[2px] dark:bg-black/65"
          @click="close"
        />

        <div
          ref="panelRef"
          tabindex="-1"
          class="admin-cmd-palette__panel relative z-10 flex w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-on-surface)] shadow-2xl focus:outline-none dark:bg-[var(--md-sys-color-surface-container)]"
        >
          <div class="flex h-13 shrink-0 items-center gap-3 border-b border-[var(--md-sys-color-outline-variant)] px-4">
            <UIcon name="i-lucide-search" aria-hidden="true" class="size-4.5 shrink-0 text-[var(--md-sys-color-primary)]" />
            <input
              ref="inputRef"
              v-model="keyword"
              v-bind="comboboxInputAttrs"
              :data-testid="isMerchant ? 'merchant-command-input' : 'admin-command-input'"
              type="search"
              autocomplete="off"
              :aria-label="t(isMerchant ? 'topbar.merchantCommandInputPlaceholder' : 'topbar.adminCommandInputPlaceholder')"
              :placeholder="t(isMerchant ? 'topbar.merchantCommandInputPlaceholder' : 'topbar.adminCommandInputPlaceholder')"
              class="admin-cmd-palette__input h-full min-w-0 flex-1 bg-transparent text-[0.9375rem] text-[var(--md-sys-color-on-surface)] outline-none placeholder:text-[var(--md-sys-color-on-surface-variant)]"
              @keydown="onKeydown"
            >
            <md-icon-button
              v-if="keyword"
              data-testid="topbar-search-clear"
              type="button"
              class="admin-cmd-palette__clear shrink-0"
              :aria-label="t('topbar.clearSearch')"
              @mousedown.prevent
              @keydown.enter.stop
              @click="clearQuery"
            >
              <UIcon name="i-mdi-close" class="size-4" />
            </md-icon-button>
            <button
              type="button"
              :data-testid="isMerchant ? 'merchant-command-esc' : 'admin-command-esc'"
              :aria-label="t('topbar.adminCommandHintClose')"
              class="inline-flex h-6 shrink-0 cursor-pointer items-center rounded-md border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] px-1.5 font-sans text-[11px] font-semibold leading-none text-[var(--md-sys-color-on-surface-variant)] transition-colors hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-[var(--md-sys-color-on-surface)]"
              @click="close"
            >
              Esc
            </button>
          </div>

          <div
            v-if="groupedResults.length > 0"
            ref="resultsRef"
            v-bind="comboboxListboxAttrs"
            data-testid="topbar-search-suggestions"
            class="max-h-[min(25rem,60vh)] overflow-y-auto p-2"
          >
            <section
              v-for="group in groupedResults"
              :key="group.key"
              v-bind="comboboxGroupAttrs(group.key)"
              class="mb-2 last:mb-0"
            >
              <div
                :id="comboboxGroupLabelId(group.key)"
                class="px-2.5 pt-1.5 pb-1 text-[11px] font-semibold tracking-wider text-[var(--md-sys-color-on-surface-variant)]"
              >
                {{ group.label }}
              </div>
              <ul role="none" class="space-y-0.5">
                <li
                  v-for="item in group.items"
                  :key="item.id"
                  v-bind="comboboxOptionAttrs(item.flatIndex)"
                  :data-command-index="item.flatIndex"
                  :data-testid="`topbar-search-suggestion-${item.flatIndex}`"
                  :class="[
                    'flex cursor-pointer items-center justify-between gap-3 rounded-xl px-2.5 py-2 transition-colors',
                    item.flatIndex === activeIndex
                      ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'
                      : 'text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)]'
                  ]"
                  @mouseenter="setComboboxActiveIndex(item.flatIndex)"
                  @mousedown.prevent="selectEntry(item)"
                >
                  <div class="flex min-w-0 items-center gap-3">
                    <span
                      :class="[
                        'grid size-8 shrink-0 place-items-center rounded-lg transition-colors',
                        item.flatIndex === activeIndex
                          ? 'bg-[var(--md-sys-color-surface-container-lowest)]/75 text-[var(--md-sys-color-primary)] dark:bg-black/25'
                          : 'bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)]'
                      ]"
                    >
                      <UIcon :name="item.icon" class="size-4" />
                    </span>
                    <div class="min-w-0">
                      <div class="truncate text-sm font-medium leading-snug">
                        {{ item.label }}
                      </div>
                      <div
                        v-if="item.subtitle"
                        :class="[
                          'truncate text-xs leading-snug',
                          item.flatIndex === activeIndex
                            ? 'text-[var(--md-sys-color-on-secondary-container)]/80'
                            : 'text-[var(--md-sys-color-on-surface-variant)]'
                        ]"
                      >
                        {{ item.subtitle }}
                      </div>
                    </div>
                  </div>

                  <div class="flex shrink-0 items-center gap-2">
                    <span
                      v-if="item.matchedField"
                      :data-testid="isMerchant ? 'merchant-command-matched-field' : 'admin-command-matched-field'"
                      class="inline-flex max-w-44 items-center truncate rounded-full bg-[var(--md-sys-color-primary-container)] px-2 py-0.5 text-[11px] font-medium text-[var(--md-sys-color-on-primary-container)]"
                    >
                      {{ t('topbar.adminCommandMatchedField', { field: item.matchedField }) }}
                    </span>
                    <UIcon
                      v-if="item.flatIndex === activeIndex"
                      name="i-lucide-corner-down-left"
                      class="size-3.5 shrink-0 opacity-75"
                    />
                  </div>
                </li>
              </ul>
            </section>
          </div>

          <div
            v-else
            data-testid="topbar-search-empty"
            class="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center"
          >
            <span class="grid size-10 place-items-center rounded-full bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)]">
              <UIcon name="i-lucide-search-x" class="size-5" />
            </span>
            <p class="text-sm font-medium text-[var(--md-sys-color-on-surface-variant)]">
              {{ t(isMerchant ? 'topbar.merchantSearchEmpty' : 'topbar.adminSearchEmpty') }}
            </p>
          </div>

          <footer class="hidden items-center justify-between border-t border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] px-4 py-2 text-[11px] text-[var(--md-sys-color-on-surface-variant)] sm:flex">
            <div class="flex items-center gap-3.5">
              <span class="inline-flex items-center gap-1">
                <kbd class="admin-cmd-palette__kbd">↑</kbd>
                <kbd class="admin-cmd-palette__kbd">↓</kbd>
                <span>{{ t('topbar.adminCommandHintMove') }}</span>
              </span>
              <span class="inline-flex items-center gap-1">
                <kbd class="admin-cmd-palette__kbd">↵</kbd>
                <span>{{ t('topbar.adminCommandHintSelect') }}</span>
              </span>
              <span class="inline-flex items-center gap-1">
                <kbd class="admin-cmd-palette__kbd">Esc</kbd>
                <span>{{ t('topbar.adminCommandHintClose') }}</span>
              </span>
            </div>
            <span class="tabular-nums">{{ t('topbar.adminCommandCount', { count: flatResults.length }) }}</span>
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.admin-cmd-palette__input {
  border: 0;
  background-color: transparent;
}

.admin-cmd-palette__input:focus,
.admin-cmd-palette__input:focus-visible {
  outline: none;
  box-shadow: none;
}

.admin-cmd-palette__input::-webkit-search-cancel-button {
  display: none;
}

.admin-cmd-palette__clear {
  --md-icon-button-state-layer-height: 32px;
  --md-icon-button-state-layer-width: 32px;
  width: 32px;
  height: 32px;
}

.admin-cmd-palette__kbd {
  display: inline-flex;
  min-width: 1.25rem;
  height: 1.25rem;
  align-items: center;
  justify-content: center;
  border-radius: 0.25rem;
  border: 1px solid var(--md-sys-color-outline-variant);
  background: var(--md-sys-color-surface-container-lowest);
  padding-inline: 0.3rem;
  font-family: inherit;
  font-size: 10px;
  font-weight: 600;
  line-height: 1;
}

.admin-cmd-palette-enter-active {
  transition: opacity 160ms cubic-bezier(0.2, 0, 0, 1);
}
.admin-cmd-palette-leave-active {
  transition: opacity 120ms cubic-bezier(0.4, 0, 0.2, 1);
}
.admin-cmd-palette-enter-from,
.admin-cmd-palette-leave-to {
  opacity: 0;
}

.admin-cmd-palette-enter-active .admin-cmd-palette__panel {
  transition: transform 180ms cubic-bezier(0.2, 0, 0, 1), opacity 160ms cubic-bezier(0.2, 0, 0, 1);
}
.admin-cmd-palette-leave-active .admin-cmd-palette__panel {
  transition: transform 120ms cubic-bezier(0.4, 0, 0.2, 1), opacity 120ms cubic-bezier(0.4, 0, 0.2, 1);
}
.admin-cmd-palette-enter-from .admin-cmd-palette__panel,
.admin-cmd-palette-leave-to .admin-cmd-palette__panel {
  opacity: 0;
  transform: translateY(-8px) scale(0.985);
}

@media (prefers-reduced-motion: reduce) {
  .admin-cmd-palette-enter-active,
  .admin-cmd-palette-leave-active,
  .admin-cmd-palette-enter-active .admin-cmd-palette__panel,
  .admin-cmd-palette-leave-active .admin-cmd-palette__panel {
    transition: none;
  }
}
</style>
