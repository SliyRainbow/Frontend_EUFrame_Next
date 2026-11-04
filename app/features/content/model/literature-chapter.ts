/**
 * 读者读一章小说。章节随作品一起编辑，作者端的章节草稿在 content-draft-literature。
 *
 * @property publishedAt 这一章首次对读者可见的时间，缺失时为 null（不显示日期）
 */
export interface ReadableLiteratureChapter {
  id: string
  articleId: string
  position: number
  title: string
  bodyHtml: string
  wordCount: number
  publishedAt: string | null
  updatedAt: string
  previousChapterId: string | null
  nextChapterId: string | null
}
