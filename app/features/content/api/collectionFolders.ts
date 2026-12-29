/**
 * 自定义收藏夹与作品归属 API（对应后端 `/api/v1/collections` 与 `/api/v1/users/{userId}/collections`）。
 *
 * 所有 64 位长整型主键统一以字符串形式暴露，避免超出 JS 安全整数范围。
 */
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'
import type { CollectionVisibility } from './defaultCollection'

export type { CollectionVisibility } from './defaultCollection'

export interface CollectionFolder {
  id: string
  name: string
  description: string | null
  visibility: CollectionVisibility
  isDefault: boolean
  itemCount: number
  createdAt: string
  updatedAt: string
}

export interface ArticleCollectionMembership {
  collected: boolean
  collectionIds: string[]
}

export interface CreateCollectionFolderInput {
  name: string
  description?: string | null
  visibility?: CollectionVisibility
}

export interface UpdateCollectionFolderInput {
  name?: string
  description?: string | null
  visibility?: CollectionVisibility
}

export interface CollectionFolderRequestOptions {
  apiBase?: string
  authToken?: string | null
  signal?: AbortSignal
  fetcher?: Fetcher
}

interface ApiCollectionFolder {
  id: ApiId
  name?: string | null
  description?: string | null
  visibility?: string | null
  isDefault?: boolean | null
  itemCount?: number | string | null
  createdAt?: string | null
  updatedAt?: string | null
}

interface ApiArticleCollectionMembership {
  collected?: boolean | null
  collectionIds?: ApiId[] | null
}

function requestOptions(options: CollectionFolderRequestOptions, method?: string, body?: unknown) {
  return buildOptions({
    apiBase: options.apiBase,
    token: options.authToken ?? undefined,
    signal: options.signal,
    method,
    body
  })
}

function normalizeVisibility(raw?: string | null): CollectionVisibility {
  return raw === 'PRIVATE' ? 'PRIVATE' : 'PUBLIC'
}

function mapCollectionFolder(raw: ApiCollectionFolder): CollectionFolder {
  return {
    id: normalizeId(raw.id, 'collection folder id'),
    name: String(raw.name ?? ''),
    description: raw.description == null ? null : String(raw.description),
    visibility: normalizeVisibility(raw.visibility),
    isDefault: Boolean(raw.isDefault),
    itemCount: Math.max(0, Number(raw.itemCount) || 0),
    createdAt: String(raw.createdAt ?? ''),
    updatedAt: String(raw.updatedAt ?? '')
  }
}

/** 查询当前登录用户的全部收藏夹（含默认与私密收藏夹）。 */
export async function fetchMyCollectionFolders(
  options: CollectionFolderRequestOptions = {}
): Promise<CollectionFolder[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const items = await unwrap(
    () => fetcher<ApiCollectionFolder[]>('/api/v1/collections', requestOptions(options)),
    'api.content.fetchCollectionFolders'
  )
  return (items ?? []).map(mapCollectionFolder)
}

/** 查询指定用户可见的收藏夹列表（本人返回全部，访客仅返回公开收藏夹）。 */
export async function fetchUserCollectionFolders(
  userId: ApiId,
  options: CollectionFolderRequestOptions = {}
): Promise<CollectionFolder[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const normalizedUserId = normalizeId(userId, 'user id')
  const items = await unwrap(
    () => fetcher<ApiCollectionFolder[]>(
      `/api/v1/users/${encodeURIComponent(normalizedUserId)}/collections`,
      requestOptions(options)
    ),
    'api.content.fetchCollectionFolders',
    { silent: true }
  )
  return (items ?? []).map(mapCollectionFolder)
}

/** 创建新的自定义收藏夹。 */
export async function createCollectionFolder(
  input: CreateCollectionFolderInput,
  options: CollectionFolderRequestOptions = {}
): Promise<CollectionFolder> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const body: Record<string, unknown> = {
    name: input.name.trim()
  }
  if (input.description !== undefined) body.description = input.description
  if (input.visibility !== undefined) body.visibility = input.visibility
  const folder = await unwrap(
    () => fetcher<ApiCollectionFolder>('/api/v1/collections', requestOptions(options, 'POST', body)),
    'api.content.createCollectionFolder',
    { silent: true }
  )
  return mapCollectionFolder(folder)
}

