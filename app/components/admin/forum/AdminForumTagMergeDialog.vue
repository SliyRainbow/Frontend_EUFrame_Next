<script setup lang="ts">
/**
 * 社区论坛 · 话题与标签合并对话框：
 * 仅在同类型词条（`#话题` 并入 `#话题`、`帖子标签` 并入 `帖子标签`）内检索目标，
 * 确认后由服务端原子迁移关联帖子并移除原词条。
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import SearchField from '../../ui/SearchField.vue'
import ModalDialog from '../../ui/ModalDialog.vue'
import { fetchAdminForumTags, type AdminForumTagItem } from '../../../features/forum/api/admin'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'

const props = defineProps<{
  source: AdminForumTagItem | null
  apiBase?: string
  merging: boolean
}>()

const emit = defineEmits<{
  close: []
  confirm: [target: { id: string, name: string }]
}>()

const { t } = useI18n()
const CANDIDATE_LIMIT = 8

const keyword = ref('')
const candidates = ref<AdminForumTagItem[]>([])
const searching = ref(false)
const searched = ref(false)
const selected = ref<{ id: string, name: string } | null>(null)
const { sessionKey } = useAuthSession()
const identity = computed(() => JSON.stringify([sessionKey.value, props.source?.id, props.source?.kind]))
const searches = useRequestScope(identity)

const title = computed(() => {
  if (!props.source) return ''
  return t(
    props.source.kind === 'TOPIC'
      ? 'admin.forum.tags.merge.topicTitle'
      : 'admin.forum.tags.merge.tagTitle',
    { name: props.source.name }
  )
})

watch(identity, () => {
  keyword.value = ''
  candidates.value = []
  searched.value = false
  selected.value = null
  searching.value = false
}, { flush: 'sync' })

async function search(value: string) {
  const query = value.trim().replace(/^#+/, '').trim()
  searches.invalidate()
  selected.value = null
  if (!query || !props.source) {
    candidates.value = []
    searched.value = false
    searching.value = false
    return
  }
  const request = searches.begin()
  searching.value = true
  try {
    const page = await fetchAdminForumTags(
      { filter: props.source.kind, keyword: query, page: 1, size: CANDIDATE_LIMIT + 1 },
      { apiBase: props.apiBase, signal: request.signal }
    )
    if (!request.current()) return
    candidates.value = page.items
      .filter(item => item.id !== props.source?.id)
      .slice(0, CANDIDATE_LIMIT)
    searched.value = true
  } catch {
    // 全局 HTTP 拦截器负责错误反馈
  } finally {
    if (request.current()) searching.value = false
    request.finish()
  }
}
</script>

<!-- Material Web components expose native named slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <ModalDialog
    :open="source !== null"
    data-testid="admin-forum-tag-merge-dialog"
    icon="i-lucide-merge"
    :title="title"
    max-width="32rem"
    @close="!merging && emit('close')"
  >
    <div v-if="source" class="ui-dialog-form">
      <p class="ui-dialog-lead">
        {{ t('admin.forum.tags.merge.hint') }}
      </p>
      <SearchField
        v-model="keyword"
        test-id="admin-forum-tag-merge-search"
        :placeholder="t('admin.forum.tags.merge.searchPlaceholder')"
        :disabled="merging"
        @search="search"
      />
      <md-list v-if="candidates.length" data-testid="admin-forum-tag-merge-candidates" class="merge-candidates">
        <md-list-item
          v-for="item in candidates"
          :key="item.id"
          type="button"
          :data-testid="`admin-forum-tag-merge-candidate-${item.id}`"
          :class="{ 'merge-candidates__item--active': selected?.id === item.id }"
          @click="selected = { id: item.id, name: item.name }"
        >
          <span slot="headline">#{{ item.name }}</span>
          <span slot="supporting-text">
            {{ t('admin.forum.tags.merge.usage', { total: item.usageCount, published: item.publishedCount }) }}
          </span>
          <UIcon v-if="selected?.id === item.id" slot="end" name="i-lucide-check" />
        </md-list-item>
      </md-list>
      <p v-else-if="searched && !searching" class="ui-dialog-lead !mb-0">
        {{ t('admin.forum.tags.merge.noCandidates') }}
      </p>

      <p
        v-if="selected"
        data-testid="admin-forum-tag-merge-consequence"
        class="m-0 rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container-low)] px-3 py-2.5 text-sm leading-relaxed text-[var(--md-sys-color-on-surface)]"
      >
        {{ t('admin.forum.tags.merge.consequence', { source: source.name, target: selected.name, count: source.usageCount }) }}
      </p>
    </div>
    <template #actions>
      <button
        type="button"
        :disabled="merging"
        class="ui-dialog-btn ui-dialog-btn--text"
        @click="!merging && emit('close')"
      >
        {{ t('common.cancel') }}
      </button>
      <button
        type="button"
        data-testid="admin-forum-tag-merge-confirm"
        :disabled="!selected || merging"
        class="ui-dialog-btn ui-dialog-btn--primary"
        @click="selected && emit('confirm', selected)"
      >
        {{ t('admin.forum.tags.merge.confirm') }}
      </button>
    </template>
  </ModalDialog>
</template>

<style scoped>
.merge-candidates {
  max-height: 16rem;
  overflow-y: auto;
  background: transparent;
}
.merge-candidates__item--active {
  background: var(--md-sys-color-secondary-container);
}
</style>
