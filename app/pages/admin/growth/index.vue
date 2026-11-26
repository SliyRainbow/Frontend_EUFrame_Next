<script setup lang="ts">
import EmptyState from '../../../components/ui/EmptyState.vue'
import LoadErrorState from '../../../components/ui/LoadErrorState.vue'
import ConfirmDialog from '../../../components/ui/ConfirmDialog.vue'
/**
 * 成长体系：等级 / 任务 / 签到三组规则。
 *
 * 设计取舍：
 *   - 三组数据共用一个 composable，UI 用 tab 切换分栏；视觉上像一个独立子模块，但不引入
 *     子路由——换 tab 不应触发整页 SSR 拉取，路由参数也无需保存（管理员每次进来都从头看）。
 *   - 行编辑用"草稿副本 + 存档替换"模式：drafts.levels 是当前可编辑数组；保存时拿单条提交，
 *     成功后 composable 里 reload，会用后端权威数据覆盖对应分组。这避免了"前端字段类型
 *     和后端校验冲突时草稿和真实状态不一致"的难调试场景。
 *   - 签到走整集替换：保存按钮放在表格上方，提交整个 drafts.signIn。
 */
import { onMounted, reactive, ref, watch } from 'vue'
import { definePageMeta, useI18n } from '#imports'
import PageHeader from '../../../components/content/common/PageHeader.vue'
import { useAdminGrowth } from '../../../composables/admin/useAdminGrowth'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useSeo } from '../../../composables/ui/useSeo'
import { ApiError } from '../../../services/http'
import type {
  AdminLevelRule,
  AdminSignInConfig,
  AdminTaskRule
} from '../../../features/user/api/growth-admin'

definePageMeta({
  layout: 'admin',
  middleware: ['admin', 'administrator']
})

const { t } = useI18n()
const growth = useAdminGrowth()
const feedback = useFeedback()

useSeo({
  title: () => t('admin.growth.title'),
  robots: 'noindex,nofollow'
})

type Tab = 'levels' | 'tasks' | 'signin'
const activeTab = ref<Tab>('levels')

const drafts = reactive<{
  levels: AdminLevelRule[]
  tasks: AdminTaskRule[]
  signIn: AdminSignInConfig[]
}>({
  levels: [],
  tasks: [],
  signIn: []
})

const busy = ref(false)
const tabOrder: Tab[] = ['levels', 'tasks', 'signin']
const deleteTarget = ref<{ kind: 'level' | 'task', index: number } | null>(null)
const serverLevels = new Map<number, string>()
const serverTasks = new Map<number, string>()

const { sessionKey } = useAuthSession()
const operations = useRequestScope(sessionKey)
watch(sessionKey, () => {
  drafts.levels = []; drafts.tasks = []; drafts.signIn = []
  serverLevels.clear(); serverTasks.clear()
  busy.value = false; deleteTarget.value = null
}, { flush: 'sync' })

function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}

function numberFromEvent(event: Event): number {
  const value = Number(valueFromEvent(event))
  return Number.isFinite(value) ? value : 0
}

function checkedFromEvent(event: Event): boolean {
  return Boolean((event.target as EventTarget & { checked?: boolean }).checked)
}

function onTabChange(event: Event) {
  const index = (event.target as EventTarget & { activeTabIndex?: number }).activeTabIndex ?? 0
  activeTab.value = tabOrder[index] ?? 'levels'
}

function requestDelete(kind: 'level' | 'task', index: number) {
  deleteTarget.value = { kind, index }
}

function closeDeleteDialog() {
  deleteTarget.value = null
}

async function confirmDelete() {
  const target = deleteTarget.value
  if (!target) return
  deleteTarget.value = null
  if (target.kind === 'level') await deleteLevel(target.index)
  else await deleteTask(target.index)
}

function handleError(err: unknown) {
  if (err instanceof ApiError) err.silent = true
  feedback.error(err instanceof Error ? err : t('admin.common.operationFailed'))
}

function syncServerSnapshots() {
  serverLevels.clear()
  for (const r of growth.levels.value) {
    if (r.id != null) serverLevels.set(r.id, JSON.stringify(r))
  }
  serverTasks.clear()
  for (const r of growth.tasks.value) {
    if (r.id != null) serverTasks.set(r.id, JSON.stringify(r))
  }
}

