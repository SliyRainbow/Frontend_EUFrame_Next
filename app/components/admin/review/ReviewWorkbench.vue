<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import ContentRichTextEditor from '../../content/editor/ContentRichTextEditor.vue'
import ReviewMediaEditor from './ReviewMediaEditor.vue'
import { sanitizeRichText } from '../../../features/content/presentation/rich-text-sanitizer'
import type { AdminReviewAttachmentPayload, AdminReviewDetail, AdminReviewMediaReplacementPayload, AdminReviewRevisionPayload } from '../../../services/admin/content'

const props = defineProps<{ detail: AdminReviewDetail; busy?: boolean }>()
const emit = defineEmits<{
  close: []
  approve: [note?: string]
  reject: [note?: string]
  revise: [payload: AdminReviewRevisionPayload]
}>()

const editing = ref(false)
const internalNote = ref('')
const tagInput = ref('')
const draft = reactive({
  title: '', summary: '', bodyHtml: '', coverAssetId: null as string | null, tags: [] as string[],
  attachments: [] as AdminReviewAttachmentPayload[], replacements: [] as AdminReviewMediaReplacementPayload[], note: ''
})

const imageOptions = computed(() => props.detail.media.filter(media => media.mediaKind === 'IMAGE' && media.status === 'READY'))
const selectedCoverUrl = computed(() => {
  if (!draft.coverAssetId) return null
  return imageOptions.value.find(item => item.id === draft.coverAssetId)?.previewUrl ?? props.detail.coverUrl
})
const canSave = computed(() => Boolean(draft.title.trim() && draft.note.trim()) && !props.busy)
const statusLabel = computed(() => ({ IN_REVIEW: '待审核', PUBLISHED: '已发布', REJECTED: '已驳回' })[props.detail.status] ?? props.detail.status)
const typeLabel = computed(() => ({ VIDEO: '视频', MUSIC: '音乐', LITERATURE: '文章', GALLERY: '图集', GAME: '游戏' })[props.detail.type] ?? props.detail.type)
const attachmentRoles = new Set(['ATTACHMENT', 'SOURCE', 'DOWNLOAD', 'PROMOTION'])
const riskMessages: Record<string, { title: string; description: string }> = {
  EMPTY_SUMMARY: { title: '缺少摘要', description: '列表与分享卡片无法展示内容概述，建议补充摘要。' },
  MISSING_REQUIRED_MEDIA: { title: '缺少必要媒体', description: '视频或音乐稿件未关联可发布的主媒体。' },
  MEDIA_NOT_READY: { title: '媒体尚未就绪', description: '存在仍在处理或处理失败的文件，暂不建议通过。' }
}
const contentChecks = computed(() => props.detail.riskFlags.map(code => riskMessages[code] ?? { title: '需要人工确认', description: `系统返回检查代码：${code}` }))

watch(() => [props.detail.id, props.detail.version], () => {
  resetDraft()
  internalNote.value = ''
  editing.value = false
}, { immediate: true })

function resetDraft() {
  draft.title = props.detail.title
  draft.summary = props.detail.summary ?? ''
  draft.bodyHtml = props.detail.bodyHtml ?? ''
  draft.coverAssetId = props.detail.coverAssetId
  draft.tags = [...props.detail.tags]
  draft.attachments = props.detail.media.filter(media => attachmentRoles.has(media.role)).map(media => ({
    assetId: media.id, role: media.role as AdminReviewAttachmentPayload['role'], caption: media.caption ?? media.originalFilename ?? undefined
  }))
  draft.replacements = []
  draft.note = ''
  tagInput.value = ''
}

function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}

function startEditing() { resetDraft(); editing.value = true }
function cancelEditing() { resetDraft(); editing.value = false }
function selectCover(id: string | null) { draft.coverAssetId = id }
function addTags() {
  const additions = tagInput.value.split(/[,，\n]/).map(tag => tag.trim()).filter(Boolean)
  additions.forEach((tag) => { if (!draft.tags.some(item => item.toLocaleLowerCase() === tag.toLocaleLowerCase())) draft.tags.push(tag) })
  tagInput.value = ''
}
function removeTag(index: number) { draft.tags.splice(index, 1) }

