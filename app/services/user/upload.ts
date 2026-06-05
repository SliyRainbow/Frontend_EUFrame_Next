/**
 * 文件上传服务：对接 euframe-core 的 /api/file/upload 端点。
 *
 * 后端契约：
 *   POST /api/file/upload  multipart form data: file=<Blob>
 *     -> Result<string>  // 返回最终可访问的 URL
 *
 * 存储后端通过 Spring 配置切换（LocalStorageService / Pan123StorageService），
 * 前端不感知，只关心最终 URL。
 */
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../http'

export interface UploadServiceOptions {
  apiBase?: string
  fetcher?: Fetcher
  /** Cookie 鉴权下无需传——保留兼容非浏览器调用方 */
  token?: string
}

export async function uploadFile(file: Blob, options: UploadServiceOptions = {}): Promise<string> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const form = new FormData()
  // 后端 controller 用 @RequestParam("file") 取参，字段名固定为 "file"
  form.append('file', file, file instanceof File ? file.name : 'upload.bin')
  return unwrap(
    fetcher<string>(
      '/api/file/upload',
      buildOptions({ apiBase: options.apiBase, token: options.token, method: 'POST', body: form })
    ),
    '文件上传失败'
  )
}