function resetAllDraftsFromServer() {
  drafts.levels = growth.levels.value.map(rule => ({ ...rule }))
  drafts.tasks = growth.tasks.value.map(rule => ({ ...rule }))
  drafts.signIn = growth.signInConfigs.value.map(rule => ({ ...rule }))
  syncServerSnapshots()
}

function reconcileGroup<T extends { id?: number }>(
  currentDrafts: T[],
  serverList: readonly T[],
  baselineMap: Map<number, string>,
  actedIndex?: number
): T[] {
  const dirtyById = new Map<number, T>()
  const unsavedNew: T[] = []
  currentDrafts.forEach((row, index) => {
    if (index === actedIndex) return
    if (row.id == null) {
      unsavedNew.push({ ...row })
      return
    }
    if (JSON.stringify(row) !== baselineMap.get(row.id)) {
      dirtyById.set(row.id, { ...row })
    }
  })
  baselineMap.clear()
  for (const r of serverList) {
    if (r.id != null) baselineMap.set(r.id, JSON.stringify(r))
  }
  const merged = serverList.map(r => (r.id != null && dirtyById.has(r.id) ? dirtyById.get(r.id)! : { ...r }))
  return [...merged, ...unsavedNew]
}

async function reload() {
  await run(async () => {
    const ok = await growth.loadAll()
    if (ok) resetAllDraftsFromServer()
    return ok
  })
}

async function run(action: () => Promise<boolean>, message?: string) {
  if (busy.value) return
  const request = operations.begin()
  busy.value = true
  try {
    const changed = await action()
    if (request.current() && changed && message) feedback.success(t(message))
  } catch (err) {
    if (request.current()) handleError(err)
  } finally {
    if (request.current()) busy.value = false
    request.finish()
  }
}

watch(growth.signInConfigs, value => { drafts.signIn = value.map(rule => ({ ...rule })) })

// ============ Levels ============
function addLevel() {
  drafts.levels.push({ level: drafts.levels.length + 1, minExp: 0, name: '', icon: '', privileges: '' })
}
async function saveLevel(idx: number) {
  const rule = drafts.levels[idx]
  if (!rule) return
  await run(async () => {
    const ok = await growth.persistLevel({ ...rule })
    if (ok) drafts.levels = reconcileGroup(drafts.levels, growth.levels.value, serverLevels, idx)
    return ok
  }, 'admin.common.saveSuccess')
}
async function deleteLevel(idx: number) {
  const rule = drafts.levels[idx]
  if (!rule) return
  if (rule.id == null) {
    drafts.levels.splice(idx, 1)
    return
  }
  const id = rule.id
  await run(async () => {
    const ok = await growth.removeLevel(id)
    if (ok) drafts.levels = reconcileGroup(drafts.levels, growth.levels.value, serverLevels, idx)
    return ok
  }, 'admin.common.deleteSuccess')
}

// ============ Tasks ============
function addTask() {
  drafts.tasks.push({
    taskCode: '',
    name: '',
    description: '',
    expReward: 0,
    pointsReward: 0,
    dailyLimit: 0,
    type: 'DAILY',
    isActive: true
  })
}
async function saveTask(idx: number) {
  const rule = drafts.tasks[idx]
  if (!rule) return
  await run(async () => {
    const ok = await growth.persistTask({ ...rule })
    if (ok) drafts.tasks = reconcileGroup(drafts.tasks, growth.tasks.value, serverTasks, idx)
    return ok
  }, 'admin.common.saveSuccess')
}
async function deleteTask(idx: number) {
  const rule = drafts.tasks[idx]
  if (!rule) return
  if (rule.id == null) {
    drafts.tasks.splice(idx, 1)
    return
  }
  const id = rule.id
  await run(async () => {
    const ok = await growth.removeTask(id)
    if (ok) drafts.tasks = reconcileGroup(drafts.tasks, growth.tasks.value, serverTasks, idx)
    return ok
  }, 'admin.common.deleteSuccess')
}