/** 更新收藏夹名称、简介或可见范围。 */
export async function updateCollectionFolder(
  collectionId: ApiId,
  input: UpdateCollectionFolderInput,
  options: CollectionFolderRequestOptions = {}
): Promise<CollectionFolder> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const normalizedId = normalizeId(collectionId, 'collection id')
  const body: Record<string, unknown> = {}
  if (input.name !== undefined) body.name = input.name.trim()
  if (input.description !== undefined) body.description = input.description
  if (input.visibility !== undefined) body.visibility = input.visibility
  const folder = await unwrap(
    () => fetcher<ApiCollectionFolder>(
      `/api/v1/collections/${encodeURIComponent(normalizedId)}`,
      requestOptions(options, 'PATCH', body)
    ),
    'api.content.updateCollectionFolder',
    { silent: true }
  )
  return mapCollectionFolder(folder)
}

/** 删除非默认自定义收藏夹。 */
export async function deleteCollectionFolder(
  collectionId: ApiId,
  options: CollectionFolderRequestOptions = {}
): Promise<boolean> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const normalizedId = normalizeId(collectionId, 'collection id')
  const result = await unwrap(
    () => fetcher<boolean>(
      `/api/v1/collections/${encodeURIComponent(normalizedId)}`,
      requestOptions(options, 'DELETE')
    ),
    'api.content.deleteCollectionFolder',
    { silent: true }
  )
  return Boolean(result)
}

/** 将作品加入指定收藏夹。 */
export async function addArticleToCollection(
  collectionId: ApiId,
  articleId: ApiId,
  options: CollectionFolderRequestOptions = {}
): Promise<boolean> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const normalizedCollectionId = normalizeId(collectionId, 'collection id')
  const normalizedArticleId = normalizeId(articleId, 'article id')
  const result = await unwrap(
    () => fetcher<boolean>(
      `/api/v1/collections/${encodeURIComponent(normalizedCollectionId)}/articles/${encodeURIComponent(normalizedArticleId)}`,
      requestOptions(options, 'PUT')
    ),
    'api.content.addArticleToCollection',
    { silent: true }
  )
  return Boolean(result)
}

/** 将作品移出指定收藏夹。 */
export async function removeArticleFromCollection(
  collectionId: ApiId,
  articleId: ApiId,
  options: CollectionFolderRequestOptions = {}
): Promise<boolean> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const normalizedCollectionId = normalizeId(collectionId, 'collection id')
  const normalizedArticleId = normalizeId(articleId, 'article id')
  const result = await unwrap(
    () => fetcher<boolean>(
      `/api/v1/collections/${encodeURIComponent(normalizedCollectionId)}/articles/${encodeURIComponent(normalizedArticleId)}`,
      requestOptions(options, 'DELETE')
    ),
    'api.content.removeArticleFromCollection',
    { silent: true }
  )
  return Boolean(result)
}

/** 查询作品在当前登录用户各收藏夹中的归属状态。 */
export async function fetchArticleCollectionMembership(
  articleId: ApiId,
  options: CollectionFolderRequestOptions = {}
): Promise<ArticleCollectionMembership> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const normalizedArticleId = normalizeId(articleId, 'article id')
  const result = await unwrap(
    () => fetcher<ApiArticleCollectionMembership>(
      `/api/v1/collections/articles/${encodeURIComponent(normalizedArticleId)}`,
      requestOptions(options)
    ),
    'api.content.fetchArticleCollectionMembership',
    { silent: true }
  )
  const collectionIds = (result?.collectionIds ?? []).map(id => normalizeId(id, 'collection id'))
  return {
    collected: Boolean(result?.collected ?? collectionIds.length > 0),
    collectionIds
  }
}
