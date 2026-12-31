/**
 * 作品标签与全文检索同义词治理领域模型。
 *
 * 标签被并成同义词（别名 → 规范标签）后：存量挂别名的作品当场改挂规范标签，后续新填写别名自动替换为规范标签，
 * 同时驱动站内检索引擎（Meilisearch 与关系型兜底）实时按同义词等价组做双向召回。
 */
export interface ContentTagRef {
  id: string
  name: string
}

/** 后台标签列表的一行。usageCount 不分作品状态；canonical 不为 null 表示它是别名。 */
export interface AdminContentTag extends ContentTagRef {
  usageCount: number
  canonical: ContentTagRef | null
  aliasCount: number
}

/** 一次合并或新增同义词的结果：movedArticles 是原来挂着别名、改挂了规范标签的作品数。 */
export interface ContentTagAliasResult {
  alias: ContentTagRef
  canonical: ContentTagRef
  movedArticles: number
}

export type TagAliasCandidateReason
  = | 'LEXICAL_NORMALIZED'
    | 'DOMAIN_LEXICON'
    | 'NAME_SIMILARITY'
    | 'BILINGUAL_CO_OCCURRENCE'

/** 算法挖掘出的潜在同义标签候选对，供编辑或管理员人工审核采纳或排除。 */
export interface ContentTagAliasCandidate {
  alias: AdminContentTag
  canonical: AdminContentTag
  reasonCode: TagAliasCandidateReason | string
  confidencePercent: number
  sharedArticles: number
}

/** 作品全文检索引擎与同义词词典运行状态快照。 */
export interface ContentSearchEngineStatus {
  activeEngine: 'MEILISEARCH' | 'POSTGRES_FALLBACK'
  meilisearchConfigured: boolean
  meilisearchHealthy: boolean
  indexReady: boolean
  indexedDocuments: number
  activeSynonymGroups: number
  lastSyncedAt: string | null
}

export interface AdminContentTagPage {
  items: AdminContentTag[]
  /** 从 1 开始 */
  page: number
  totalPages: number
  totalElements: number
}

const DECIMAL_ID_RE = /^\d+$/

export function tagPairKeyOf(firstId: string, secondId: string): string {
  const left = firstId.trim()
  const right = secondId.trim()
  const lowFirst = DECIMAL_ID_RE.test(left) && DECIMAL_ID_RE.test(right)
    ? BigInt(left) < BigInt(right)
    : left < right
  return lowFirst ? `${left}:${right}` : `${right}:${left}`
}
