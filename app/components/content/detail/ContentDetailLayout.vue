<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import { isArticleLoginRequired, isArticleNotFoundError } from '../../../features/content/api/articleDetail'
import { useI18n } from '#imports'
import { useAuthDialog } from '../../../composables/auth/useAuthDialog'

const props = withDefaults(defineProps<{
  pageTestId: string
  mainTestId?: string
  sidebarTestId?: string
  sidebarClass?: string
  /** 详情不可见时隐藏两侧工具栏，并把引导内容置于主区域中央。 */
  focusMode?: boolean
  loadError?: unknown
  failureMessage?: string
  notFoundMessage?: string
  retry?: () => Promise<unknown>
}>(), {
  mainTestId: undefined,
  sidebarTestId: undefined,
  sidebarClass: '',
  focusMode: false,
  loadError: undefined,
  failureMessage: undefined,
  notFoundMessage: undefined,
  retry: undefined
})
const retryPending = ref(false)
const failed = computed(() => !props.focusMode && (Boolean(props.loadError) || retryPending.value))
const focused = computed(() => props.focusMode || failed.value)
const missing = computed(() => isArticleNotFoundError(props.loadError))
const loginRequired = computed(() => isArticleLoginRequired(props.loadError))
const { t } = useI18n()
const { openAuthDialog } = useAuthDialog()
const interactive = ref(false)
onMounted(() => { interactive.value = true })

async function retryLoad() {
  if (retryPending.value || !props.retry) return
  retryPending.value = true
  try {
    await props.retry()
  } finally {
    retryPending.value = false
  }
}
</script>

<template>
  <div
    :data-testid="pageTestId"
    :class="[
      'grid gap-6',
      focused ? 'grid-cols-1' : 'lg:grid-cols-[5.5rem_minmax(0,1fr)] xl:grid-cols-[5.5rem_minmax(0,1fr)_20rem]',
      !focused && $slots.discussion ? 'xl:grid-rows-[auto_1fr]' : ''
    ]"
  >
    <aside v-if="!focused" :aria-label="t('contentMeta.actionsRegion')" class="contents lg:order-1 lg:block" :class="{ 'lg:row-span-3 xl:row-span-2': $slots.discussion }">
      <slot name="actions" />
    </aside>

    <div
      :data-testid="mainTestId"
      :class="[
        'order-1 min-w-0 lg:order-2',
        focused
          ? 'flex min-h-[60vh] w-full items-center justify-center'
          : 'space-y-5'
      ]"
    >
      <LoadErrorState v-if="loginRequired" :title="t('contentAccess.login')" icon="i-lucide-lock-keyhole" :message="t('contentAccess.membersOnly')" :retryable="false">
        <template #actions>
          <md-filled-button data-testid="content-member-login" :disabled="!interactive" @click="openAuthDialog('login')">
            {{ t('contentAccess.login') }}
          </md-filled-button>
        </template>
      </LoadErrorState>
      <LoadErrorState v-else-if="failed" :message="missing ? notFoundMessage : failureMessage" :pending="retryPending" :retryable="!missing && Boolean(retry)" @retry="retryLoad" />
      <slot v-else />
    </div>

    <aside v-if="!focused" :data-testid="sidebarTestId" :aria-label="t('contentMeta.sidebarRegion')" :class="['order-3 min-w-0 space-y-5 lg:col-start-2 xl:col-start-3 xl:row-start-1 xl:pt-10', { 'xl:row-span-2': $slots.discussion }, sidebarClass]">
      <slot name="sidebar" />
    </aside>

    <!-- 独立讨论区在窄屏排于侧栏内容之后，宽屏接续正文；侧栏内容仅挂载一次。 -->
    <div v-if="!focused && $slots.discussion" class="order-4 min-w-0 lg:col-start-2 xl:row-start-2">
      <slot name="discussion" />
    </div>
  </div>
</template>
