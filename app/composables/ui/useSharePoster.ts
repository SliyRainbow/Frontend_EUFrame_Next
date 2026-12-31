import { useState } from '#imports'

export type SharePosterKind
  = | 'VIDEO'
    | 'MUSIC'
    | 'GALLERY'
    | 'LITERATURE'
    | 'GAME'
    | 'FORUM'
    | 'PRODUCT'

export type SharePosterTheme = 'light' | 'dark'

export interface SharePosterPayload {
  kind: SharePosterKind
  title: string
  /** 分享目标链接；省略时默认取当前浏览器地址 */
  url?: string
  /** 作品封面 / 专辑封面 / 商品主图（可选；无图小说与帖子自动采用书摘排版） */
  coverUrl?: string | null
  /** 创作者 / 歌手 / 楼主 / 店铺名称 */
  authorName?: string | null
  /** 创作者或店铺头像 */
  authorAvatarUrl?: string | null
  /** 辅助角标（如时长、张数、字数、版块名、规格数等） */
  metaBadge?: string | null
  /** 已净化的纯文本简介或正文摘录 */
  summary?: string | null
  /** 商品价格展示文案（仅 PRODUCT 使用） */
  priceLabel?: string | null
  /** 最多展示前 3 个标签胶囊 */
  tags?: readonly string[]
  /** 发布或上架日期文案 */
  publishedAt?: string | null
}

export interface SharePosterState {
  open: boolean
  payload: SharePosterPayload | null
}

function initialState(): SharePosterState {
  return {
    open: false,
    payload: null
  }
}

/**
 * 全站共用的分享与高清海报生成弹窗状态（按 Nuxt 请求实例隔离）。
 *
 * 供五类作品详情页、社区帖子详情页与周边商城商品详情页统一唤起。
 */
export function useSharePoster() {
  const posterState = useState<SharePosterState>('share-poster', initialState)

  function openSharePoster(payload: SharePosterPayload) {
    const resolvedUrl = payload.url?.trim()
      || (typeof window !== 'undefined' ? window.location.href : '')
    posterState.value = {
      open: true,
      payload: {
        ...payload,
        url: resolvedUrl
      }
    }
  }

  function closeSharePoster() {
    if (!posterState.value.open) return
    posterState.value = initialState()
  }

  return {
    posterState,
    openSharePoster,
    closeSharePoster
  }
}
