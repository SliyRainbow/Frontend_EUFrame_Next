<script setup lang="ts">
/**
 * 成长体系工作台面板（`/admin/operations/growth`）：
 * 采用 `AdminSectionSwitch` 胶囊切换「等级 / 任务 / 签到」三组规则，
 * 搭配一体化无边框 `.admin-table-card`（`AdminListToolbar` + `DataTable`）与独立 `ModalDialog` 规则编辑弹窗，
 * 彻底消除原先每行堆叠 6~9 个输入框的拥挤原生硬框表格。
 */
import { computed, onMounted, reactive, ref, useId, watch } from 'vue'
import { useI18n } from '#imports'
import PageHeader from '../../ui/PageHeader.vue'
import AdminSectionSwitch, { type AdminSwitchOption } from '../AdminSectionSwitch.vue'
import { createTablistIds } from '../../../composables/ui/useTablist'
import StatusBadge from '../../ui/StatusBadge.vue'
import DataTable, { type AdminTableColumn } from '../DataTable.vue'
import ConfirmDialog from '../../ui/ConfirmDialog.vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import ModalDialog from '../../ui/ModalDialog.vue'
import { useAdminGrowth } from '../../../composables/admin/useAdminGrowth'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { ApiError } from '../../../services/http'
import type {
  AdminLevelRule,
  AdminSignInConfig,
  AdminTaskRule
} from '../../../features/user/api/growthAdmin'

type GrowthTab = 'levels' | 'tasks' | 'signin'

const { t } = useI18n()
const growth = useAdminGrowth()
const feedback = useFeedback()
const { sessionKey } = useAuthSession()
const operations = useRequestScope(sessionKey)

