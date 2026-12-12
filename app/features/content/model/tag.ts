/**
 * 作品标签。标签可以被后台并成同义词（别名 → 规范标签）：合并时挂别名的作品当场改挂规范标签，
 * 以后谁再填别名，写入时自动换成规范标签。推荐里的兴趣、屏蔽给的都是规范标签。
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

/** 一次合并的结果：movedArticles 是原来挂着别名、改挂了规范标签的作品数。 */
export interface ContentTagAliasResult {
  alias: ContentTagRef
  canonical: ContentTagRef
  movedArticles: number
}

export interface AdminContentTagPage {
  items: AdminContentTag[]
  /** 从 1 开始 */
  page: number
  totalPages: number
  totalElements: number
}
