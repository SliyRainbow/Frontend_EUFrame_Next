import { Node, mergeAttributes } from '@tiptap/core'
import { mediaAssetContentUrl } from '../../../utils/media-asset-url'

/**
 * 编辑器里的图片能力：
 * - upload：可以上传插图（作品正文）；
 * - preserve：原有图片照常保留，不提供插图入口（论坛、审核修订）；
 * - forbid：不允许新增图片，粘贴内容里的图片会被去掉，拖入/粘贴的图片文件交给外层处理（图集说明）。
 */
export type RichTextImageMode = 'upload' | 'preserve' | 'forbid'

/**
 * 正文图片节点：`<img src alt title width height>` 原样进出编辑器，属性集与后端 JsoupRichTextSanitizer 一致。
 *
 * 没有这个节点时，ProseMirror 解析老正文会把 `<img>` 整个丢掉、保存即写回——编辑一次就丢图。
 * 做成行内节点：老站正文常见 `<p>文字<img></p>`，行内才能原样保留。
 */
export const RichTextImage = Node.create({
  name: 'image',
  group: 'inline',
  inline: true,
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      src: { default: null },
      alt: { default: null },
      title: { default: null },
      width: { default: null },
      height: { default: null }
    }
  },

  parseHTML() {
    return [{ tag: 'img[src]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['img', mergeAttributes(HTMLAttributes, { loading: 'lazy', referrerpolicy: 'no-referrer' })]
  }
})

/** 本站插图的地址；后端按这个形态识别并登记插图，读者才能访问。 */
export function siteImageSrc(assetId: string): string {
  return mediaAssetContentUrl(assetId)
}

/** 一张本站插图的节点内容，上传完成与从资源库插入共用。 */
export function siteImageContent(assetId: string) {
  return { type: RichTextImage.name, attrs: { src: siteImageSrc(assetId), alt: '' } }
}

/** 粘贴的 HTML 去掉图片（forbid 模式），文字与格式保留。 */
export function stripImagesFromHtml(html: string): string {
  return html.replace(/<img\b[^>]*>/gi, '')
}

/** 剪贴板/拖放里的文件；只取图片由调用方决定。 */
export function transferFiles(transfer: DataTransfer | null | undefined): File[] {
  return transfer?.files ? Array.from(transfer.files) : []
}
