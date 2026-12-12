const KB = 1024
const MB = KB * 1024
const GB = MB * 1024
const TB = GB * 1024

/** 文件大小的简短写法（B / KB / MB / GB），审核台与下载列表展示用。 */
export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes)) return '—'
  if (bytes < KB) return `${bytes} B`
  if (bytes < MB) return `${(bytes / KB).toFixed(1)} KB`
  if (bytes < GB) return `${(bytes / MB).toFixed(2)} MB`
  if (bytes < TB) return `${(bytes / GB).toFixed(2)} GB`
  return `${(bytes / TB).toFixed(2)} TB`
}
