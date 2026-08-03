<script setup lang="ts">
/**
 * 成长体系：等级 / 任务 / 签到三组规则。
 *
 * 设计取舍：
 *   - 三组数据共用一个 composable，UI 用 tab 切换分栏；视觉上像一个独立子模块，但不引入
 *     子路由——换 tab 不应触发整页 SSR 拉取，路由参数也无需保存（管理员每次进来都从头看）。
 *   - 行编辑用"草稿副本 + 存档替换"模式：drafts.levels 是当前可编辑数组；保存时拿单条提交，
 *     成功后 composable 里 reload，会用后端权威数据覆盖整个 drafts。这避免了"前端字段类型
 *     和后端校验冲突时草稿和真实状态不一致"的难调试场景。
 *   - 签到走整集替换：保存按钮放在表格上方，提交整个 drafts.signIn。
 */
import { onMounted, reactive, ref, watch } from 'vue'
import { definePageMeta, useI18n } from '#imports'
import PageHeader from '../../../components/content/common/PageHeader.vue'
import { useAdminGrowth } from '../../../composables/admin/useAdminGrowth'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useSeo } from '../../../composables/ui/useSeo'
import { ApiError } from '../../../services/http'
import type {
  AdminLevelRule,
  AdminSignInConfig,
  AdminTaskRule
} from '../../../services/admin/growth'