function submitRevision() {
  if (!canSave.value) return
  emit('revise', {
    title: draft.title.trim(),
    summary: draft.summary.trim(),
    bodyHtml: draft.bodyHtml,
    coverAssetId: draft.coverAssetId,
    tags: [...draft.tags],
    attachments: [...draft.attachments],
    mediaReplacements: [...draft.replacements],
    note: draft.note.trim(),
    version: props.detail.version
  })
}

function formatDate(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

function formatSize(bytes: number): string {
  if (!Number.isFinite(bytes)) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`
}
</script>

<!-- Material Web components use native named slots; Vue's deprecated slot-attribute rule only targets Vue components. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <div class="review-workbench" aria-label="稿件审核详情">
    <header class="review-toolbar">
      <div class="review-toolbar__leading">
        <md-icon-button aria-label="返回稿件列表" @click="emit('close')">
          <UIcon name="i-lucide-arrow-left" class="size-5" />
        </md-icon-button>
        <div class="min-w-0">
          <p class="review-eyebrow">内容审核 / #{{ detail.id }}</p>
          <h2>{{ editing ? '编辑稿件' : '稿件详情' }}</h2>
        </div>
      </div>
      <div class="review-toolbar__actions">
        <div class="review-toolbar__meta"><i /><span>{{ statusLabel }}</span><span>版本 {{ detail.version }}</span></div>
        <md-text-button v-if="!editing && ['IN_REVIEW', 'PUBLISHED'].includes(detail.status)" @click="startEditing">
          <UIcon slot="icon" name="i-lucide-pencil" />编辑稿件
        </md-text-button>
      </div>
    </header>

    <md-divider />

    <div class="review-layout">
      <main class="review-document">
        <template v-if="editing">
          <section class="review-section review-section--editor">
            <div class="review-section__heading">
              <div><p class="review-eyebrow">受控修订</p><h3>内容信息</h3></div>
              <p>只能修正展示内容；作者、投稿类型与源媒体不可无痕变更。</p>
            </div>
            <md-outlined-text-field
              class="material-field" label="标题" required :value="draft.title" :maxlength="200"
              @input="draft.title = valueFromEvent($event)"
            />
            <md-outlined-text-field
              class="material-field" type="textarea" label="摘要" :rows="4" :value="draft.summary" :maxlength="500"
              supporting-text="用于列表页与分享卡片的内容概述" @input="draft.summary = valueFromEvent($event)"
            />
            <div class="tag-editor">
              <md-outlined-text-field
                class="material-field" label="标签" :value="tagInput" :maxlength="60"
                supporting-text="使用逗号分隔多个标签，最多 30 个" @input="tagInput = valueFromEvent($event)" @keydown.enter.prevent="addTags" @blur="addTags"
              />
              <md-chip-set v-if="draft.tags.length" class="tag-set" aria-label="文章标签">
                <md-input-chip v-for="(tag, index) in draft.tags" :key="`${tag}-${index}`" :label="tag" remove-only @remove="removeTag(index)" />
              </md-chip-set>
            </div>
          </section>

          <md-divider />

          <section class="review-section">
            <div class="review-section__heading"><div><p class="review-eyebrow">媒体信息</p><h3>封面</h3></div></div>
            <div class="cover-editor">
              <div class="cover-preview">
                <img v-if="selectedCoverUrl" :src="selectedCoverUrl" alt="当前选择的稿件封面">
                <div v-else class="cover-empty"><UIcon name="i-lucide-image-off" /><span>未选择封面</span></div>
              </div>
              <div class="cover-options" role="radiogroup" aria-label="稿件封面">
                <label class="cover-option">
                  <md-radio name="review-cover" value="none" :checked="draft.coverAssetId === null" @change="selectCover(null)" />
                  <span>不使用封面</span>
                </label>
                <label v-for="media in imageOptions" :key="media.id" class="cover-option">
                  <md-radio name="review-cover" :value="media.id" :checked="draft.coverAssetId === media.id" @change="selectCover(media.id)" />
                  <img :src="media.previewUrl" alt="">
                  <span>{{ media.originalFilename || `图片 #${media.id}` }}</span>
                </label>
                <p v-if="!imageOptions.length" class="supporting-copy">该稿件没有可作为封面的已就绪图片素材。</p>
              </div>
            </div>
          </section>

          <md-divider />

          <section class="review-section">
            <div class="review-section__heading"><div><p class="review-eyebrow">文件与引用</p><h3>关联媒体</h3></div><span>支持新增附件与更换引用文件</span></div>
            <ReviewMediaEditor
              :media="detail.media" :attachments="draft.attachments" :replacements="draft.replacements" :disabled="busy"
              @update:attachments="draft.attachments = $event" @update:replacements="draft.replacements = $event"
            />
          </section>

          <md-divider />

          <section class="review-section">
            <div class="review-section__heading"><div><p class="review-eyebrow">正文</p><h3>稿件内容</h3></div></div>
            <ContentRichTextEditor v-model="draft.bodyHtml" :max-length="500000" test-id="admin-review-body" />
          </section>

          <md-divider />

          <section class="review-section">
            <div class="review-section__heading"><div><p class="review-eyebrow">修订记录</p><h3>保存说明</h3></div></div>
            <md-outlined-text-field
              class="material-field" type="textarea" label="修订说明" required :rows="3" :value="draft.note" :maxlength="1000"
              supporting-text="仅审核团队可见，请说明修改内容与理由" @input="draft.note = valueFromEvent($event)"
            />
            <div class="review-inline-actions">
              <md-text-button :disabled="busy" @click="cancelEditing">取消</md-text-button>
              <md-filled-button :disabled="!canSave" @click="submitRevision">
                <UIcon slot="icon" name="i-lucide-save" />保存修订
              </md-filled-button>
            </div>
          </section>
        </template>

        <template v-else>
          <section class="media-stage">
            <img v-if="detail.coverUrl" :src="detail.coverUrl" alt="稿件封面">
            <div v-else class="cover-empty"><UIcon name="i-lucide-image-off" /><span>作者未设置封面</span></div>
          </section>

          <section class="review-section article-section">
            <div class="article-heading">
              <p class="review-eyebrow">{{ typeLabel }} · {{ formatDate(detail.createdAt) }}</p>
              <h1>{{ detail.title }}</h1>
              <p v-if="detail.summary" class="article-summary">{{ detail.summary }}</p>
            </div>
            <md-divider />
            <!-- eslint-disable-next-line vue/no-v-html -- 后端与前端均执行白名单净化 -->
            <article v-if="detail.bodyHtml" class="prose max-w-none dark:prose-invert" v-html="sanitizeRichText(detail.bodyHtml)" />
            <p v-else class="empty-copy">该稿件没有正文。</p>
          </section>

        </template>
      </main>

      <aside class="review-inspector">
        <section class="inspector-section">
          <p class="review-eyebrow">投稿者</p>
          <h3>作者信息</h3>
          <div class="author-row"><div class="author-avatar">{{ (detail.authorNickname || detail.authorUsername).slice(0, 1).toUpperCase() }}</div><div><strong>{{ detail.authorNickname || detail.authorUsername }}</strong><span>@{{ detail.authorUsername }} · ID {{ detail.authorId }}</span></div></div>
          <dl class="metric-list"><div><dt>累计投稿</dt><dd>{{ detail.authorSubmissionCount }}</dd></div><div><dt>历史驳回</dt><dd>{{ detail.authorRejectedCount }}</dd></div></dl>
        </section>
        <md-divider />
        <section class="inspector-section">
          <p class="review-eyebrow">基础信息</p><h3>稿件属性</h3>
          <dl class="definition-list"><div><dt>内容类型</dt><dd>{{ typeLabel }}</dd></div><div><dt>可见性</dt><dd>{{ detail.visibility }}</dd></div><div><dt>内容分级</dt><dd>{{ detail.contentRating }}</dd></div><div><dt>更新时间</dt><dd>{{ formatDate(detail.updatedAt) }}</dd></div></dl>
          <md-chip-set v-if="detail.tags.length" class="detail-tags" aria-label="稿件标签"><md-assist-chip v-for="tag in detail.tags" :key="tag" :label="tag" /></md-chip-set>
        </section>
        <md-divider />
        <section class="inspector-section">
          <p class="review-eyebrow">稿件文件</p><h3>关联媒体 <span class="section-count">{{ detail.media.length }}</span></h3>
          <div v-if="detail.media.length" class="compact-media-list">
            <article v-for="media in detail.media" :key="`${media.role}-${media.id}`"><UIcon :name="media.mediaKind === 'IMAGE' ? 'i-lucide-image' : media.mediaKind === 'VIDEO' ? 'i-lucide-video' : media.mediaKind === 'AUDIO' ? 'i-lucide-audio-lines' : 'i-lucide-file'" /><div><strong>{{ media.caption || media.originalFilename || `素材 #${media.id}` }}</strong><span>{{ media.role }} · {{ formatSize(media.byteSize) }} · {{ media.status }}</span></div></article>
          </div>
          <p v-else class="empty-copy">该稿件没有关联媒体。</p>
        </section>
        <md-divider />
        <section class="inspector-section">
          <p class="review-eyebrow">内容检查</p><h3>检查结果</h3>
          <div v-if="contentChecks.length" class="content-checks"><article v-for="check in contentChecks" :key="check.title"><UIcon name="i-lucide-triangle-alert" /><div><strong>{{ check.title }}</strong><p>{{ check.description }}</p></div></article></div>
          <div v-else class="content-checks content-checks--ok"><article><UIcon name="i-lucide-circle-check" /><div><strong>基础检查通过</strong><p>未发现缺失字段或未就绪文件，仍需审核员人工判断内容质量与合规性。</p></div></article></div>
        </section>
        <md-divider />
        <section v-if="!editing" class="inspector-section">
          <md-outlined-text-field
            class="material-field" type="textarea" label="内部审核备注" :rows="4" :value="internalNote" :maxlength="1000"
            supporting-text="仅审核团队可见，不会发送给作者" @input="internalNote = valueFromEvent($event)"
          />
        </section>
        <md-divider />
        <section class="inspector-section">
          <p class="review-eyebrow">操作轨迹</p><h3>审核历史</h3>
          <div v-if="detail.history.length" class="timeline">
            <article v-for="event in detail.history" :key="event.id">
              <span class="timeline__dot" /><div class="timeline__content"><div><strong>{{ event.action }}</strong><time>{{ formatDate(event.createdAt) }}</time></div><p>{{ event.reviewerName || `审核员 #${event.reviewerId}` }} · {{ event.fromStatus }} → {{ event.toStatus }}</p><p v-if="event.reasonCode || event.reason" class="timeline__reason">{{ event.reasonCode }} {{ event.reason }}</p><p v-if="event.internalNote">内部：{{ event.internalNote }}</p></div>
            </article>
          </div>
          <p v-else class="empty-copy">暂无审核记录。</p>
        </section>
      </aside>
    </div>

    <template v-if="!editing && detail.status === 'IN_REVIEW'">
      <md-divider />
      <footer class="review-action-bar">
        <p><strong>审核结论</strong><span>提交前请确认正文、封面、媒体与风险信息。</span></p>
        <div>
          <md-outlined-button class="reject-button" :disabled="busy" @click="emit('reject', internalNote.trim() || undefined)">
            <UIcon slot="icon" name="i-lucide-circle-x" />驳回
          </md-outlined-button>
          <md-filled-button :disabled="busy" @click="emit('approve', internalNote.trim() || undefined)">
            <UIcon slot="icon" name="i-lucide-circle-check" />通过审核
          </md-filled-button>
        </div>
      </footer>
    </template>
  </div>
</template>

<style scoped>
.review-workbench { display:flex; height:100%; max-height:100%; flex-direction:column; overflow:hidden; color:var(--md-sys-color-on-surface); background:var(--md-sys-color-surface); }
.review-toolbar { display:flex; min-height:64px; align-items:center; justify-content:space-between; gap:20px; padding:6px 14px; background:var(--md-sys-color-surface); }
.review-toolbar__leading,.review-toolbar__actions { display:flex; min-width:0; align-items:center; gap:12px; }
.review-toolbar h2 { max-width:720px; overflow:hidden; margin:2px 0 0; text-overflow:ellipsis; white-space:nowrap; font-size:18px; font-weight:600; }
.review-toolbar__meta { display:flex; align-items:center; gap:8px; color:var(--md-sys-color-on-surface-variant); font-size:12px; white-space:nowrap; }
.review-toolbar__meta i { width:7px; height:7px; border-radius:50%; background:#e18c00; }
.review-toolbar__meta span + span { margin-left:4px; padding-left:12px; border-left:1px solid var(--md-sys-color-outline-variant); }
.review-eyebrow { margin:0; color:var(--md-sys-color-primary); font-size:11px; font-weight:700; letter-spacing:.08em; text-transform:uppercase; }
.review-layout { display:grid; min-height:0; flex:1; grid-template-columns:minmax(0,1fr) 360px; overflow:auto; background:var(--md-sys-color-surface-container-low); }
.review-document { min-width:0; background:var(--md-sys-color-surface-container-lowest); }
.review-inspector { border-left:1px solid var(--md-sys-color-outline-variant); background:var(--md-sys-color-surface); }
.review-section,.inspector-section { padding:28px 32px; }
.review-section--editor { display:grid; gap:20px; }
.review-section__heading { display:flex; align-items:start; justify-content:space-between; gap:16px; margin-bottom:20px; }
.review-section__heading h3,.inspector-section h3 { margin:4px 0 0; font-size:18px; font-weight:600; }
.review-section__heading > p,.review-section__heading > span,.supporting-copy,.empty-copy { color:var(--md-sys-color-on-surface-variant); font-size:13px; }
.material-field { width:100%; }
.media-stage { display:grid; width:100%; aspect-ratio:16/6; max-height:420px; place-items:center; overflow:hidden; background:var(--md-sys-color-surface-container-highest); }
.media-stage > img { width:100%; height:100%; object-fit:cover; }
.cover-empty { display:flex; align-items:center; flex-direction:column; gap:10px; color:var(--md-sys-color-on-surface-variant); font-size:13px; }
.cover-empty svg { width:36px; height:36px; }
.article-section { padding-top:36px; padding-bottom:48px; }
.article-heading { max-width:900px; margin:0 auto 28px; }
.article-heading h1 { margin:8px 0 12px; font-size:clamp(26px,3vw,40px); line-height:1.25; font-weight:700; }
.article-summary { margin:0; color:var(--md-sys-color-on-surface-variant); font-size:16px; line-height:1.7; }
.article-section > .prose,.article-section > .empty-copy { max-width:900px; margin:32px auto 0; color:var(--md-sys-color-on-surface); line-height:1.85; }
.article-section :deep(.prose :where(h1,h2,h3,h4,strong)) { color:var(--md-sys-color-on-surface); }
.article-section :deep(.prose a) { color:var(--md-sys-color-primary); }
.cover-editor { display:grid; grid-template-columns:minmax(260px,42%) 1fr; gap:24px; }
.cover-preview { display:grid; aspect-ratio:16/9; place-items:center; overflow:hidden; border-radius:var(--md-sys-shape-large,16px); background:var(--md-sys-color-surface-container-high); }
.cover-preview > img { width:100%; height:100%; object-fit:cover; }
.cover-options { display:flex; flex-direction:column; gap:4px; }
.cover-option { display:flex; min-height:52px; align-items:center; gap:10px; padding:4px 8px; border-radius:var(--md-sys-shape-medium,12px); cursor:pointer; }
.cover-option:hover { background:var(--md-sys-color-surface-container-low); }
.cover-option img { width:64px; aspect-ratio:16/9; border-radius:8px; object-fit:cover; }
.cover-option span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:13px; }
.tag-editor { display:grid; gap:10px; }
.tag-set,.detail-tags { display:flex; flex-wrap:wrap; gap:6px; }
.detail-tags { margin-top:16px; }
.review-inline-actions { display:flex; justify-content:flex-end; gap:8px; margin-top:20px; }
.media-list { display:grid; gap:1px; border:1px solid var(--md-sys-color-outline-variant); background:var(--md-sys-color-outline-variant); }
.media-item { display:grid; grid-template-columns:180px 1fr; min-width:0; background:var(--md-sys-color-surface); }
.media-item__preview { display:grid; min-height:110px; place-items:center; overflow:hidden; background:var(--md-sys-color-surface-container-highest); }
.media-item__preview :where(img,video) { width:100%; height:100%; object-fit:contain; }
.media-item__preview audio { width:90%; }
.media-item__meta { display:grid; min-width:0; grid-template-columns:minmax(0,1fr) auto; align-items:start; gap:12px; padding:16px; }
.media-item__meta strong,.media-item__meta span { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.media-item__meta span { margin-top:4px; color:var(--md-sys-color-on-surface-variant); font-size:12px; }
.media-item__meta dl { display:grid; grid-column:1/-1; grid-template-columns:90px 1fr; gap:8px; margin:4px 0 0; font-size:11px; }
.media-item__meta dl div { min-width:0; }
.media-item__meta dt,.definition-list dt { color:var(--md-sys-color-on-surface-variant); }
.media-item__meta dd,.definition-list dd { margin:2px 0 0; }
.hash { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-family:monospace; }
.inspector-section { padding:24px; }
.author-row { display:flex; align-items:center; gap:12px; margin-top:18px; }
.author-avatar { display:grid; width:44px; height:44px; flex:none; place-items:center; border-radius:50%; color:var(--md-sys-color-on-primary-container); background:var(--md-sys-color-primary-container); font-weight:700; }
.author-row strong,.author-row span { display:block; }
.author-row span { margin-top:3px; color:var(--md-sys-color-on-surface-variant); font-size:12px; }
.metric-list { display:grid; grid-template-columns:1fr 1fr; gap:8px; margin:18px 0 0; }
.metric-list div { padding:12px; border-radius:var(--md-sys-shape-medium,12px); background:var(--md-sys-color-surface-container-low); }
.metric-list dt { color:var(--md-sys-color-on-surface-variant); font-size:11px; }
.metric-list dd { margin:4px 0 0; font-size:22px; font-weight:600; }
.definition-list { display:grid; gap:14px; margin:18px 0 0; }
.definition-list div { display:flex; justify-content:space-between; gap:16px; font-size:13px; }
.definition-list dd { text-align:right; font-weight:600; }
.section-count { color:var(--md-sys-color-on-surface-variant); font-size:12px; font-weight:500; }
.compact-media-list { display:grid; gap:10px; margin-top:16px; }
.compact-media-list article { display:flex; min-width:0; align-items:flex-start; gap:10px; }
.compact-media-list article > svg { width:18px; height:18px; flex:none; margin-top:1px; color:var(--md-sys-color-primary); }
.compact-media-list article > div { min-width:0; }
.compact-media-list strong,.compact-media-list span { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.compact-media-list strong { font-size:12px; }
.compact-media-list span { margin-top:3px; color:var(--md-sys-color-on-surface-variant); font-size:10px; }
.content-checks { margin-top:16px; }
.content-checks article { display:flex; align-items:flex-start; gap:10px; padding:12px; border-radius:var(--md-sys-shape-medium); color:var(--md-sys-color-on-error-container); background:var(--md-sys-color-error-container); }
.content-checks article > svg { width:18px; height:18px; flex:none; margin-top:1px; }
.content-checks strong { display:block; font-size:12px; }
.content-checks p { margin:4px 0 0; font-size:11px; line-height:1.5; }
.content-checks--ok article { color:var(--md-sys-color-on-secondary-container); background:var(--md-sys-color-secondary-container); }
.risk-chips { display:flex; flex-wrap:wrap; gap:8px; margin-top:14px; }
.timeline { margin-top:18px; }
.timeline article { position:relative; margin-left:5px; padding:0 0 20px 18px; border-left:1px solid var(--md-sys-color-outline-variant); }
.timeline__dot { position:absolute; top:4px; left:-5px; width:9px; height:9px; border-radius:50%; background:var(--md-sys-color-primary); }
.timeline__content > div { display:flex; justify-content:space-between; gap:12px; font-size:12px; }
.timeline time { color:var(--md-sys-color-on-surface-variant); font-size:10px; }
.timeline p { margin:6px 0 0; color:var(--md-sys-color-on-surface-variant); font-size:11px; line-height:1.5; }
.timeline .timeline__reason { color:var(--md-sys-color-error); }
.review-action-bar { display:flex; min-height:76px; align-items:center; justify-content:space-between; gap:20px; padding:10px 20px 10px 28px; background:var(--md-sys-color-surface); }
.review-action-bar p strong,.review-action-bar p span { display:block; }
.review-action-bar p span { margin-top:3px; color:var(--md-sys-color-on-surface-variant); font-size:12px; }
.review-action-bar > div { display:flex; gap:10px; }
.reject-button { --md-outlined-button-label-text-color:var(--md-sys-color-error); --md-outlined-button-outline-color:var(--md-sys-color-error); --md-outlined-button-hover-label-text-color:var(--md-sys-color-error); }
@media (max-width:1100px) { .review-layout { display:block; } .review-inspector { border-top:1px solid var(--md-sys-color-outline-variant); border-left:0; } }
@media (max-width:700px) { .review-workbench { border-radius:0; } .review-toolbar { align-items:flex-start; } .review-toolbar__meta { display:none; } .review-section,.inspector-section { padding:22px 18px; } .media-stage { aspect-ratio:16/9; } .cover-editor,.media-item { grid-template-columns:1fr; } .review-action-bar { align-items:flex-start; flex-direction:column; padding:12px 16px; } .review-action-bar > div { width:100%; justify-content:flex-end; } }
</style>
