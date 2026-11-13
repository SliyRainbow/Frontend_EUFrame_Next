<script setup lang="ts">
/**
 * 帖子详情页的版主治理入口。
 *
 * 形态刻意做轻：一颗 ⋯ 图标按钮 + 下拉菜单，跟在标题下方那排元信息里，
 * 与楼主的"编辑/删除"同一行。之前那块琥珀色横幅把治理动作摊成一排大按钮，
 * 在阅读页里比正文还抢眼，而且这些动作一天用不到一次——收进菜单才是它该有的权重。
 *
 * 例外是**待审**与**已隐藏**：这两种状态下版主打开帖子就是为了处置，
 * 所以"通过/驳回""恢复显示"直接摆在外面，不藏进菜单。
 */
import { computed, ref } from 'vue'
import { useI18n } from '#imports'
import UMdMenu, { type UMdMenuItem } from '../UMdMenu.vue'
import ConfirmDialog from '../ui/ConfirmDialog.vue'
import { useForumBoards } from '../../composables/forum/useForumBoards'
import { useForumModeration } from '../../composables/forum/useForumModeration'
import { useFeedback } from '../../composables/ui/useFeedback'
import type { ForumTopicModerationAction } from '../../features/forum/api/forum-moderation'
import type { ForumTopicDetail } from '../../features/forum/api/forum'

const props = defineProps<{ topic: ForumTopicDetail }>()

const emit = defineEmits<{
  /** 治理动作成功，页面需要重新拉取帖子详情 */
  (event: 'changed'): void
  /** 帖子已被删除，页面应离开详情页 */
  (event: 'removed'): void
  /** 版主要编辑这篇（非自己的）帖子，由页面负责跳转到编辑器 */
  (event: 'edit'): void
}>()

const { t } = useI18n()
const feedback = useFeedback()
// 权限本身由页面加载（useForumModeration({ immediate: true })），这里只消费共享状态
const { canModerate, siteWide, submitting, runTopicAction } = useForumModeration()
// 版块目录同样由页面预取；移动帖子的下拉直接消费这份共享状态
const { boards } = useForumBoards()

const visible = computed(() => canModerate(props.topic.boardSlug))
const reviewable = computed(() => props.topic.status === 'PENDING')
/** 已隐藏的帖子只有治理方能打开（后端 requireVisible 放行），这时给的是恢复入口 */
const hidden = computed(() => props.topic.status === 'HIDDEN')
const pinned = computed(() => props.topic.pinnedScope !== 'NONE')
/** 版主不能动全站置顶的帖子（后端也会拦），置顶项直接禁用 */
const pinLockedByGlobal = computed(() => !siteWide.value && props.topic.pinnedScope === 'GLOBAL')

const items = computed<UMdMenuItem[]>(() => [
  {
    key: 'pin',
    label: pinned.value ? t('forum.moderation.unpin') : t('forum.moderation.pin'),
    icon: 'i-lucide-pin',
    disabled: pinLockedByGlobal.value
  },
  {
    key: 'feature',
    label: props.topic.featured ? t('forum.moderation.unfeature') : t('forum.moderation.feature'),
    icon: 'i-lucide-sparkles'
  },
  {
    key: 'lock',
    label: props.topic.locked ? t('forum.moderation.unlock') : t('forum.moderation.lock'),
    icon: props.topic.locked ? 'i-lucide-unlock' : 'i-lucide-lock'
  },
  { key: 'edit', label: t('forum.moderation.edit'), icon: 'i-lucide-pencil' },
  { key: 'move', label: t('forum.moderation.move'), icon: 'i-lucide-folder-input' },
  ...(hidden.value
    ? []
    : [{ key: 'hide', label: t('forum.moderation.hide'), icon: 'i-lucide-eye-off', danger: true }]),
  { key: 'delete', label: t('forum.moderation.delete'), icon: 'i-lucide-trash-2', danger: true }
])

/** 需要填理由的动作：弹窗确认后才执行 */
type ReasonKind = 'reject' | 'hide' | 'delete'
const reasonKind = ref<ReasonKind | null>(null)
const reason = ref('')

function openReason(kind: ReasonKind) {
  reasonKind.value = kind
  reason.value = ''
}

/** 移动目标版块弹窗：null 关闭 */
const moveTarget = ref<string | null>(null)
/** 只列别的版块——移到当前版块没有意义 */
const moveOptions = computed(() => boards.value.filter(board => board.slug !== props.topic.boardSlug))

