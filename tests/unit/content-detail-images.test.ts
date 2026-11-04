/**
 * 详情页判断「正文里是否已经有这张封面」：老站正文常把题图再嵌一遍，有了就不在标题下再放一次。
 * 只比路径，不比站点、查询串和 CDN 的处理后缀。
 */
import { htmlContainsImage } from '../../app/features/content/presentation/content-detail-presentation'

const cover = 'https://cdn.eqmemory.cn/uploads/2023/10/20231024105624538-afd7a8.jpg@1256w_942h_web-article-pic.webp'

describe('htmlContainsImage', () => {
  it('finds the cover embedded in the text, whatever host, query or CDN suffix it carries', () => {
    expect(htmlContainsImage(cover, '<p><img class="aligncenter" src="//cdn.eqmemory.cn/uploads/2023/10/20231024105624538-afd7a8.jpg?x=1"></p>')).toBe(true)
    expect(htmlContainsImage('/uploads/%E5%B0%81%E9%9D%A2.png', `<img alt='' src='https://cdn.example/uploads/封面.png'>`)).toBe(true)
  })

  it('looks through every part of the page that has text', () => {
    expect(htmlContainsImage(cover, '', null, undefined, `<p>正文</p><img src="${cover}">`)).toBe(true)
  })

  it('does not mistake another image, a link to the cover or a missing cover for it', () => {
    expect(htmlContainsImage(cover, '<img src="https://cdn.eqmemory.cn/uploads/2023/10/other.jpg">')).toBe(false)
    expect(htmlContainsImage(cover, `<a href="${cover}">原图</a>`)).toBe(false)
    expect(htmlContainsImage('', '<img src="/">')).toBe(false)
    expect(htmlContainsImage('https://cdn.example/%E0%A4%A.png', '<img src="https://cdn.example/%E0%A4%A.png">')).toBe(false)
  })
})
