import { normalizeId, type ApiId } from '../../../utils/id'
import type { ContentTagRef } from '../model/content-tag'

/** 服务端的标签引用（ContentTagView.TagRef）。id 按项目约定下发为字符串，也兼容数字。 */
export interface ApiContentTagRef {
  id: ApiId
  name: string
}

export function mapContentTagRef(tag: ApiContentTagRef): ContentTagRef {
  return { id: normalizeId(tag.id, 'tag id'), name: tag.name }
}