function onSelect(item: UMdMenuItem) {
  switch (item.key) {
    case 'pin': return void run({ kind: 'pin', value: !pinned.value })
    case 'feature': return void run({ kind: 'feature', value: !props.topic.featured })
    case 'lock': return void run({ kind: 'lock', value: !props.topic.locked })
    case 'edit': return emit('edit')
    case 'move': {
      moveTarget.value = moveOptions.value[0]?.slug ?? ''
      return
    }
    case 'hide': return openReason('hide')
    case 'delete': return openReason('delete')
  }
}

async function confirmMove() {
  const board = moveTarget.value
  moveTarget.value = null
  if (board) await run({ kind: 'move', board })
}

async function run(action: ForumTopicModerationAction, removed = false) {
  try {
    const message = await runTopicAction(props.topic.id, action)
    if (message === null) return
    feedback.success({ title: message })
    if (removed) emit('removed')
    else emit('changed')
  } catch {
    // ApiError 已由全局 http-errors 插件 toast（403 会显示后端的判权文案）
  }
}

async function confirmReason() {
  const kind = reasonKind.value
  if (!kind) return
  const detail = reason.value.trim() || undefined
  reasonKind.value = null
  if (kind === 'reject') await run({ kind: 'review', approve: false, reason: detail })
  // 隐藏后留在页面上：治理方仍看得到这篇帖子，就地给出"恢复"入口
  else if (kind === 'hide') await run({ kind: 'hide', reason: detail })
  else await run({ kind: 'delete', reason: detail }, true)
}
</script>

<template>
  <div v-if="visible" data-testid="forum-moderator-menu" class="inline-flex items-center gap-1.5">
    <!-- 待审：审核就是打开这篇帖子的目的，动作不藏进菜单 -->
    <template v-if="reviewable">
      <button
        type="button"
        data-testid="moderator-approve"
        :disabled="submitting"
        class="inline-flex h-7 items-center gap-1 rounded-full bg-emerald-600 px-2.5 text-xs font-medium text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
        @click="run({ kind: 'review', approve: true })"
      >
        <UIcon name="i-lucide-check" class="size-3.5" />{{ t('forum.moderation.approve') }}
      </button>
      <button
        type="button"
        data-testid="moderator-reject"
        :disabled="submitting"
        class="inline-flex h-7 items-center gap-1 rounded-full border border-slate-200 px-2.5 text-xs text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        @click="openReason('reject')"
      >
        <UIcon name="i-lucide-x" class="size-3.5" />{{ t('forum.moderation.reject') }}
      </button>
    </template>

    <button
      v-if="hidden"
      type="button"
      data-testid="moderator-restore"
      :disabled="submitting"
      class="inline-flex h-7 items-center gap-1 rounded-full bg-emerald-600 px-2.5 text-xs font-medium text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
      @click="run({ kind: 'restore' })"
    >
      <UIcon name="i-lucide-eye" class="size-3.5" />{{ t('forum.moderation.restore') }}
    </button>

    <UMdMenu
      :items="items"
      :aria-label="siteWide ? t('forum.moderation.adminTitle') : t('forum.moderation.title')"
      :disabled="submitting"
      test-id="moderator-menu"
      trigger-class="size-7 rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-blue-600 dark:hover:bg-slate-800 dark:hover:text-blue-300"
      @select="onSelect"
    >
      <template #trigger>
        <UIcon name="i-lucide-more-horizontal" class="size-4" aria-hidden="true" />
      </template>
    </UMdMenu>

    <ConfirmDialog
      :open="reasonKind !== null"
      :message="reasonKind ? t(`forum.moderation.confirm.${reasonKind}`) : ''"
      :submitting="submitting"
      test-id="moderator-reason-dialog"
      confirm-test-id="forum-confirm-submit"
      @confirm="confirmReason"
      @close="reasonKind = null"
    >
      <textarea
        v-model="reason"
        data-testid="moderator-reason-input"
        rows="3"
        maxlength="500"
        :placeholder="t('forum.moderation.reasonPlaceholder')"
        class="w-full resize-none rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
      />
    </ConfirmDialog>

    <ConfirmDialog
      :open="moveTarget !== null"
      :message="t('forum.moderation.confirm.move')"
      :submitting="submitting"
      :confirm-disabled="!moveTarget"
      tone="primary"
      test-id="moderator-move-dialog"
      confirm-test-id="forum-confirm-submit"
      @confirm="confirmMove"
      @close="moveTarget = null"
    >
      <select
        v-if="moveTarget !== null"
        v-model="moveTarget"
        data-testid="moderator-move-board"
        class="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
      >
        <option v-for="option in moveOptions" :key="option.slug" :value="option.slug">
          {{ option.categoryName ? `${option.categoryName} / ${option.name}` : option.name }}
        </option>
      </select>
    </ConfirmDialog>
  </div>
</template>
