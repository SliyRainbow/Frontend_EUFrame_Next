import type { ContentArticleType } from '../model/content-article'

/** 各品类在创作中心、投稿编辑器里统一使用的图标。 */
export const CONTENT_TYPE_ICONS: Record<ContentArticleType, string> = {
  VIDEO: 'i-lucide-video',
  MUSIC: 'i-lucide-music-2',
  LITERATURE: 'i-lucide-book-open',
  GALLERY: 'i-lucide-images',
  GAME: 'i-lucide-gamepad-2'
}
