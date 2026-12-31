/**
 * 各类作品详情共用的展示模型。
 *
 * 放在 model 层而不是 api 层：这些类型被 5 个详情模型、组件与 presentation 同时使用，
 * 让它们住在传输文件里会形成 model → api 的反向依赖（内层依赖外层）。
 * api 层按需再导出，既保持依赖方向正确，也不打断既有引用。
 */

export interface ArticleCommentView {
  id: string
  userId: string
  author: string
  avatarUrl: string
  /** 评论/回帖作者当前真实等级；老站游客无此字段 */
  authorLevel?: number | null
  content: string
  postedAt: string
  likes: number
  isLiked: boolean
  children?: ArticleCommentView[]
  replyToUser?: string
  replyToUserId?: string
  /** 论坛楼层号（文章评论不使用）；存在时在作者行渲染 "N 楼" 徽章 */
  floorNo?: number
  /** 论坛提问帖的已采纳标记（文章评论不使用） */
  accepted?: boolean
  /** 论坛版主标记的精彩回复（文章评论不使用） */
  highlighted?: boolean
  /** 论坛楼中楼总数（文章评论不使用）；大于 children.length 时渲染"展开全部"入口 */
  childCount?: number
  /** 服务端已加载的回复分页锚点；本地新增回复不推进它。 */
  childCursor?: string | null
  /**
   * 服务端净化后的富文本（论坛回复与文章评论共用）。
   * 存在时优先按富文本渲染，content 仍是纯文本兜底（纯文本老评论只有 content）。
   */
  contentHtml?: string
  /**
   * 被 @ 的用户（服务端权威名单）。文章评论是纯文本，正文里只有 "@昵称"，
   * 渲染时按这份名单把对应文本高亮成主页链接。
   */
  mentions?: Array<{ id: string, label: string }>
  /** 作者账号已被封禁 */
  authorBanned?: boolean
  /** 老站游客写的：author 是他当时填的昵称，他不是账号，没有头像、没有主页可去 */
  authorGuest?: boolean
  /** 回复的是老站游客：replyToUser 是那位游客的昵称，同样没有主页可去 */
  replyToGuest?: boolean
  /** 封禁作者的评论/楼层对当前读者屏蔽：楼层照留，正文换成屏蔽提示，不再提供点赞、回复等操作。
   * 论坛的版主与管理员照常看原文（只有 authorBanned）；作品评论没有这种特权视角，两者总是一起出现。
   */
  contentMasked?: boolean
  /** 发表后处于待人工审核状态（公开评论列表暂不展示） */
  pending?: boolean
  /** 作者置顶标记（仅作品根评论使用） */
  pinned?: boolean
  /** 最近一次编辑的 ISO 时间；存在时展示"已编辑"提示 */
  editedAt?: string | null
}

export interface ArticleAuthorView {
  id: string
  nickname: string
  level: number
  bio: string
  avatarUrl: string
  coverUrl: string
  followed: boolean
  stats: Array<{ key?: string, label: string, value: string }>
}

export interface ArticleActionView {
  key: string
  label: string
  icon: string
  count?: string
  countable?: boolean
  toggle?: boolean
  /**
   * 反向动作。给出后这一项渲染成「正向按钮 · 计数 · 反向按钮」的投票组
   * （论坛的帖子评分就是加分/扣分这一对），计数取本项的 count。
   */
  down?: { key: string, label: string, icon: string }
}

/**
 * 五类作品详情页共用的动作描述符（不含计数）。
 *
 * 这是动作集合的**唯一来源**：createEmpty*Detail 拿它做首屏占位，
 * buildContentActions 在它之上补计数与下载项。此前只有 video 的空详情预置了动作、
 * 其余四类是空数组，导致 ArticleActionRail 走进 `loading && !actions.length` 的
 * 骨架圆圈分支——同一个工具栏在视频页显示真实图标、在其它分区显示占位圆，视觉割裂。
 *
 * 预置图标而非圆圈是刻意的：图标是静态已知信息，只有计数需要等接口，
 * 让 ActionRail 用 showSkeletonCount 只骨架化数字，避免加载完成时的图标跳变。
 */
export const CONTENT_ACTION_DESCRIPTORS: readonly Readonly<ArticleActionView>[] = [
  { key: 'like', label: '点赞', icon: 'i-lucide-thumbs-up', countable: true, toggle: true },
  { key: 'favorite', label: '收藏', icon: 'i-lucide-star', countable: true, toggle: true },
  { key: 'comment', label: '评论', icon: 'i-lucide-message-square', countable: true },
  { key: 'share', label: '分享', icon: 'i-lucide-share-2' }
]

/** 首屏占位动作：有图标无计数，计数由 ActionRail 渲染成骨架条。 */
export function createPlaceholderContentActions(): ArticleActionView[] {
  return CONTENT_ACTION_DESCRIPTORS.map(action => ({ ...action }))
}
