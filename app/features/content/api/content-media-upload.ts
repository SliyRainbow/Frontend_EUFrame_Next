import {
  buildOptions,
  getDefaultFetcher,
  unwrap,
  type Fetcher
} from '../../../services/http'
import type {
  CompletionResult,
  CreateMediaUploadSessionInput,
  PartAuthorization,
  UploadedPart,
  UploadSession
} from '../model/media-upload'

export interface MediaUploadApiOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

function request<T>(
  path: string,
  fallbackMessage: string,
  options: MediaUploadApiOptions,
  method?: string,
  body?: unknown,
  headers?: Record<string, string>
): Promise<T> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(() => fetcher<T>(path, buildOptions({
    apiBase: options.apiBase,
    method,
    body,
    headers,
    signal: options.signal
  })), fallbackMessage)
}

function sessionPath(sessionId: string): string {
  return `/api/content/media-upload-sessions/${encodeURIComponent(sessionId)}`
}

export function createMediaUploadSession(
  input: CreateMediaUploadSessionInput,
  idempotencyKey: string,
  options: MediaUploadApiOptions = {}
): Promise<UploadSession> {
  return request(
    '/api/content/media-upload-sessions',
    'api.content.createMediaUploadSession',
    options,
    'POST',
    input,
    { 'Idempotency-Key': idempotencyKey }
  )
}

export function getMediaUploadSession(
  sessionId: string,
  options: MediaUploadApiOptions = {}
): Promise<UploadSession> {
  return request(sessionPath(sessionId), '获取上传会话失败', options)
}

export function listMediaUploadParts(
  sessionId: string,
  options: MediaUploadApiOptions = {}
): Promise<UploadedPart[]> {
  return request(`${sessionPath(sessionId)}/parts`, '获取已上传分片失败', options)
}

export function authorizeMediaUploadPart(
  sessionId: string,
  partNumber: number,
  options: MediaUploadApiOptions = {}
): Promise<PartAuthorization> {
  return request(
    `${sessionPath(sessionId)}/parts/${partNumber}/authorization`,
    'api.content.authorizeMediaUploadPart',
    options,
    'POST'
  )
}

export function uploadProxyMediaPart(
  sessionId: string,
  partNumber: number,
  blob: Blob,
  options: MediaUploadApiOptions = {}
): Promise<UploadedPart> {
  return request(
    `${sessionPath(sessionId)}/parts/${partNumber}`,
    'api.content.uploadProxyMediaPart',
    options,
    'PUT',
    blob,
    { 'Content-Type': 'application/octet-stream' }
  )
}

export function completeMediaUploadSession(
  sessionId: string,
  options: MediaUploadApiOptions = {}
): Promise<CompletionResult> {
  return request(`${sessionPath(sessionId)}/complete`, '完成上传失败', options, 'POST')
}

export function abortMediaUploadSession(
  sessionId: string,
  options: MediaUploadApiOptions = {}
): Promise<UploadSession> {
  return request(sessionPath(sessionId), '取消上传失败', options, 'DELETE')
}