const activeTab = ref<GrowthTab>('levels')
const sectionTabsPrefix = `admin-growth-section-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
const activePanelIds = computed(() => createTablistIds(sectionTabsPrefix, activeTab.value))
const busy = ref(false)

const editingLevel = ref<{ isNew: boolean } | null>(null)
const levelForm = reactive<AdminLevelRule>({
  id: undefined,
  level: 1,
  minExp: 0,
  name: '',
  icon: '',
  privileges: ''
})

const editingTask = ref<{ isNew: boolean } | null>(null)
const taskForm = reactive<AdminTaskRule>({
  id: undefined,
  taskCode: '',
  name: '',
  description: '',
  expReward: 0,
  pointsReward: 0,
  dailyLimit: 0,
  type: 'DAILY',
  isActive: true
})

const editingSignIn = ref<{ index: number | null } | null>(null)
const signInForm = reactive<AdminSignInConfig>({
  id: undefined,
  dayNumber: 1,
  rewardPoints: 0,
  rewardExp: 0,
  extraReward: '',
  isCycleEnd: false
})

const deleteTarget = ref<
  | { kind: 'level', id: number }
  | { kind: 'task', id: number }
  | { kind: 'signin', index: number }
  | null
>(null)

watch(sessionKey, () => {
  busy.value = false
  editingLevel.value = null
  editingTask.value = null
  editingSignIn.value = null
  deleteTarget.value = null
}, { flush: 'sync' })

const sectionOptions = computed<AdminSwitchOption[]>(() => [
  { key: 'levels', label: t('admin.growth.tabs.levels'), icon: 'i-lucide-chart-no-axes-column-increasing' },
  { key: 'tasks', label: t('admin.growth.tabs.tasks'), icon: 'i-lucide-list-checks' },
  { key: 'signin', label: t('admin.growth.tabs.signin'), icon: 'i-lucide-calendar-check' }
])

const levelColumns = computed<AdminTableColumn[]>(() => [
  { key: 'level', label: t('admin.growth.levels.level'), width: '6rem' },
  { key: 'name', label: t('admin.growth.levels.name'), width: '11rem' },
  { key: 'minExp', label: t('admin.growth.levels.minExp'), width: '9rem', align: 'right' },
  { key: 'privileges', label: t('admin.growth.levels.privileges') },
  { key: 'actions', label: t('admin.users.columns.actions'), width: '9rem', align: 'right' }
])

const taskColumns = computed<AdminTableColumn[]>(() => [
  { key: 'name', label: t('admin.growth.tasks.name'), width: '13rem' },
  { key: 'taskCode', label: t('admin.growth.tasks.taskCode'), width: '11rem' },
  { key: 'type', label: t('admin.growth.tasks.type'), width: '8rem' },
  { key: 'rewards', label: `${t('admin.growth.tasks.expReward')} / ${t('admin.growth.tasks.pointsReward')}`, width: '11rem', align: 'right' },
  { key: 'dailyLimit', label: t('admin.growth.tasks.dailyLimit'), width: '9rem', align: 'right' },
  { key: 'isActive', label: t('admin.growth.tasks.isActive'), width: '6.5rem', align: 'center' },
  { key: 'actions', label: t('admin.users.columns.actions'), width: '9rem', align: 'right' }
])

const signInColumns = computed<AdminTableColumn[]>(() => [
  { key: 'dayNumber', label: t('admin.growth.signin.dayNumber'), width: '7rem' },
  { key: 'rewardPoints', label: t('admin.growth.signin.rewardPoints'), width: '8rem', align: 'right' },
  { key: 'rewardExp', label: t('admin.growth.signin.rewardExp'), width: '8rem', align: 'right' },
  { key: 'extraReward', label: t('admin.growth.signin.extraReward') },
  { key: 'isCycleEnd', label: t('admin.growth.signin.isCycleEnd'), width: '7rem', align: 'center' },
  { key: 'actions', label: t('admin.users.columns.actions'), width: '9rem', align: 'right' }
])

function selectTaskType(event: Event) {
  const val = (event.target as EventTarget & { value?: string }).value
  taskForm.type = val === 'ONCE' ? 'ONCE' : 'DAILY'
}

const primaryCreateLabel = computed(() => {
  if (activeTab.value === 'levels') return t('admin.growth.createLevel')
  if (activeTab.value === 'tasks') return t('admin.growth.createTask')
  return t('admin.growth.createSignIn')
})

function handleError(err: unknown) {
  if (err instanceof ApiError) err.silent = true
  feedback.error(err instanceof Error ? err : t('admin.common.operationFailed'))
}

async function run(action: () => Promise<boolean>, messageKey?: string): Promise<boolean> {
  if (busy.value) return false
  const request = operations.begin()
  busy.value = true
  try {
    const changed = await action()
    if (request.current() && changed && messageKey) feedback.success(t(messageKey))
    return changed
  } catch (err) {
    if (request.current()) handleError(err)
    return false
  } finally {
    if (request.current()) busy.value = false
    request.finish()
  }
}

async function reload() {
  await run(() => growth.loadAll())
}

function openCreateCurrent() {
  if (activeTab.value === 'levels') {
    Object.assign(levelForm, {
      id: undefined,
      level: growth.levels.value.length + 1,
      minExp: 0,
      name: '',
      icon: '',
      privileges: ''
    })
    editingLevel.value = { isNew: true }
    return
  }
  if (activeTab.value === 'tasks') {
    Object.assign(taskForm, {
      id: undefined,
      taskCode: '',
      name: '',
      description: '',
      expReward: 0,
      pointsReward: 0,
      dailyLimit: 0,
      type: 'DAILY',
      isActive: true
    })
    editingTask.value = { isNew: true }
    return
  }
  Object.assign(signInForm, {
    id: undefined,
    dayNumber: growth.signInConfigs.value.length + 1,
    rewardPoints: 0,
    rewardExp: 0,
    extraReward: '',
    isCycleEnd: false
  })
  editingSignIn.value = { index: null }
}

function openEditLevel(row: AdminLevelRule) {
  Object.assign(levelForm, {
    id: row.id,
    level: row.level,
    minExp: row.minExp,
    name: row.name ?? '',
    icon: row.icon ?? '',
    privileges: row.privileges ?? ''
  })
  editingLevel.value = { isNew: false }
}

async function submitLevel() {
  const ok = await run(() => growth.persistLevel({ ...levelForm }), 'admin.common.saveSuccess')
  if (ok) editingLevel.value = null
}

function openEditTask(row: AdminTaskRule) {
  Object.assign(taskForm, {
    id: row.id,
    taskCode: row.taskCode,
    name: row.name ?? '',
    description: row.description ?? '',
    expReward: row.expReward,
    pointsReward: row.pointsReward,
    dailyLimit: row.dailyLimit,
    type: row.type,
    isActive: row.isActive
  })
  editingTask.value = { isNew: false }
}

async function submitTask() {
  if (!taskForm.taskCode.trim()) return
  const ok = await run(() => growth.persistTask({ ...taskForm, taskCode: taskForm.taskCode.trim() }), 'admin.common.saveSuccess')
  if (ok) editingTask.value = null
}

function openEditSignIn(row: AdminSignInConfig, index: number) {
  Object.assign(signInForm, {
    id: row.id,
    dayNumber: row.dayNumber,
    rewardPoints: row.rewardPoints ?? 0,
    rewardExp: row.rewardExp ?? 0,
    extraReward: row.extraReward ?? '',
    isCycleEnd: Boolean(row.isCycleEnd)
  })
  editingSignIn.value = { index }
}

async function submitSignIn() {
  const target = editingSignIn.value
  if (!target) return
  const next = growth.signInConfigs.value.map(item => ({ ...item }))
  const payload: AdminSignInConfig = { ...signInForm }
  if (target.index === null) next.push(payload)
  else next[target.index] = payload
  next.sort((a, b) => a.dayNumber - b.dayNumber)
  const ok = await run(() => growth.persistSignIn(next), 'admin.common.saveSuccess')
  if (ok) editingSignIn.value = null
}

async function confirmDelete() {
  const target = deleteTarget.value
  if (!target) return
  deleteTarget.value = null
  if (target.kind === 'level') {
    await run(() => growth.removeLevel(target.id), 'admin.common.deleteSuccess')
  } else if (target.kind === 'task') {
    await run(() => growth.removeTask(target.id), 'admin.common.deleteSuccess')
  } else {
    const next = growth.signInConfigs.value
      .filter((_, idx) => idx !== target.index)
      .map(item => ({ ...item }))
    await run(() => growth.persistSignIn(next), 'admin.common.deleteSuccess')
  }
}

onMounted(() => {
  void reload()
})
</script>

<template>
  <section data-testid="admin-growth-page" class="space-y-4 pb-8">
    <PageHeader
      icon="i-lucide-trending-up"
      :title="t('admin.growth.title')"
      :description="t('admin.growth.subtitle')"
    >
      <template #actions>
        <md-filled-button
          type="button"
          data-testid="admin-growth-create"
          :disabled="busy || growth.pending.value"
          @click="openCreateCurrent"
        >
          <UIcon slot="icon" name="i-lucide-plus" class="size-4" />
          {{ primaryCreateLabel }}
        </md-filled-button>
      </template>
    </PageHeader>

    <AdminSectionSwitch
      :options="sectionOptions"
      :model-value="activeTab"
      :aria-label="t('admin.growth.title')"
      :id-prefix="sectionTabsPrefix"
      test-id="admin-growth-section-switch"
      @update:model-value="activeTab = $event as GrowthTab"
    />

    <LoadErrorState
      v-if="growth.error.value && !growth.loaded.value"
      compact
      :message="t('admin.common.operationFailed')"
      :pending="growth.pending.value"
      @retry="reload"
    />

    <div
      v-else
      :id="activePanelIds.panelId"
      role="tabpanel"
      :aria-labelledby="activePanelIds.tabId"
      class="admin-table-card"
    >
      <DataTable
        v-if="activeTab === 'levels'"
        :columns="levelColumns"
        :rows="growth.levels.value"
        :loading="growth.pending.value && !growth.loaded.value"
        :refreshing="(growth.pending.value || busy) && growth.loaded.value"
        :empty-text="t('admin.common.empty')"
        :row-key="(row, idx) => row.id ?? `level-${idx}`"
        data-testid="admin-growth-levels-table"
      >
        <template #cell-level="{ row }">
          <span class="rounded-md bg-[var(--md-sys-color-secondary-container)] px-2 py-0.5 font-mono text-xs font-bold text-[var(--md-sys-color-on-secondary-container)]">
            Lv.{{ row.level }}
          </span>
        </template>
        <template #cell-name="{ row }">
          <span class="font-medium text-[var(--md-sys-color-on-surface)]">{{ row.name || '—' }}</span>
        </template>
        <template #cell-minExp="{ row }">
          <span class="font-mono text-xs">{{ row.minExp }} EXP</span>
        </template>
        <template #cell-privileges="{ row }">
          <span class="line-clamp-1 font-mono text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ row.privileges || '—' }}</span>
        </template>
        <template #cell-actions="{ row }">
          <div class="flex flex-nowrap items-center justify-end gap-1 whitespace-nowrap">
            <md-text-button type="button" :data-testid="`admin-growth-level-edit-${row.level}`" :disabled="busy" @click="openEditLevel(row)">
              {{ t('admin.common.edit') }}
            </md-text-button>
            <md-text-button
              v-if="row.id != null"
              type="button"
              class="ui-danger-action-text"
              :data-testid="`admin-growth-level-delete-${row.level}`"
              :disabled="busy"
              @click="deleteTarget = { kind: 'level', id: row.id }"
            >
              {{ t('admin.common.delete') }}
            </md-text-button>
          </div>
        </template>
      </DataTable>

      <DataTable
        v-else-if="activeTab === 'tasks'"
        :columns="taskColumns"
        :rows="growth.tasks.value"
        :loading="growth.pending.value && !growth.loaded.value"
        :refreshing="(growth.pending.value || busy) && growth.loaded.value"
        :empty-text="t('admin.common.empty')"
        :row-key="(row, idx) => row.id ?? row.taskCode ?? `task-${idx}`"
        data-testid="admin-growth-tasks-table"
      >
        <template #cell-name="{ row }">
          <div class="min-w-0">
            <p class="truncate font-medium text-[var(--md-sys-color-on-surface)]">
              {{ row.name || row.taskCode }}
            </p>
            <p v-if="row.description" class="truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ row.description }}
            </p>
          </div>
        </template>
        <template #cell-taskCode="{ row }">
          <code class="rounded bg-[var(--md-sys-color-surface-container)] px-1.5 py-0.5 font-mono text-xs">{{ row.taskCode }}</code>
        </template>
        <template #cell-type="{ row }">
          <StatusBadge
            size="sm"
            :tone="row.type === 'DAILY' ? 'info' : 'neutral'"
            :label="row.type === 'DAILY' ? t('admin.growth.tasks.typeDaily') : t('admin.growth.tasks.typeOnce')"
          />
        </template>
        <template #cell-rewards="{ row }">
          <span class="font-mono text-xs">+{{ row.expReward }} EXP / +{{ row.pointsReward }}</span>
        </template>
        <template #cell-dailyLimit="{ row }">
          <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ row.dailyLimit > 0 ? row.dailyLimit : t('admin.growth.unlimited') }}</span>
        </template>
        <template #cell-isActive="{ row }">
          <StatusBadge
            size="sm"
            :tone="row.isActive ? 'success' : 'neutral'"
            :label="row.isActive ? t('admin.taxonomy.active') : t('admin.taxonomy.inactive')"
          />
        </template>
        <template #cell-actions="{ row }">
          <div class="flex flex-nowrap items-center justify-end gap-1 whitespace-nowrap">
            <md-text-button type="button" :data-testid="`admin-growth-task-edit-${row.taskCode}`" :disabled="busy" @click="openEditTask(row)">
              {{ t('admin.common.edit') }}
            </md-text-button>
            <md-text-button
              v-if="row.id != null"
              type="button"
              class="ui-danger-action-text"
              :data-testid="`admin-growth-task-delete-${row.taskCode}`"
              :disabled="busy"
              @click="deleteTarget = { kind: 'task', id: row.id }"
            >
              {{ t('admin.common.delete') }}
            </md-text-button>
          </div>
        </template>
      </DataTable>

      <DataTable
        v-else
        :columns="signInColumns"
        :rows="growth.signInConfigs.value"
        :loading="growth.pending.value && !growth.loaded.value"
        :refreshing="(growth.pending.value || busy) && growth.loaded.value"
        :empty-text="t('admin.common.empty')"
        :row-key="(row, idx) => row.id ?? `day-${row.dayNumber}-${idx}`"
        data-testid="admin-growth-signin-table"
      >
        <template #cell-dayNumber="{ row }">
          <span class="font-semibold">#{{ row.dayNumber }}</span>
        </template>
        <template #cell-rewardPoints="{ row }">
          <span class="font-mono text-xs">+{{ row.rewardPoints ?? 0 }}</span>
        </template>
        <template #cell-rewardExp="{ row }">
          <span class="font-mono text-xs">+{{ row.rewardExp ?? 0 }} EXP</span>
        </template>
        <template #cell-extraReward="{ row }">
          <span class="line-clamp-1 font-mono text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ row.extraReward || '—' }}</span>
        </template>
        <template #cell-isCycleEnd="{ row }">
          <StatusBadge
            v-if="row.isCycleEnd"
            size="sm"
            tone="warning"
            :label="t('admin.growth.signin.isCycleEnd')"
          />
          <span v-else class="text-xs text-[var(--md-sys-color-on-surface-variant)]">—</span>
        </template>
        <template #cell-actions="{ row, index }">
          <div class="flex flex-nowrap items-center justify-end gap-1 whitespace-nowrap">
            <md-text-button type="button" :data-testid="`admin-growth-signin-edit-${row.dayNumber}`" :disabled="busy" @click="openEditSignIn(row, index)">
              {{ t('admin.common.edit') }}
            </md-text-button>
            <md-text-button
              type="button"
              class="ui-danger-action-text"
              :data-testid="`admin-growth-signin-delete-${row.dayNumber}`"
              :disabled="busy"
              @click="deleteTarget = { kind: 'signin', index }"
            >
              {{ t('admin.common.delete') }}
            </md-text-button>
          </div>
        </template>
      </DataTable>
    </div>

    <!-- 等级规则编辑弹窗 -->
    <ModalDialog
      :open="editingLevel !== null"
      icon="i-lucide-chart-no-axes-column-increasing"
      :title="editingLevel?.isNew ? t('admin.growth.createLevel') : t('admin.growth.editLevel')"
      data-testid="admin-growth-level-dialog"
      @close="editingLevel = null"
    >
      <form id="admin-growth-level-form" class="ui-dialog-form" @submit.prevent="submitLevel">
        <div class="grid gap-3 sm:grid-cols-2">
          <div class="ui-dialog-field-group">
            <label class="ui-dialog-field-label" for="growth-level-no">{{ t('admin.growth.levels.level') }}</label>
            <div class="ui-dialog-field">
              <input id="growth-level-no" v-model.number="levelForm.level" data-testid="admin-growth-level-no" type="number" min="1" required class="ui-dialog-field__input">
            </div>
          </div>
          <div class="ui-dialog-field-group">
            <label class="ui-dialog-field-label" for="growth-level-exp">{{ t('admin.growth.levels.minExp') }}</label>
            <div class="ui-dialog-field">
              <input id="growth-level-exp" v-model.number="levelForm.minExp" data-testid="admin-growth-level-exp" type="number" min="0" required class="ui-dialog-field__input">
            </div>
          </div>
        </div>
        <div class="ui-dialog-field-group">
          <label class="ui-dialog-field-label" for="growth-level-name">{{ t('admin.growth.levels.name') }}</label>
          <div class="ui-dialog-field">
            <input id="growth-level-name" v-model="levelForm.name" data-testid="admin-growth-level-name" type="text" maxlength="64" class="ui-dialog-field__input">
          </div>
        </div>
        <div class="ui-dialog-field-group">
          <label class="ui-dialog-field-label" for="growth-level-icon">{{ t('admin.growth.levels.icon') }}</label>
          <div class="ui-dialog-field">
            <input id="growth-level-icon" v-model="levelForm.icon" data-testid="admin-growth-level-icon" type="text" maxlength="255" class="ui-dialog-field__input">
          </div>
        </div>
        <div class="ui-dialog-field-group">
          <label class="ui-dialog-field-label" for="growth-level-priv">{{ t('admin.growth.levels.privileges') }}</label>
          <div class="ui-dialog-field ui-dialog-field--textarea">
            <textarea id="growth-level-priv" v-model="levelForm.privileges" data-testid="admin-growth-level-privileges" rows="3" class="ui-dialog-field__input font-mono text-xs" />
          </div>
        </div>
      </form>
      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" :disabled="busy" @click="editingLevel = null">
          {{ t('admin.common.cancel') }}
        </button>
        <button type="button" data-testid="admin-growth-level-save" class="ui-dialog-btn ui-dialog-btn--primary" :disabled="busy" @click="submitLevel">
          {{ t('admin.common.save') }}
        </button>
      </template>
    </ModalDialog>

    <!-- 任务规则编辑弹窗 -->
    <ModalDialog
      :open="editingTask !== null"
      icon="i-lucide-list-checks"
      :title="editingTask?.isNew ? t('admin.growth.createTask') : t('admin.growth.editTask')"
      max-width="34rem"
      data-testid="admin-growth-task-dialog"
      @close="editingTask = null"
    >
      <form id="admin-growth-task-form" class="ui-dialog-form" @submit.prevent="submitTask">
        <div class="grid gap-3 sm:grid-cols-2">
          <div class="ui-dialog-field-group">
            <label class="ui-dialog-field-label" for="growth-task-code">{{ t('admin.growth.tasks.taskCode') }}</label>
            <div class="ui-dialog-field">
              <input id="growth-task-code" v-model="taskForm.taskCode" data-testid="admin-growth-task-code" type="text" required maxlength="64" class="ui-dialog-field__input font-mono">
            </div>
          </div>
          <md-outlined-select
            class="w-full"
            menu-positioning="fixed"
            data-testid="admin-growth-task-type"
            :label="t('admin.growth.tasks.type')"
            :value="taskForm.type"
            :disabled="busy || undefined"
            @change="selectTaskType"
          >
            <md-select-option value="DAILY">
              <div slot="headline">
                {{ t('admin.growth.tasks.typeDaily') }}
              </div>
            </md-select-option>
            <md-select-option value="ONCE">
              <div slot="headline">
                {{ t('admin.growth.tasks.typeOnce') }}
              </div>
            </md-select-option>
          </md-outlined-select>
        </div>
        <div class="ui-dialog-field-group">
          <label class="ui-dialog-field-label" for="growth-task-name">{{ t('admin.growth.tasks.name') }}</label>
          <div class="ui-dialog-field">
            <input id="growth-task-name" v-model="taskForm.name" data-testid="admin-growth-task-name" type="text" maxlength="100" class="ui-dialog-field__input">
          </div>
        </div>
        <div class="ui-dialog-field-group">
          <label class="ui-dialog-field-label" for="growth-task-desc">{{ t('admin.growth.tasks.description') }}</label>
          <div class="ui-dialog-field ui-dialog-field--textarea">
            <textarea id="growth-task-desc" v-model="taskForm.description" data-testid="admin-growth-task-desc" rows="2" class="ui-dialog-field__input" />
          </div>
        </div>
        <div class="grid gap-3 sm:grid-cols-3">
          <div class="ui-dialog-field-group">
            <label class="ui-dialog-field-label" for="growth-task-exp">{{ t('admin.growth.tasks.expReward') }}</label>
            <div class="ui-dialog-field">
              <input id="growth-task-exp" v-model.number="taskForm.expReward" type="number" min="0" class="ui-dialog-field__input">
            </div>
          </div>
          <div class="ui-dialog-field-group">
            <label class="ui-dialog-field-label" for="growth-task-pts">{{ t('admin.growth.tasks.pointsReward') }}</label>
            <div class="ui-dialog-field">
              <input id="growth-task-pts" v-model.number="taskForm.pointsReward" type="number" min="0" class="ui-dialog-field__input">
            </div>
          </div>
          <div class="ui-dialog-field-group">
            <label class="ui-dialog-field-label" for="growth-task-limit">{{ t('admin.growth.tasks.dailyLimit') }}</label>
            <div class="ui-dialog-field">
              <input id="growth-task-limit" v-model.number="taskForm.dailyLimit" type="number" min="0" class="ui-dialog-field__input">
            </div>
          </div>
        </div>
        <label class="inline-flex cursor-pointer items-center gap-2 pt-1 text-sm text-[var(--md-sys-color-on-surface)]">
          <md-checkbox :checked="taskForm.isActive || undefined" @change="taskForm.isActive = !taskForm.isActive" />
          <span>{{ t('admin.growth.tasks.isActive') }}</span>
        </label>
      </form>
      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" :disabled="busy" @click="editingTask = null">
          {{ t('admin.common.cancel') }}
        </button>
        <button type="button" data-testid="admin-growth-task-save" class="ui-dialog-btn ui-dialog-btn--primary" :disabled="busy || !taskForm.taskCode.trim()" @click="submitTask">
          {{ t('admin.common.save') }}
        </button>
      </template>
    </ModalDialog>

    <!-- 签到周期编辑弹窗 -->
    <ModalDialog
      :open="editingSignIn !== null"
      icon="i-lucide-calendar-check"
      :title="editingSignIn?.index === null ? t('admin.growth.createSignIn') : t('admin.growth.editSignIn')"
      data-testid="admin-growth-signin-dialog"
      @close="editingSignIn = null"
    >
      <form id="admin-growth-signin-form" class="ui-dialog-form" @submit.prevent="submitSignIn">
        <p class="ui-dialog-lead">
          {{ t('admin.growth.signin.replaceHint') }}
        </p>
        <div class="grid gap-3 sm:grid-cols-3">
          <div class="ui-dialog-field-group">
            <label class="ui-dialog-field-label" for="growth-signin-day">{{ t('admin.growth.signin.dayNumber') }}</label>
            <div class="ui-dialog-field">
              <input id="growth-signin-day" v-model.number="signInForm.dayNumber" type="number" min="1" required class="ui-dialog-field__input">
            </div>
          </div>
          <div class="ui-dialog-field-group">
            <label class="ui-dialog-field-label" for="growth-signin-pts">{{ t('admin.growth.signin.rewardPoints') }}</label>
            <div class="ui-dialog-field">
              <input id="growth-signin-pts" v-model.number="signInForm.rewardPoints" type="number" min="0" class="ui-dialog-field__input">
            </div>
          </div>
          <div class="ui-dialog-field-group">
            <label class="ui-dialog-field-label" for="growth-signin-exp">{{ t('admin.growth.signin.rewardExp') }}</label>
            <div class="ui-dialog-field">
              <input id="growth-signin-exp" v-model.number="signInForm.rewardExp" type="number" min="0" class="ui-dialog-field__input">
            </div>
          </div>
        </div>
        <div class="ui-dialog-field-group">
          <label class="ui-dialog-field-label" for="growth-signin-extra">{{ t('admin.growth.signin.extraReward') }}</label>
          <div class="ui-dialog-field ui-dialog-field--textarea">
            <textarea id="growth-signin-extra" v-model="signInForm.extraReward" rows="2" class="ui-dialog-field__input font-mono text-xs" />
          </div>
        </div>
        <label class="inline-flex cursor-pointer items-center gap-2 pt-1 text-sm text-[var(--md-sys-color-on-surface)]">
          <md-checkbox :checked="signInForm.isCycleEnd || undefined" @change="signInForm.isCycleEnd = !signInForm.isCycleEnd" />
          <span>{{ t('admin.growth.signin.isCycleEnd') }}</span>
        </label>
      </form>
      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" :disabled="busy" @click="editingSignIn = null">
          {{ t('admin.common.cancel') }}
        </button>
        <button type="button" data-testid="admin-growth-signin-save" class="ui-dialog-btn ui-dialog-btn--primary" :disabled="busy" @click="submitSignIn">
          {{ t('admin.common.save') }}
        </button>
      </template>
    </ModalDialog>

    <ConfirmDialog
      :open="Boolean(deleteTarget)"
      :title="t('admin.growth.deleteTitle')"
      :message="t('admin.growth.deleteConfirm')"
      :confirm-label="t('admin.common.delete')"
      tone="danger"
      @close="deleteTarget = null"
      @confirm="confirmDelete"
    />
  </section>
</template>

<style scoped>
/* 继承全局 admin-table-card 与 ui-dialog-* 样式 */
</style>