// ============ Sign-in ============
function addSignInDay() {
  drafts.signIn.push({
    dayNumber: drafts.signIn.length + 1,
    rewardPoints: 0,
    rewardExp: 0,
    extraReward: '',
    isCycleEnd: false
  })
}
function removeSignInDay(idx: number) {
  drafts.signIn.splice(idx, 1)
}
async function saveSignInAll() {
  await run(() => growth.persistSignIn(drafts.signIn.map(rule => ({ ...rule }))), 'admin.common.saveSuccess')
}

onMounted(() => {
  void reload()
})
</script>

<!-- Material Web components expose native named slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <section data-testid="admin-growth-page" class="space-y-5">
    <PageHeader
      icon="i-lucide-trending-up"
      :title="t('admin.growth.title')"
      :description="t('admin.growth.subtitle')"
    />

    <div v-if="growth.pending.value && !growth.loaded.value" class="grid min-h-48 place-items-center rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)]">
      <md-circular-progress indeterminate :aria-label="t('admin.common.loading')" />
    </div>
    <LoadErrorState v-else-if="growth.error.value && !growth.loaded.value" compact :message="t('admin.common.operationFailed')" @retry="reload" />
    <div v-else-if="growth.loaded.value" class="growth-panel overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)]">
      <md-tabs :active-tab-index="tabOrder.indexOf(activeTab)" @change="onTabChange">
        <md-secondary-tab v-for="tab in tabOrder" :key="tab" :active="activeTab === tab">{{ t(`admin.growth.tabs.${tab}`) }}</md-secondary-tab>
      </md-tabs>
      <md-divider />

      <!-- Levels -->
      <div v-if="activeTab === 'levels'" class="space-y-3 p-5">
        <div class="flex items-center justify-end">
          <md-filled-button type="button" @click="addLevel">
            <UIcon slot="icon" name="i-lucide-plus" />
            {{ t('admin.common.add') }}
          </md-filled-button>
        </div>
        <div class="overflow-x-auto rounded-[var(--md-sys-shape-medium)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface)]">
          <table class="growth-table w-full text-sm">
            <thead class="bg-[var(--md-sys-color-surface-container)] text-xs text-[var(--md-sys-color-on-surface-variant)]">
              <tr>
                <th class="h-10 px-3 text-left font-semibold">{{ t('admin.growth.levels.level') }}</th>
                <th class="h-10 px-3 text-left font-semibold">{{ t('admin.growth.levels.minExp') }}</th>
                <th class="h-10 px-3 text-left font-semibold">{{ t('admin.growth.levels.name') }}</th>
                <th class="h-10 px-3 text-left font-semibold">{{ t('admin.growth.levels.icon') }}</th>
                <th class="h-10 px-3 text-left font-semibold">{{ t('admin.growth.levels.privileges') }}</th>
                <th class="h-10 px-3 text-right font-semibold">{{ t('admin.users.columns.actions') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="!drafts.levels.length">
                <td colspan="6"><EmptyState compact :message="t('admin.common.empty')" /></td>
              </tr>
              <tr v-for="(row, idx) in drafts.levels" :key="row.id ?? `new-${idx}`" class="border-t border-[var(--md-sys-color-outline-variant)]">
                <td class="px-3 py-2"><md-outlined-text-field class="w-20" type="number" :value="String(row.level)" @input="row.level = numberFromEvent($event)" /></td>
                <td class="px-3 py-2"><md-outlined-text-field class="w-28" type="number" :value="String(row.minExp)" @input="row.minExp = numberFromEvent($event)" /></td>
                <td class="px-3 py-2"><md-outlined-text-field class="w-36" :value="row.name ?? ''" @input="row.name = valueFromEvent($event)" /></td>
                <td class="px-3 py-2"><md-outlined-text-field class="w-44" :value="row.icon ?? ''" @input="row.icon = valueFromEvent($event)" /></td>
                <td class="px-3 py-2"><md-outlined-text-field class="w-full min-w-52" :value="row.privileges ?? ''" @input="row.privileges = valueFromEvent($event)" /></td>
                <td class="px-3 py-2 text-right">
                  <div class="inline-flex gap-1 whitespace-nowrap">
                    <md-text-button type="button" :disabled="busy" @click="saveLevel(idx)">{{ t('admin.common.save') }}</md-text-button>
                    <md-text-button class="danger-action" type="button" :disabled="busy" @click="requestDelete('level', idx)">{{ t('admin.common.delete') }}</md-text-button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Tasks -->
      <div v-else-if="activeTab === 'tasks'" class="space-y-3 p-5">
        <div class="flex items-center justify-end">
          <md-filled-button type="button" @click="addTask">
            <UIcon slot="icon" name="i-lucide-plus" />
            {{ t('admin.common.add') }}
          </md-filled-button>
        </div>
        <div class="overflow-x-auto rounded-[var(--md-sys-shape-medium)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface)]">
          <table class="growth-table w-full text-sm">
            <thead class="bg-[var(--md-sys-color-surface-container)] text-xs text-[var(--md-sys-color-on-surface-variant)]">
              <tr>
                <th class="h-10 px-3 text-left font-semibold">{{ t('admin.growth.tasks.taskCode') }}</th>
                <th class="h-10 px-3 text-left font-semibold">{{ t('admin.growth.tasks.name') }}</th>
                <th class="h-10 px-3 text-left font-semibold">{{ t('admin.growth.tasks.description') }}</th>
                <th class="h-10 px-3 text-left font-semibold">{{ t('admin.growth.tasks.expReward') }}</th>
                <th class="h-10 px-3 text-left font-semibold">{{ t('admin.growth.tasks.pointsReward') }}</th>
                <th class="h-10 px-3 text-left font-semibold">{{ t('admin.growth.tasks.dailyLimit') }}</th>
                <th class="h-10 px-3 text-left font-semibold">{{ t('admin.growth.tasks.type') }}</th>
                <th class="h-10 px-3 text-center font-semibold">{{ t('admin.growth.tasks.isActive') }}</th>
                <th class="h-10 px-3 text-right font-semibold">{{ t('admin.users.columns.actions') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="!drafts.tasks.length">
                <td colspan="9"><EmptyState compact :message="t('admin.common.empty')" /></td>
              </tr>
              <tr v-for="(row, idx) in drafts.tasks" :key="row.id ?? `new-${idx}`" class="border-t border-[var(--md-sys-color-outline-variant)]">
                <td class="px-3 py-2"><md-outlined-text-field class="w-32" :value="row.taskCode" @input="row.taskCode = valueFromEvent($event)" /></td>
                <td class="px-3 py-2"><md-outlined-text-field class="w-32" :value="row.name ?? ''" @input="row.name = valueFromEvent($event)" /></td>
                <td class="px-3 py-2"><md-outlined-text-field class="w-full min-w-44" :value="row.description ?? ''" @input="row.description = valueFromEvent($event)" /></td>
                <td class="px-3 py-2"><md-outlined-text-field class="w-20" type="number" :value="String(row.expReward)" @input="row.expReward = numberFromEvent($event)" /></td>
                <td class="px-3 py-2"><md-outlined-text-field class="w-20" type="number" :value="String(row.pointsReward)" @input="row.pointsReward = numberFromEvent($event)" /></td>
                <td class="px-3 py-2"><md-outlined-text-field class="w-24" type="number" :value="String(row.dailyLimit)" @input="row.dailyLimit = numberFromEvent($event)" /></td>
                <td class="px-3 py-2">
                  <md-outlined-select class="w-28" menu-positioning="fixed" :value="row.type" @change="row.type = valueFromEvent($event)">
                    <md-select-option value="DAILY"><div slot="headline">{{ t('admin.growth.tasks.typeDaily') }}</div></md-select-option>
                    <md-select-option value="ONCE"><div slot="headline">{{ t('admin.growth.tasks.typeOnce') }}</div></md-select-option>
                  </md-outlined-select>
                </td>
                <td class="px-3 py-2 text-center">
                  <md-checkbox :checked="row.isActive" :aria-label="t('admin.growth.tasks.isActive')" @change="row.isActive = checkedFromEvent($event)" />
                </td>
                <td class="px-3 py-2 text-right">
                  <div class="inline-flex gap-1 whitespace-nowrap">
                    <md-text-button type="button" :disabled="busy" @click="saveTask(idx)">{{ t('admin.common.save') }}</md-text-button>
                    <md-text-button class="danger-action" type="button" :disabled="busy" @click="requestDelete('task', idx)">{{ t('admin.common.delete') }}</md-text-button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Sign-in -->
      <div v-else class="space-y-3 p-5">
        <p class="rounded-lg bg-[var(--md-custom-color-warning-container)] px-3.5 py-2.5 text-xs text-[var(--md-custom-color-on-warning-container)]">
          {{ t('admin.growth.signin.replaceHint') }}
        </p>
        <div class="flex items-center justify-end gap-2">
          <md-outlined-button type="button" @click="addSignInDay">
            <UIcon slot="icon" name="i-lucide-plus" />
            {{ t('admin.common.add') }}
          </md-outlined-button>
          <md-filled-button type="button" :disabled="busy" @click="saveSignInAll">
            {{ t('admin.growth.signin.saveAll') }}
          </md-filled-button>
        </div>
        <div class="overflow-x-auto rounded-[var(--md-sys-shape-medium)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface)]">
          <table class="growth-table w-full text-sm">
            <thead class="bg-[var(--md-sys-color-surface-container)] text-xs text-[var(--md-sys-color-on-surface-variant)]">
              <tr>
                <th class="h-10 px-3 text-left font-semibold">{{ t('admin.growth.signin.dayNumber') }}</th>
                <th class="h-10 px-3 text-left font-semibold">{{ t('admin.growth.signin.rewardPoints') }}</th>
                <th class="h-10 px-3 text-left font-semibold">{{ t('admin.growth.signin.rewardExp') }}</th>
                <th class="h-10 px-3 text-left font-semibold">{{ t('admin.growth.signin.extraReward') }}</th>
                <th class="h-10 px-3 text-center font-semibold">{{ t('admin.growth.signin.isCycleEnd') }}</th>
                <th class="h-10 px-3 text-right font-semibold">{{ t('admin.users.columns.actions') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="!drafts.signIn.length">
                <td colspan="6"><EmptyState compact :message="t('admin.common.empty')" /></td>
              </tr>
              <tr v-for="(row, idx) in drafts.signIn" :key="row.id ?? `new-${idx}`" class="border-t border-[var(--md-sys-color-outline-variant)]">
                <td class="px-3 py-2"><md-outlined-text-field class="w-20" type="number" :value="String(row.dayNumber)" @input="row.dayNumber = numberFromEvent($event)" /></td>
                <td class="px-3 py-2"><md-outlined-text-field class="w-24" type="number" :value="String(row.rewardPoints ?? 0)" @input="row.rewardPoints = numberFromEvent($event)" /></td>
                <td class="px-3 py-2"><md-outlined-text-field class="w-24" type="number" :value="String(row.rewardExp ?? 0)" @input="row.rewardExp = numberFromEvent($event)" /></td>
                <td class="px-3 py-2"><md-outlined-text-field class="w-full min-w-52" :value="row.extraReward ?? ''" @input="row.extraReward = valueFromEvent($event)" /></td>
                <td class="px-3 py-2 text-center"><md-checkbox :checked="Boolean(row.isCycleEnd)" :aria-label="t('admin.growth.signin.isCycleEnd')" @change="row.isCycleEnd = checkedFromEvent($event)" /></td>
                <td class="px-3 py-2 text-right">
                  <md-text-button class="danger-action" type="button" @click="removeSignInDay(idx)">{{ t('admin.common.delete') }}</md-text-button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <ConfirmDialog
      :open="Boolean(deleteTarget)"
      :title="t('admin.growth.deleteTitle')"
      :message="t('admin.growth.deleteConfirm')"
      :confirm-label="t('admin.common.delete')"
      tone="danger"
      @close="closeDeleteDialog"
      @confirm="confirmDelete"
    />
  </section>
</template>

<style scoped>
.danger-action {
  --md-text-button-label-text-color: var(--md-sys-color-error);
  --md-text-button-hover-label-text-color: var(--md-sys-color-error);
  --md-text-button-pressed-label-text-color: var(--md-sys-color-error);
}
.growth-table {
  --md-outlined-text-field-top-space: 8px;
  --md-outlined-text-field-bottom-space: 8px;
  --md-outlined-select-text-field-top-space: 8px;
  --md-outlined-select-text-field-bottom-space: 8px;
}
</style>