definePageMeta({
  layout: 'admin',
  middleware: ['admin']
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

function handleError(err: unknown) {
  if (err instanceof ApiError) err.silent = true
  feedback.error(err instanceof Error ? err : t('admin.common.operationFailed'))
}

function syncDrafts() {
  drafts.levels = growth.levels.value.map((r) => ({ ...r }))
  drafts.tasks = growth.tasks.value.map((r) => ({ ...r }))
  drafts.signIn = growth.signInConfigs.value.map((r) => ({ ...r }))
}

async function reload() {
  busy.value = true
  try {
    await growth.loadAll()
    syncDrafts()
  } catch (err) {
    handleError(err)
  } finally {
    busy.value = false
  }
}

watch(growth.levels, syncDrafts)
watch(growth.tasks, syncDrafts)
watch(growth.signInConfigs, syncDrafts)

// ============ Levels ============
function addLevel() {
  drafts.levels.push({ level: drafts.levels.length + 1, minExp: 0, name: '', icon: '', privileges: '' })
}
async function saveLevel(idx: number) {
  const rule = drafts.levels[idx]
  if (!rule) return
  busy.value = true
  try {
    await growth.persistLevel(rule)
    feedback.success(t('admin.common.saveSuccess'))
  } catch (err) {
    handleError(err)
  } finally {
    busy.value = false
  }
}
async function deleteLevel(idx: number) {
  const rule = drafts.levels[idx]
  if (!rule) return
  if (rule.id == null) {
    drafts.levels.splice(idx, 1)
    return
  }
  if (!confirm(t('admin.common.delete') + ' ?')) return
  busy.value = true
  try {
    await growth.removeLevel(rule.id)
    feedback.success(t('admin.common.deleteSuccess'))
  } catch (err) {
    handleError(err)
  } finally {
    busy.value = false
  }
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
  busy.value = true
  try {
    await growth.persistTask(rule)
    feedback.success(t('admin.common.saveSuccess'))
  } catch (err) {
    handleError(err)
  } finally {
    busy.value = false
  }
}
async function deleteTask(idx: number) {
  const rule = drafts.tasks[idx]
  if (!rule) return
  if (rule.id == null) {
    drafts.tasks.splice(idx, 1)
    return
  }
  if (!confirm(t('admin.common.delete') + ' ?')) return
  busy.value = true
  try {
    await growth.removeTask(rule.id)
    feedback.success(t('admin.common.deleteSuccess'))
  } catch (err) {
    handleError(err)
  } finally {
    busy.value = false
  }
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
  busy.value = true
  try {
    await growth.persistSignIn(drafts.signIn)
    feedback.success(t('admin.common.saveSuccess'))
  } catch (err) {
    handleError(err)
  } finally {
    busy.value = false
  }
}

onMounted(() => {
  void reload()
})
</script>

<template>
  <section data-testid="admin-growth-page" class="space-y-5">
    <PageHeader
      icon="i-lucide-trending-up"
      :title="t('admin.growth.title')"
      :description="t('admin.growth.subtitle')"
    >
      <template #actions>
        <button
          type="button"
          class="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          :disabled="busy"
          @click="reload"
        >
          <UIcon
            name="i-lucide-refresh-cw"
            :class="['size-3.5', busy ? 'animate-spin' : '']"
          />
          {{ t('admin.common.refresh') }}
        </button>
      </template>
    </PageHeader>

    <div class="rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div class="flex border-b border-slate-100 dark:border-slate-800">
        <button
          v-for="tab in (['levels','tasks','signin'] as Tab[])"
          :key="tab"
          type="button"
          :class="[
            'relative h-11 px-5 text-sm font-semibold transition',
            activeTab === tab
              ? 'text-blue-600 dark:text-blue-300'
              : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
          ]"
          @click="activeTab = tab"
        >
          {{ t(`admin.growth.tabs.${tab}`) }}
          <span
            v-if="activeTab === tab"
            class="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-blue-600 dark:bg-blue-400"
          />
        </button>
      </div>

      <!-- Levels -->
      <div v-if="activeTab === 'levels'" class="space-y-3 p-5">
        <div class="flex items-center justify-end">
          <button
            type="button"
            class="inline-flex h-8 items-center gap-1 rounded-md bg-blue-600 px-3 text-xs font-semibold text-white transition hover:bg-blue-500"
            @click="addLevel"
          >
            <UIcon name="i-lucide-plus" class="size-3.5" />
            {{ t('admin.common.add') }}
          </button>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="bg-slate-50 text-xs text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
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
              <tr v-for="(row, idx) in drafts.levels" :key="row.id ?? `new-${idx}`" class="border-t border-slate-100 dark:border-slate-800">
                <td class="px-3 py-2"><input v-model.number="row.level" type="number" class="h-8 w-16 rounded-md border border-slate-200 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-950"></td>
                <td class="px-3 py-2"><input v-model.number="row.minExp" type="number" class="h-8 w-24 rounded-md border border-slate-200 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-950"></td>
                <td class="px-3 py-2"><input v-model="row.name" type="text" class="h-8 w-32 rounded-md border border-slate-200 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-950"></td>
                <td class="px-3 py-2"><input v-model="row.icon" type="text" class="h-8 w-40 rounded-md border border-slate-200 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-950"></td>
                <td class="px-3 py-2"><input v-model="row.privileges" type="text" class="h-8 w-full min-w-48 rounded-md border border-slate-200 bg-white px-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"></td>
                <td class="px-3 py-2 text-right">
                  <div class="inline-flex gap-1">
                    <button type="button" class="inline-flex h-7 items-center rounded-md bg-blue-600 px-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50" :disabled="busy" @click="saveLevel(idx)">{{ t('admin.common.save') }}</button>
                    <button type="button" class="inline-flex h-7 items-center rounded-md border border-rose-200 bg-white px-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:border-rose-900/50 dark:bg-slate-900 dark:text-rose-300" :disabled="busy" @click="deleteLevel(idx)">{{ t('admin.common.delete') }}</button>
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
          <button
            type="button"
            class="inline-flex h-8 items-center gap-1 rounded-md bg-blue-600 px-3 text-xs font-semibold text-white transition hover:bg-blue-500"
            @click="addTask"
          >
            <UIcon name="i-lucide-plus" class="size-3.5" />
            {{ t('admin.common.add') }}
          </button>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="bg-slate-50 text-xs text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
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
              <tr v-for="(row, idx) in drafts.tasks" :key="row.id ?? `new-${idx}`" class="border-t border-slate-100 dark:border-slate-800">
                <td class="px-3 py-2"><input v-model="row.taskCode" type="text" class="h-8 w-32 rounded-md border border-slate-200 bg-white px-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"></td>
                <td class="px-3 py-2"><input v-model="row.name" type="text" class="h-8 w-32 rounded-md border border-slate-200 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-950"></td>
                <td class="px-3 py-2"><input v-model.number="row.expReward" type="number" class="h-8 w-20 rounded-md border border-slate-200 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-950"></td>
                <td class="px-3 py-2"><input v-model.number="row.pointsReward" type="number" class="h-8 w-20 rounded-md border border-slate-200 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-950"></td>
                <td class="px-3 py-2"><input v-model.number="row.dailyLimit" type="number" class="h-8 w-20 rounded-md border border-slate-200 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-950"></td>
                <td class="px-3 py-2">
                  <select v-model="row.type" class="h-8 w-24 rounded-md border border-slate-200 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-950">
                    <option value="DAILY">{{ t('admin.growth.tasks.typeDaily') }}</option>
                    <option value="ONCE">{{ t('admin.growth.tasks.typeOnce') }}</option>
                  </select>
                </td>
                <td class="px-3 py-2">
                  <input v-model="row.isActive" type="checkbox" class="size-4 accent-blue-600">
                </td>
                <td class="px-3 py-2 text-right">
                  <div class="inline-flex gap-1">
                    <button type="button" class="inline-flex h-7 items-center rounded-md bg-blue-600 px-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50" :disabled="busy" @click="saveTask(idx)">{{ t('admin.common.save') }}</button>
                    <button type="button" class="inline-flex h-7 items-center rounded-md border border-rose-200 bg-white px-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-50 dark:border-rose-900/50 dark:bg-slate-900 dark:text-rose-300" :disabled="busy" @click="deleteTask(idx)">{{ t('admin.common.delete') }}</button>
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
          <button
            type="button"
            class="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            @click="addSignInDay"
          >
            <UIcon name="i-lucide-plus" class="size-3.5" />
            {{ t('admin.common.add') }}
          </button>
          <button
            type="button"
            class="inline-flex h-8 items-center rounded-md bg-blue-600 px-3 text-xs font-semibold text-white transition hover:bg-blue-500 disabled:opacity-60"
            :disabled="busy"
            @click="saveSignInAll"
          >
            {{ t('admin.growth.signin.saveAll') }}
          </button>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="bg-slate-50 text-xs text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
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
              <tr v-for="(row, idx) in drafts.signIn" :key="row.id ?? `new-${idx}`" class="border-t border-slate-100 dark:border-slate-800">
                <td class="px-3 py-2"><input v-model.number="row.dayNumber" type="number" class="h-8 w-16 rounded-md border border-slate-200 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-950"></td>
                <td class="px-3 py-2"><input v-model.number="row.rewardPoints" type="number" class="h-8 w-20 rounded-md border border-slate-200 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-950"></td>
                <td class="px-3 py-2"><input v-model.number="row.rewardExp" type="number" class="h-8 w-20 rounded-md border border-slate-200 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-950"></td>
                <td class="px-3 py-2"><input v-model="row.extraReward" type="text" class="h-8 w-full min-w-48 rounded-md border border-slate-200 bg-white px-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"></td>
                <td class="px-3 py-2"><input v-model="row.isCycleEnd" type="checkbox" class="size-4 accent-blue-600"></td>
                <td class="px-3 py-2 text-right">
                  <button type="button" class="inline-flex h-7 items-center rounded-md border border-rose-200 bg-white px-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-900/50 dark:bg-slate-900 dark:text-rose-300" @click="removeSignInDay(idx)">{{ t('admin.common.delete') }}</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </section>
</template>
