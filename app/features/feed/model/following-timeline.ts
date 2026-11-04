/**
 * 首页「关注」频道（动态流）的数据模型。
 *
 * 一条时间线里混着两种东西：关注的人发布的**作品**（视频/音乐/文学/图集/游戏）和**社区帖子**。
 * 作品沿用内容频道的卡片模型（[ContentFeedItem](../../content/model/content-feed.ts)），
 * 帖子沿用论坛的作者/标签模型——两边都不另造一套。
 */
import type { ContentFeedItem } from '../../content/model/content-feed'
import type { ForumAuthor, ForumLabel, ForumTopicType, ForumViewAccess } from '../../../services/forum/forum'

/** 条目来源，同时也是「作品 / 帖子」筛选的取值。 */
export type FollowingSource = 'CONTENT' | 'FORUM_TOPIC'
export type FollowingFilter = 'ALL' | FollowingSource

/**
 * 动态里的帖子。摘要与配图在后端就按阅读权限处理过：
 * 帖子或版块不是公开阅读的，两者都是空的，这里不必再判断一次。
 */
export interface FollowingTopicItem {
  id: string
  boardSlug: string
  boardName: string
  type: ForumTopicType
  solved: boolean
  title: string
  excerpt: string
  /** 正文里隐藏块之外的前几张图（最多 9 张），已过 safeImageUrl */
  images: string[]
  /** 摘要与配图因阅读权限没有下发（帖子或版块不公开）；为真时提示进帖子查看 */
  previewWithheld: boolean
  coverImage: string
  viewAccess: ForumViewAccess
  author: ForumAuthor
  labels: ForumLabel[]
  viewCount: number
  replyCount: number
  favoriteCount: number
  publishedAt: string
}

/**
 * kind 决定哪一个载荷有值：判别联合让模板里少一层可空判断。
 * 查看者状态随条目下发：作品能点赞，帖子能收藏——论坛没有点赞，这里也不造一个。
 */
export type FollowingEntry =
  | { kind: 'CONTENT'; publishedAt: string; content: ContentFeedItem; liked: boolean }
  | { kind: 'FORUM_TOPIC'; publishedAt: string; topic: FollowingTopicItem; favorited: boolean }

export interface FollowingTimelinePage {
  items: FollowingEntry[]
  nextCursor: string | null
  hasMore: boolean
  /**
   * 查看者是否关注了任何人。列表为空时据此区分两种空态：
   * 「还没关注谁」要给推荐关注，「关注的人最近没发东西」只需一句提示。
   */
  followingAnyone: boolean
}

/** 「只看 TA」时选中的那位关注的人；带着昵称和头像，面板才能说清楚正在看谁。 */
export interface FollowingAuthor {
  id: string
  name: string
  avatar: string | null
}

export interface SuggestedCreator {
  id: string
  displayName: string
  avatarUrl: string
  bio: string
  level: number
  works: number
  likes: number
}

/** 一条动态的稳定 key：两个来源的 id 各自独立，拼上来源才不会撞。 */
export function followingEntryKey(entry: FollowingEntry): string {
  return entry.kind === 'CONTENT' ? `content:${entry.content.id}` : `topic:${entry.topic.id}`
}

/** 动态的作者 id：取消关注后据此把这个人的条目从当前列表里拿掉。 */
export function followingEntryAuthorId(entry: FollowingEntry): string {
  return entry.kind === 'CONTENT' ? String(entry.content.authorId) : entry.topic.author.id
}

/** 动态的站内详情地址；作品类型未知时返回 null（不渲染死链）。 */
export function followingEntryHref(entry: FollowingEntry, resolveWork: (type: string, id: string) => string | null): string | null {
  return entry.kind === 'CONTENT'
    ? resolveWork(entry.content.type, String(entry.content.id))
    : `/community/topic/${encodeURIComponent(entry.topic.id)}`
}
