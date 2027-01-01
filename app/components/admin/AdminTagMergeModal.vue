<script setup lang="ts" generic="TCandidate extends AdminTagMergeCandidate">
/**
 * 后台标签/话题合并通用弹窗：
 * 统一承载检索框、`useRequestScope` 请求生命周期、候选列表选择、合并影响提示与确认动作，
 * 由各领域适配器提供检索接口与展示文案。
 */
import { computed, ref, shallowRef, watch } from 'vue'
import { useI18n } from '#imports'
import SearchField from '../ui/SearchField.vue'
import ModalDialog from '../ui/ModalDialog.vue'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useRequestScope } from '../../composables/ui/useRequestScope'

export interface AdminTagMergeCandidate {
  id: string
  name: string
}

const props = defineProps<{
  open: boolean
  /** 身份隔离键（如源标签 id 或 `${kind}:${id}`）；变化或会话切换时中止在途请求并重置状态 */
  identityKey: string
  title: string
  hint: string
  searchPlaceholder: string
  noCandidatesText: string
  confirmText: string
  merging: boolean
  /** 测试 ID 前缀，用于派生 dialog / search / candidates / candidate-{id} / consequence / confirm */
  testIdPrefix: string
  /** 规范化搜索词；返回空串时视为清空检索而非发起请求。默认 `value.trim()` */
  normalizeQuery?: (value: string) => string
  /** 检索并过滤合并目标候选列表 */
  searchCandidates: (query: string, signal: AbortSignal) => Promise<TCandidate[]>
  /** 选中目标后的影响说明文案 */
  consequenceText: (selected: AdminTagMergeCandidate) => string
  /** 候选项主标题格式化；默认返回 `candidate.name` */
  candidateHeadline?: (candidate: TCandidate) => string
  /** 候选项副标题格式化；省略时不渲染 supporting-text */
  candidateSupportingText?: (candidate: TCandidate) => string
}>()

const emit = defineEmits<{
  close: []
  confirm: [target: AdminTagMergeCandidate]
}>()

const { t } = useI18n()

const keyword = ref('')
const candidates = shallowRef<TCandidate[]>([])
const searching = ref(false)
const searched = ref(false)
const selected = ref<AdminTagMergeCandidate | null>(null)
const { sessionKey } = useAuthSession()
const identity = computed(() => JSON.stringify([sessionKey.value, props.identityKey]))
const searches = useRequestScope(identity)

watch(identity, () => {
  keyword.value = ''
  candidates.value = []
  searched.value = false
  selected.value = null
  searching.value = false
}, { flush: 'sync' })

async function search(value: string) {
  const query = props.normalizeQuery ? props.normalizeQuery(value) : value.trim()
  searches.invalidate()
  selected.value = null
  if (!query || !props.open) {
    candidates.value = []
    searched.value = false
    searching.value = false
    return
  }
  const request = searches.begin()
  searching.value = true
  try {
    const items = await props.searchCandidates(query, request.signal)
    if (!request.current()) return
    candidates.value = items
    searched.value = true
  } catch {
    // 提示由全局 http 钩子负责；候选保持原样
  } finally {
    if (request.current()) searching.value = false
    request.finish()
  }
}

function formatHeadline(candidate: TCandidate): string {
  return props.candidateHeadline ? props.candidateHeadline(candidate) : candidate.name
}

function selectCandidate(candidate: TCandidate) {
  if (props.merging) return
  selected.value = { id: candidate.id, name: candidate.name }
}
</script>

<!-- Material Web components expose native named slots. -->
<template>
  <ModalDialog
    :open="open"
    :data-testid="`${testIdPrefix}-dialog`"
    icon="i-lucide-merge"
    :title="title"
    max-width="32rem"
    @close="!merging && emit('close')"
  >
    <div v-if="open" class="ui-dialog-form">
      <p class="ui-dialog-lead">
        {{ hint }}
      </p>
      <SearchField
        v-model="keyword"
        :test-id="`${testIdPrefix}-search`"
        :placeholder="searchPlaceholder"
        :disabled="merging"
        @search="search"
      />
      <md-list v-if="candidates.length" :data-testid="`${testIdPrefix}-candidates`" class="merge-candidates">
        <md-list-item
          v-for="item in candidates"
          :key="item.id"
          type="button"
          :data-testid="`${testIdPrefix}-candidate-${item.id}`"
          :class="{ 'merge-candidates__item--active': selected?.id === item.id }"
          @click="selectCandidate(item)"
        >
          <span slot="headline">{{ formatHeadline(item) }}</span>
          <span v-if="candidateSupportingText" slot="supporting-text">{{ candidateSupportingText(item) }}</span>
          <UIcon v-if="selected?.id === item.id" slot="end" name="i-lucide-check" />
        </md-list-item>
      </md-list>
      <p v-else-if="searched && !searching" class="ui-dialog-lead !mb-0">
        {{ noCandidatesText }}
      </p>

      <p
        v-if="selected"
        :data-testid="`${testIdPrefix}-consequence`"
        class="m-0 rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container-low)] px-3 py-2.5 text-sm leading-relaxed text-[var(--md-sys-color-on-surface)]"
      >
        {{ consequenceText(selected) }}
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
        :data-testid="`${testIdPrefix}-confirm`"
        :disabled="!selected || merging"
        class="ui-dialog-btn ui-dialog-btn--primary"
        @click="selected && emit('confirm', selected)"
      >
        {{ confirmText }}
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
