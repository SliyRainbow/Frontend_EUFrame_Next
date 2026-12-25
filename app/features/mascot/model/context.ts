/**
 * 看板娘页面上下文与手持木牌文案推导模型。
 */
import type { MascotSignValue } from '../engine/types'

export type MascotChannelKind = 'video' | 'music' | 'literature' | 'gallery' | 'games'

export interface MascotRouteContext {
  path: string
  pageType: 'home' | 'detail' | 'archive' | 'search' | 'community' | 'market' | 'creator' | 'merchant' | 'other'
  channel: MascotChannelKind | null
  scrollProgress: number
  hasVisibleResources: boolean
}

const CHANNEL_LABELS: Record<MascotChannelKind, string> = {
  video: '视频馆藏',
  music: '音乐馆藏',
  literature: '文学馆藏',
  gallery: '图库馆藏',
  games: '游戏馆藏'
}

/** 在创作编辑台、私信会话、安全设置等沉浸工作区自动避让隐藏，避免干扰表单与私密输入。 */
export function isMascotWorkspaceExcluded(pathname: string): boolean {
  return (
    /^\/(admin|auth|messages)(\/|$)/.test(pathname)
    || /^\/creator\/(?:new|[1-9]\d*)(\/|$)/.test(pathname)
    || /^\/merchant\/(?:products|orders|after-sales|promotions|settings|finance)(\/|$)/.test(pathname)
    || /^\/account\/(?:security|orders|after-sales|addresses|wallet|merchant|content-access)(\/|$)/.test(pathname)
    || /^\/market\/(?:cart|pay)(\/|$)/.test(pathname)
  )
}

export function resolveMascotRouteContext(
  pathname: string,
  scrollProgress = 0,
  hasVisibleResources = false
): MascotRouteContext {
  const detailMatch = pathname.match(/^\/(video|music|literature|gallery|games)\/[1-9]\d*\/?$/)
  if (detailMatch) {
    return {
      path: pathname,
      pageType: 'detail',
      channel: detailMatch[1] as MascotChannelKind,
      scrollProgress,
      hasVisibleResources
    }
  }
  if (pathname === '/') {
    return { path: pathname, pageType: 'home', channel: null, scrollProgress, hasVisibleResources }
  }
  if (pathname === '/search') {
    return { path: pathname, pageType: 'search', channel: null, scrollProgress, hasVisibleResources }
  }
  const archiveMatch = pathname.match(/^\/(video|music|literature|gallery|games)(\/|$)/)
  if (archiveMatch) {
    return {
      path: pathname,
      pageType: 'archive',
      channel: archiveMatch[1] as MascotChannelKind,
      scrollProgress,
      hasVisibleResources
    }
  }
  if (pathname.startsWith('/community')) {
    return { path: pathname, pageType: 'community', channel: null, scrollProgress, hasVisibleResources }
  }
  if (pathname.startsWith('/market')) {
    return { path: pathname, pageType: 'market', channel: null, scrollProgress, hasVisibleResources }
  }
  if (pathname === '/creator' || pathname.startsWith('/creator/')) {
    return { path: pathname, pageType: 'creator', channel: null, scrollProgress, hasVisibleResources }
  }
  if (pathname === '/merchant' || pathname.startsWith('/merchant/')) {
    return { path: pathname, pageType: 'merchant', channel: null, scrollProgress, hasVisibleResources }
  }
  return { path: pathname, pageType: 'other', channel: null, scrollProgress, hasVisibleResources }
}

/**
 * 根据当前路由与滚动进度生成溯光手中木牌的标题、副标题、可选进度条与点击动作。
 */
export function resolveMascotSign(ctx: MascotRouteContext, mascotName?: string): MascotSignValue {
  const name = mascotName?.trim() || '溯光'
  if (ctx.scrollProgress >= 0.45) {
    const pct = Math.min(100, Math.round(ctx.scrollProgress * 100))
    return {
      title: pct >= 96 ? '读完啦' : `已览 ${pct}%`,
      subtitle: '点此回到顶部 ↑',
      action: 'top',
      progress: ctx.scrollProgress
    }
  }

  if (ctx.pageType === 'detail') {
    if (ctx.channel === 'music') {
      return { title: '开始聆听', subtitle: '定位到播放器', action: 'media', progress: null }
    }
    if (ctx.channel === 'video') {
      return { title: '开始观看', subtitle: '定位到播放器', action: 'media', progress: null }
    }
    return {
      title: '作品导览',
      subtitle: '定位正文与资源',
      action: 'content',
      progress: ctx.scrollProgress > 0.05 ? ctx.scrollProgress : null
    }
  }

  if (ctx.pageType === 'home') {
    return {
      title: '抽取记忆',
      subtitle: ctx.hasVisibleResources ? '随机挑一份作品' : `问问向导${name}`,
      action: ctx.hasVisibleResources ? 'random' : 'ask',
      progress: null
    }
  }

  if (ctx.pageType === 'archive' || ctx.pageType === 'search') {
    return {
      title: ctx.pageType === 'search' ? '结果拾忆' : '本类拾忆',
      subtitle: ctx.hasVisibleResources ? '从当前列表挑选' : '搜搜其他馆藏',
      action: ctx.hasVisibleResources ? 'random' : 'ask',
      progress: null
    }
  }

  if (ctx.pageType === 'community') {
    return { title: '社区交流', subtitle: '问问版块与反馈', action: 'ask', progress: null }
  }

  if (ctx.pageType === 'market') {
    return { title: '周边市集', subtitle: '了解市集与协助', action: 'ask', progress: null }
  }

  if (ctx.pageType === 'creator') {
    return { title: '创作助手', subtitle: '投稿规范与指引', action: 'ask', progress: null }
  }

  if (ctx.pageType === 'merchant') {
    return { title: '掌柜助手', subtitle: '履约与经营指引', action: 'ask', progress: null }
  }

  return { title: '站点向导', subtitle: `点牌子问问${name}`, action: 'ask', progress: null }
}

export function resolveMascotTapDialogue(ctx: MascotRouteContext, count = 0, mascotName?: string): string {
  const name = mascotName?.trim() || '溯光'
  if (ctx.pageType === 'detail' && ctx.channel) {
    return `正在阅览${CHANNEL_LABELS[ctx.channel]}作品，点我手里的木牌就能快速定位内容。`
  }
  if (ctx.pageType === 'archive' && ctx.channel) {
    return `这里是${CHANNEL_LABELS[ctx.channel]}，点手里的木牌可以帮你随机拾取一份作品。`
  }
  if (ctx.pageType === 'community') {
    return '来到社区讨论区啦，遇到问题或有新点子欢迎在对应版块交流。'
  }
  if (ctx.pageType === 'market') {
    return '这里是周边市集，浏览心仪好物时有任何疑问都可以问我。'
  }
  if (ctx.pageType === 'creator') {
    return '欢迎回到创作中心！需要了解投稿规范或查看我的作品，随时点下方星标问我。'
  }
  if (ctx.pageType === 'merchant') {
    return '辛苦打理小铺啦！订单发货、售后时效或结算规则有疑问都可以问我。'
  }
  const homeLines = [
    '在呢。点我手里的木牌，试试今天会遇见哪份作品？',
    '每份作品都像沙漏里的一粒微光，想找什么尽管告诉我。',
    `我是站点向导${name}，需要找作品或指路都可以点下方星标问我。`
  ]
  return homeLines[count % homeLines.length]!
}
