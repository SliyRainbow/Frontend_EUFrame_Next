<script setup lang="ts">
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
const { sessionKey } = useAuthSession()
const operations = useRequestScope(sessionKey)
watch(sessionKey, () => {
  drafts.levels = []; drafts.tasks = []; drafts.signIn = []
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

async function reload() {
  await run(growth.loadAll)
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

watch(growth.levels, value => { drafts.levels = value.map(rule => ({ ...rule })) })
watch(growth.tasks, value => { drafts.tasks = value.map(rule => ({ ...rule })) })
watch(growth.signInConfigs, value => { drafts.signIn = value.map(rule => ({ ...rule })) })

// ============ Levels ============
function addLevel() {
  drafts.levels.push({ level: drafts.levels.length + 1, minExp: 0, name: '', icon: '', privileges: '' })
}
async function saveLevel(idx: number) {
  const rule = drafts.levels[idx]
  if (!rule) return
  await run(() => growth.persistLevel({ ...rule }), 'admin.common.saveSuccess')
}
async function deleteLevel(idx: number) {
  const rule = drafts.levels[idx]
  if (!rule) return
  if (rule.id == null) {
    drafts.levels.splice(idx, 1)
    return
  }
  const id = rule.id
  await run(() => growth.removeLevel(id), 'admin.common.deleteSuccess')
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
  await run(() => growth.persistTask({ ...rule }), 'admin.common.saveSuccess')
}
async function deleteTask(idx: number) {
  const rule = drafts.tasks[idx]
  if (!rule) return
  if (rule.id == null) {
    drafts.tasks.splice(idx, 1)
    return
  }
  const id = rule.id
  await run(() => growth.removeTask(id), 'admin.common.deleteSuccess')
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
    >
      <template #actions>
        <md-outlined-button type="button" :disabled="busy" @click="reload">
          <UIcon slot="icon" name="i-lucide-refresh-cw" :class="busy ? 'animate-spin' : ''" />
          {{ t('admin.common.refresh') }}
        </md-outlined-button>
      </template>
    </PageHeader>

    <p v-if="growth.error.value" role="alert" class="text-sm text-[var(--md-sys-color-error)]">{{ t('admin.common.operationFailed') }}</p>
    <div v-if="growth.loaded.value" class="overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)]">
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
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="bg-[var(--md-sys-color-surface-container)] text-xs text-[var(--md-sys-color-on-surface-variant)]">
              <tr>
                <th class="h-9 px-3 text-left font-semibold">{{ t('admin.growth.levels.level') }}</th>
                <th class="h-9 px-3 text-left font-semibold">{{ t('admin.growth.levels.minExp') }}</th>
                <th class="h-9 px-3 text-left font-semibold">{{ t('admin.growth.levels.name') }}</th>
                <th class="h-9 px-3 text-left font-semibold">{{ t('admin.growth.levels.icon') }}</th>
                <th class="h-9 px-3 text-left font-semibold">{{ t('admin.growth.levels.privileges') }}</th>
                <th class="h-9 px-3 text-right font-semibold">{{ t('admin.users.columns.actions') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="!drafts.levels.length">
                <td colspan="6" class="h-16 text-center text-slate-400">{{ t('admin.common.empty') }}</td>
              </tr>
              <tr v-for="(row, idx) in drafts.levels" :key="row.id ?? `new-${idx}`" class="border-t border-[var(--md-sys-color-outline-variant)]">
                <td class="px-3 py-2"><md-outlined-text-field class="w-20" type="number" :value="String(row.level)" @input="row.level = numberFromEvent($event)" /></td>
                <td class="px-3 py-2"><md-outlined-text-field class="w-28" type="number" :value="String(row.minExp)" @input="row.minExp = numberFromEvent($event)" /></td>
                <td class="px-3 py-2"><md-outlined-text-field class="w-36" :value="row.name ?? ''" @input="row.name = valueFromEvent($event)" /></td>
                <td class="px-3 py-2"><md-outlined-text-field class="w-44" :value="row.icon ?? ''" @input="row.icon = valueFromEvent($event)" /></td>
                <td class="px-3 py-2"><md-outlined-text-field class="min-w-56" :value="row.privileges ?? ''" @input="row.privileges = valueFromEvent($event)" /></td>
                <td class="px-3 py-2 text-right">
                  <div class="inline-flex gap-1">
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
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="bg-[var(--md-sys-color-surface-container)] text-xs text-[var(--md-sys-color-on-surface-variant)]">
              <tr>
                <th class="h-9 px-3 text-left font-semibold">{{ t('admin.growth.tasks.taskCode') }}</th>
                <th class="h-9 px-3 text-left font-semibold">{{ t('admin.growth.tasks.name') }}</th>
                <th class="h-9 px-3 text-left font-semibold">{{ t('admin.growth.tasks.expReward') }}</th>
                <th class="h-9 px-3 text-left font-semibold">{{ t('admin.growth.tasks.pointsReward') }}</th>
                <th class="h-9 px-3 text-left font-semibold">{{ t('admin.growth.tasks.dailyLimit') }}</th>
                <th class="h-9 px-3 text-left font-semibold">{{ t('admin.growth.tasks.type') }}</th>
                <th class="h-9 px-3 text-left font-semibold">{{ t('admin.growth.tasks.isActive') }}</th>
                <th class="h-9 px-3 text-right font-semibold">{{ t('admin.users.columns.actions') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="!drafts.tasks.length">
                <td colspan="8" class="h-16 text-center text-slate-400">{{ t('admin.common.empty') }}</td>
              </tr>
              <tr v-for="(row, idx) in drafts.tasks" :key="row.id ?? `new-${idx}`" class="border-t border-[var(--md-sys-color-outline-variant)]">
                <td class="px-3 py-2"><md-outlined-text-field class="w-36" :value="row.taskCode" @input="row.taskCode = valueFromEvent($event)" /></td>
                <td class="px-3 py-2"><md-outlined-text-field class="w-36" :value="row.name ?? ''" @input="row.name = valueFromEvent($event)" /></td>
                <td class="px-3 py-2"><md-outlined-text-field class="w-24" type="number" :value="String(row.expReward)" @input="row.expReward = numberFromEvent($event)" /></td>
                <td class="px-3 py-2"><md-outlined-text-field class="w-24" type="number" :value="String(row.pointsReward)" @input="row.pointsReward = numberFromEvent($event)" /></td>
                <td class="px-3 py-2"><md-outlined-text-field class="w-24" type="number" :value="String(row.dailyLimit)" @input="row.dailyLimit = numberFromEvent($event)" /></td>
                <td class="px-3 py-2">
                  <md-outlined-select class="w-32" :value="row.type" @change="row.type = valueFromEvent($event)">
                    <md-select-option value="DAILY"><div slot="headline">{{ t('admin.growth.tasks.typeDaily') }}</div></md-select-option>
                    <md-select-option value="ONCE"><div slot="headline">{{ t('admin.growth.tasks.typeOnce') }}</div></md-select-option>
                  </md-outlined-select>
                </td>
                <td class="px-3 py-2">
                  <md-checkbox :checked="row.isActive" :aria-label="t('admin.growth.tasks.isActive')" @change="row.isActive = checkedFromEvent($event)" />
                </td>
                <td class="px-3 py-2 text-right">
                  <div class="inline-flex gap-1">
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
        <p class="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-700 dark:bg-amber-950/30 dark:text-amber-300">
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
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="bg-[var(--md-sys-color-surface-container)] text-xs text-[var(--md-sys-color-on-surface-variant)]">
              <tr>
                <th class="h-9 px-3 text-left font-semibold">{{ t('admin.growth.signin.dayNumber') }}</th>
                <th class="h-9 px-3 text-left font-semibold">{{ t('admin.growth.signin.rewardPoints') }}</th>
                <th class="h-9 px-3 text-left font-semibold">{{ t('admin.growth.signin.rewardExp') }}</th>
                <th class="h-9 px-3 text-left font-semibold">{{ t('admin.growth.signin.extraReward') }}</th>
                <th class="h-9 px-3 text-left font-semibold">{{ t('admin.growth.signin.isCycleEnd') }}</th>
                <th class="h-9 px-3 text-right font-semibold">{{ t('admin.users.columns.actions') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="!drafts.signIn.length">
                <td colspan="6" class="h-16 text-center text-slate-400">{{ t('admin.common.empty') }}</td>
              </tr>
              <tr v-for="(row, idx) in drafts.signIn" :key="row.id ?? `new-${idx}`" class="border-t border-[var(--md-sys-color-outline-variant)]">
                <td class="px-3 py-2"><md-outlined-text-field class="w-20" type="number" :value="String(row.dayNumber)" @input="row.dayNumber = numberFromEvent($event)" /></td>
                <td class="px-3 py-2"><md-outlined-text-field class="w-24" type="number" :value="String(row.rewardPoints ?? 0)" @input="row.rewardPoints = numberFromEvent($event)" /></td>
                <td class="px-3 py-2"><md-outlined-text-field class="w-24" type="number" :value="String(row.rewardExp ?? 0)" @input="row.rewardExp = numberFromEvent($event)" /></td>
                <td class="px-3 py-2"><md-outlined-text-field class="min-w-56" :value="row.extraReward ?? ''" @input="row.extraReward = valueFromEvent($event)" /></td>
                <td class="px-3 py-2"><md-checkbox :checked="Boolean(row.isCycleEnd)" :aria-label="t('admin.growth.signin.isCycleEnd')" @change="row.isCycleEnd = checkedFromEvent($event)" /></td>
                <td class="px-3 py-2 text-right">
                  <md-text-button class="danger-action" type="button" @click="removeSignInDay(idx)">{{ t('admin.common.delete') }}</md-text-button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <md-dialog v-if="deleteTarget" open aria-label="删除规则" @cancel="closeDeleteDialog">
      <UIcon slot="icon" name="i-lucide-trash-2" />
      <span slot="headline">删除规则</span>
      <p slot="content" class="m-0 text-sm text-[var(--md-sys-color-on-surface-variant)]">
        已保存的规则会立即从系统中删除，此操作无法撤销。
      </p>
      <div slot="actions">
        <md-text-button @click="closeDeleteDialog">取消</md-text-button>
        <md-filled-button class="danger-filled-action" @click="confirmDelete">确认删除</md-filled-button>
      </div>
    </md-dialog>
  </section>
</template>

<style scoped>
.danger-action {
  --md-text-button-label-text-color: var(--md-sys-color-error);
  --md-text-button-hover-label-text-color: var(--md-sys-color-error);
  --md-text-button-pressed-label-text-color: var(--md-sys-color-error);
}
.danger-filled-action {
  --md-filled-button-container-color: var(--md-sys-color-error);
  --md-filled-button-label-text-color: var(--md-sys-color-on-error);
}
</style>
