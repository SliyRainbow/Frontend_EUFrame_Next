import { describe, expect, it } from 'vitest'
import { diffChapterBodies, extractChapterParagraphs } from '../../app/features/content/presentation/content-literature-diff'

describe('content-literature-diff', () => {
  it('extracts normalized paragraphs and embedded image markers from chapter html', () => {
    const paragraphs = extractChapterParagraphs('<p>第一段 &amp; 开场</p><p><img src="/api/content/media-assets/88/content" alt=""></p><p>第二段<br>换行</p>')
    expect(paragraphs).toEqual([
      '第一段 & 开场',
      '[插图: /api/content/media-assets/88/content]',
      '第二段',
      '换行'
    ])
  })

  it('aligns modified paragraphs and collapses long unchanged runs around changes', () => {
    const unchanged = Array.from({ length: 6 }, (_, idx) => `<p>第 ${idx + 1} 段未改动正文</p>`).join('')
    const beforeHtml = `${unchanged}<p>原版第七段描写</p><p>结尾段</p>`
    const afterHtml = `${unchanged}<p>修订后的第七段描写</p><p>新增第八段补充</p><p>结尾段</p>`

    const segments = diffChapterBodies(beforeHtml, afterHtml)
    expect(segments.some(seg => seg.kind === 'collapsed' && seg.lines.length === 5)).toBe(true)
    expect(segments.find(seg => seg.kind === 'removed')?.lines).toEqual(['原版第七段描写'])
    expect(segments.find(seg => seg.kind === 'added')?.lines).toEqual(['修订后的第七段描写', '新增第八段补充'])
  })
})
