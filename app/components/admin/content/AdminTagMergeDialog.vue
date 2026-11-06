<script setup lang="ts">
/**
 * 把一个标签设为另一个标签的同义词：先搜出规范标签，再确认。
 *
 * 候选只列规范标签（本身是同义词的不能当目标，服务端也会拒绝），并排除要合并的这个。
 * 确认文案把后果讲清楚：挂着它的作品当场改挂，取消同义词也不会改回去。
 * 只负责选与确认，合并请求由调用方发出。
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import AdminSearchField from '../AdminSearchField.vue'
import ModalDialog from '../../ui/ModalDialog.vue'
import { fetchAdminContentTags } from '../../../features/content/api/content-tag-admin'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import type { AdminContentTag, ContentTagRef } from '../../../features/content/model/content-tag'

const props = defineProps<{
  /** 要并掉的标签；null 时关闭 */
  source: AdminContentTag | null
  apiBase?: string
  merging: boolean
}>()

const emit = defineEmits<{
  close: []
  confirm: [canonical: ContentTagRef]
}>()

const { t } = useI18n()
const CANDIDATE_LIMIT = 8

const keyword = ref('')
const candidates = ref<AdminContentTag[]>([])
const searching = ref(false)
const searched = ref(false)
const selected = ref<ContentTagRef | null>(null)
const { sessionKey } = useAuthSession()
const identity = computed(() => JSON.stringify([sessionKey.value, props.source?.id]))
const searches = useRequestScope(identity)

const title = computed(() => props.source ? t('admin.contentTags.merge.title', { name: props.source.name }) : '')

watch(identity, () => {
  keyword.value = ''
  candidates.value = []
  searched.value = false
  selected.value = null
  searching.value = false
}, { flush: 'sync' })

async function search(value: string) {
  const query = value.trim()
  searches.invalidate()
  selected.value = null
  if (!query) {
    candidates.value = []
    searched.value = false
    searching.value = false
    return
  }
  const request = searches.begin()
  searching.value = true
  try {
    const page = await fetchAdminContentTags({ keyword: query, page: 1, size: CANDIDATE_LIMIT + 1 }, { apiBase: props.apiBase, signal: request.signal })
    if (!request.current()) return
    candidates.value = page.items
      .filter(tag => tag.canonical === null && tag.id !== props.source?.id)
      .slice(0, CANDIDATE_LIMIT)
    searched.value = true
  } catch {
    // 提示由全局 http 钩子负责；候选保持原样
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
    data-testid="admin-tag-merge-dialog"
    icon="i-lucide-merge"
    :title="title"
    max-width="32rem"
    @close="emit('close')"
  >
    <div v-if="source" class="space-y-4">
      <p class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('admin.contentTags.merge.hint') }}
      </p>
      <AdminSearchField
        v-model="keyword"
        test-id="admin-tag-merge-search"
        :placeholder="t('admin.contentTags.merge.searchPlaceholder')"
        :disabled="merging"
        @search="search"
      />
      <md-list v-if="candidates.length" data-testid="admin-tag-merge-candidates" class="merge-candidates">
        <md-list-item
          v-for="tag in candidates"
          :key="tag.id"
          type="button"
          :data-testid="`admin-tag-merge-candidate-${tag.id}`"
          :class="{ 'merge-candidates__item--active': selected?.id === tag.id }"
          @click="selected = { id: tag.id, name: tag.name }"
        >
          <span slot="headline">{{ tag.name }}</span>
          <span slot="supporting-text">{{ t('admin.contentTags.usage', { count: tag.usageCount }) }}</span>
          <UIcon v-if="selected?.id === tag.id" slot="end" name="i-lucide-check" />
        </md-list-item>
      </md-list>
      <p v-else-if="searched && !searching" class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('admin.contentTags.merge.noCandidates') }}
      </p>

      <p
        v-if="selected"
        data-testid="admin-tag-merge-consequence"
        class="rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container-low)] px-3 py-2.5 text-sm leading-relaxed text-[var(--md-sys-color-on-surface)]"
      >
        {{ t('admin.contentTags.merge.consequence', { alias: source.name, canonical: selected.name, count: source.usageCount }) }}
      </p>

      <div class="flex justify-end gap-2">
        <md-outlined-button type="button" @click="emit('close')">{{ t('common.cancel') }}</md-outlined-button>
        <md-filled-button
          data-testid="admin-tag-merge-confirm"
          :disabled="!selected || merging || undefined"
          @click="selected && emit('confirm', selected)"
        >
          {{ t('admin.contentTags.merge.confirm') }}
        </md-filled-button>
      </div>
    </div>
  </ModalDialog>
</template>

<style scoped>
.merge-candidates {
  max-height: 16rem;
  overflow-y: auto;
  background: transparent;
}
.merge-candidates__item--active { background: var(--md-sys-color-secondary-container); }
</style>
