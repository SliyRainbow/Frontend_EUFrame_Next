/** 投稿草稿的校验原语：作品通用字段与各品类内容共用，报错路径与后端字段一一对应。 */

export interface ContentDraftValidationIssue {
  path: string
  code: 'required' | 'invalid' | 'too_long' | 'too_many' | 'too_many_videos' | 'duplicate' | 'image_not_allowed' | 'host_not_allowed'
}

export type ContentDraftValidationMode = 'draft' | 'submit'

const POSITIVE_ID = /^[1-9]\d*$/
export const LANGUAGE_TAG = /^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/

export function pushRequired(issues: ContentDraftValidationIssue[], path: string, value: string) {
  if (!value.trim()) issues.push({ path, code: 'required' })
}

export function pushLength(issues: ContentDraftValidationIssue[], path: string, value: string, max: number) {
  if (value.trim().length > max) issues.push({ path, code: 'too_long' })
}

export function pushId(issues: ContentDraftValidationIssue[], path: string, value: string, required: boolean) {
  const normalized = value.trim()
  if (!normalized) {
    if (required) issues.push({ path, code: 'required' })
    return
  }
  if (!POSITIVE_ID.test(normalized)) issues.push({ path, code: 'invalid' })
}

export function optionalId(value: string): string | undefined {
  const normalized = value.trim()
  return normalized || undefined
}
