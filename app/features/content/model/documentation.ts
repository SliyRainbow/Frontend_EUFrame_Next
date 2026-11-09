export type DocumentStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'

export interface DocumentCategory {
  id: string
  slug: string
  title: string
  description: string
  position: number
  version: number
}

export interface DocumentSummary {
  id: string
  categoryId: string
  categoryTitle: string
  slug: string
  title: string
  summary: string
  status: DocumentStatus
  position: number
  version: number
  updatedAt: string
}

export interface DocumentDetail extends DocumentSummary {
  bodyHtml: string
  publishedAt: string | null
}

export interface DocumentWrite {
  categoryId: string
  slug: string
  title: string
  summary: string
  bodyHtml: string
  status: DocumentStatus
  position: number
  version: number
}

export type DocumentCategoryWrite = Omit<DocumentCategory, 'id'>
