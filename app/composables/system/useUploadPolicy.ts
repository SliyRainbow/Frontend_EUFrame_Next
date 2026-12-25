import { useI18n } from '#imports'
import type { UploadCategoryKey, UploadRule } from '../../types/system'
import { acceptAttribute, checkUpload, defaultUploadRules, uploadSizeLabel } from '../../utils/uploadPolicy'
import { useSiteSettings } from './useSiteSettings'

const FALLBACK_UPLOAD_RULES = defaultUploadRules()

/**
 * 上传规则（后台「上传设置」配置，经公开站点设置下发）：选文件框的 accept、给作者的提示、上传前的预检。
 * 预检只为让作者早点知道；真正的拦截在上传接口。
 */
export function useUploadPolicy() {
  const { t, locale } = useI18n()
  const { settings } = useSiteSettings()

  function rule(category: UploadCategoryKey): UploadRule {
    return settings?.value?.upload?.[category] ?? FALLBACK_UPLOAD_RULES[category]
  }

  function formats(category: UploadCategoryKey): string {
    return new Intl.ListFormat(locale.value, { type: 'conjunction' }).format(rule(category).extensions)
  }

  function sizeLabel(category: UploadCategoryKey): string {
    return uploadSizeLabel(rule(category).maxBytes)
  }

  /** 「支持 jpg、png 和 webp，单个不超过 25 MB」；这一类没开放时说明原因 */
  function hint(category: UploadCategoryKey): string {
    return rule(category).extensions.length
      ? t('upload.hint', { formats: formats(category), size: sizeLabel(category) })
      : t('upload.closed')
  }

  /** 这个文件传不了的原因（带文件名）；能传时返回空串 */
  function problem(file: Pick<File, 'name' | 'size'>, category: UploadCategoryKey): string {
    switch (checkUpload(file, rule(category))) {
      case 'closed': return t('upload.closed')
      case 'extension': return t('upload.rejected.extension', { name: file.name, formats: formats(category) })
      case 'size': return t('upload.rejected.size', { name: file.name, size: sizeLabel(category) })
      default: return ''
    }
  }

  return {
    rule,
    formats,
    sizeLabel,
    hint,
    problem,
    accept: (category: UploadCategoryKey) => acceptAttribute(rule(category)),
    closed: (category: UploadCategoryKey) => !rule(category).extensions.length
  }
}
