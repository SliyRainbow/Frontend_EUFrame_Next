/**
 * 「问问溯光」轻量站内问答与全品类作品检索模型。
 *
 * 结合经过核实的站点向导规则与全站统一搜索契约（`VIDEO | MUSIC | LITERATURE | GALLERY | GAME`），
 * 不依赖外部第三方大模型，确保响应即时、隐私安全且不编造虚假馆藏。
 */
import type { ContentSummary } from '../../content/model/summary'

export type MascotSearchChannel = 'ALL' | 'VIDEO' | 'MUSIC' | 'LITERATURE' | 'GALLERY' | 'GAME'

export type MascotSearchItemSummary = Pick<ContentSummary, 'id' | 'type' | 'title'>

export interface MascotSearchPageResult {
  content: readonly MascotSearchItemSummary[]
  totalElements: number
}

export type MascotArchiveSearchPort = (input: {
  keyword: string
  type: MascotSearchChannel
  page: number
  size: number
  signal?: AbortSignal
}) => Promise<MascotSearchPageResult>

export interface MascotRouteLink {
  label: string
  to: string
}

export interface MascotResourceCard {
  id: string
  title: string
  typeLabel: string
  to: string
}

export interface MascotAssistantReply {
  text: string
  links: MascotRouteLink[]
  resources: MascotResourceCard[]
  gesture: 'nod' | 'greet' | 'shake'
}

export interface MascotBrandContext {
  mascotName?: string
  siteName?: string
  contactEmail?: string
  locale?: string
}

interface NormalizedMascotBrandContext {
  mascotName: string
  siteName: string
  contactEmail: string
  isEnglish: boolean
}

interface KnowledgeRule {
  id: string
  match: (query: string, brand: NormalizedMascotBrandContext) => boolean
  reply: (brand: NormalizedMascotBrandContext) => Omit<MascotAssistantReply, 'resources'>
}

const TYPE_ROUTE_PREFIX: Record<string, { path: string; labelZh: string; labelEn: string }> = {
  VIDEO: { path: '/video', labelZh: '视频', labelEn: 'Video' },
  MUSIC: { path: '/music', labelZh: '音乐', labelEn: 'Music' },
  LITERATURE: { path: '/literature', labelZh: '文学', labelEn: 'Literature' },
  GALLERY: { path: '/gallery', labelZh: '图库', labelEn: 'Gallery' },
  GAME: { path: '/games', labelZh: '游戏', labelEn: 'Games' }
}

function isEnglishLocale(locale?: string): boolean {
  return Boolean(locale && locale.toLowerCase().startsWith('en'))
}

function normalizeBrandContext(brand?: MascotBrandContext, locale?: string): NormalizedMascotBrandContext {
  const isEnglish = isEnglishLocale(locale ?? brand?.locale)
  return {
    mascotName: brand?.mascotName?.trim() || (isEnglish ? 'SuGuang' : '溯光'),
    siteName: brand?.siteName?.trim() || '',
    contactEmail: brand?.contactEmail?.trim() || '',
    isEnglish
  }
}

const KNOWLEDGE_RULES: KnowledgeRule[] = [
  {
    id: 'mascot.about',
    match: (q, brand) => {
      if (/^(?:你好|您好|嗨|哈喽|hello|hi|hey|在吗|你是谁|你叫什么|介绍一下自己|who are you|what is your name|introduce yourself)/i.test(q)) return true
      const escaped = brand.mascotName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      return new RegExp(`(?:${escaped}|溯光|suguang|馆长|沙漏).{0,8}(?:是谁|是什么|含义|作用|设定)`, 'i').test(q)
        || new RegExp(`(?:who|what|about).{0,12}(?:${escaped}|suguang|guide|hourglass)`, 'i').test(q)
    },
    reply: (brand) => {
      if (brand.isEnglish) {
        const hostLabel = brand.siteName && brand.siteName !== 'EUFrame' ? ` on ${brand.siteName}` : ''
        return {
          text: `I am ${brand.mascotName}, your archive guide${hostLabel}. Type keywords to search works, or ask me how to submit, browse the market, or join the community.`,
          links: [{ label: 'Explore home', to: '/' }],
          gesture: 'greet'
        }
      }
      const hostLabel = brand.siteName && brand.siteName !== 'EUFrame' ? `「${brand.siteName}」的` : '站内'
      return {
        text: `我是${brand.mascotName}，${hostLabel}馆藏向导。你可以直接输入关键词让我帮你查找作品，也可以问我投稿、商城和社区怎么走。`,
        links: [{ label: '探索首页', to: '/' }],
        gesture: 'greet'
      }
    }
  },
  {
    id: 'contribution',
    match: q => /投稿|上传|发布(?:作品|资源|文章)|创作中心|how to (?:submit|upload|post)|submit|submission|upload|publish|creator(?: center| workspace)?/i.test(q),
    reply: (brand) => brand.isEnglish
      ? {
          text: 'Click "Submit" in the top-right bar to open the Creator Workspace. It supports video, music, gallery, literature, and game submissions. You will be prompted to sign in first if needed.',
          links: [{ label: 'Go to Creator Workspace', to: '/creator' }],
          gesture: 'nod'
        }
      : {
          text: '点击顶栏右上角的「投稿」即可进入创作中心，支持视频、音乐、图集、文学与游戏投稿。未登录时会先引导登录。',
          links: [{ label: '前往创作中心', to: '/creator' }],
          gesture: 'nod'
        }
  },
  {
    id: 'market',
    match: q => /商城|周边|买东西|市集|订单|售后|购物车|market|merch|shop|store|order|after[- ]?sales?|cart|buy/i.test(q),
    reply: (brand) => brand.isEnglish
      ? {
          text: `Browse merch and goods in the Merch Market; check your orders and after-sales status in your Account Center${brand.contactEmail ? `, or contact ${brand.contactEmail} if you need help` : ''}.`,
          links: [
            { label: 'Open Merch Market', to: '/market' },
            { label: 'Account Center', to: '/account' }
          ],
          gesture: 'nod'
        }
      : {
          text: `文创周边与商品可以在「周边商城」浏览选购；已购订单与售后进度可在个人账号中心查看${brand.contactEmail ? `，遇到疑问也可联系 ${brand.contactEmail}` : ''}。`,
          links: [
            { label: '前往周边商城', to: '/market' },
            { label: '账号中心', to: '/account' }
          ],
          gesture: 'nod'
        }
  },
  {
    id: 'feedback',
    match: q => /反馈|bug|报错|漏洞|建议|提需求|论坛|社区|发帖|feedback|error|issue|suggest(?:ion)?|feature request|forum|community|board/i.test(q),
    reply: (brand) => brand.isEnglish
      ? {
          text: `To report a page issue, suggest a feature, or chat with fellow fans, post in the matching Community board${brand.contactEmail ? `; for private account matters, email ${brand.contactEmail}` : ''}.`,
          links: [
            { label: 'Go to Community', to: '/community' },
            { label: 'Browse all boards', to: '/community/boards' }
          ],
          gesture: 'nod'
        }
      : {
          text: `发现页面异常、希望提出功能建议，或想和同好交流，都可以前往「社区讨论」对应版块发帖${brand.contactEmail ? `；涉及账号隐私的问题可发邮件至 ${brand.contactEmail}` : ''}。`,
          links: [
            { label: '前往社区讨论', to: '/community' },
            { label: '查看全部版块', to: '/community/boards' }
          ],
          gesture: 'nod'
        }
  },
  {
    id: 'account',
    match: q => /登录|登陆|注册|忘记密码|重置密码|找回密码|改昵称|改头像|个人资料|私信|消息|sign in|log ?in|sign up|register|forgot password|reset password|nickname|avatar|profile|private message|direct message|messages|inbox/i.test(q),
    reply: (brand) => brand.isEnglish
      ? {
          text: 'Sign in, registration, and password recovery are handled on the auth page. After signing in, update your avatar and profile in Account Settings, or check messages and notifications from the top bar.',
          links: [
            { label: 'Profile Settings', to: '/account/profile' },
            { label: 'Messages', to: '/messages' }
          ],
          gesture: 'nod'
        }
      : {
          text: '登录、注册与密码找回均在认证页完成；登录后可在个人中心修改头像昵称，或通过顶栏通知入口查看私信与互动提醒。',
          links: [
            { label: '个人资料设置', to: '/account/profile' },
            { label: '消息中心', to: '/messages' }
          ],
          gesture: 'nod'
        }
  },
  {
    id: 'docs',
    match: q => /帮助|手册|使用说明|用户文档|协议|隐私政策|怎么下载|获取资源|help|manual|guide|docs|documentation|terms|privacy|how to download|download/i.test(q),
    reply: (brand) => brand.isEnglish
      ? {
          text: 'The download button appears in the left action bar on a work detail page when the creator enables downloads. For guides, terms of service, and privacy policy, check the documentation.',
          links: [{ label: 'Read Documentation', to: '/docs' }],
          gesture: 'nod'
        }
      : {
          text: '作品下载按钮位于详情页左侧操作栏（作者开放下载时显示）；平台使用说明、用户协议与隐私政策可查阅站内用户文档。',
          links: [{ label: '阅读用户文档', to: '/docs' }],
          gesture: 'nod'
        }
  }
]

const SEARCH_NOISE_PREFIX = /^(?:(?:帮我|请帮我|我想|我要|能不能|可以)?\s*(?:找一下|找一找|搜一下|搜索|查找|找|推荐一下|推荐几个|推荐一份|推荐|想看|想听|想玩)\s*(?:关于|有关)?\s*|(?:please\s+)?(?:help me\s+)?(?:find|search(?:\s+for)?|look\s+for|recommend(?:\s+some)?)\s+)/i
const SEARCH_NOISE_SUFFIX = /\s*(?:(?:的)?\s*(?:视频|动画|音乐|歌曲|歌|图集|图库|插画|图片|文学|小说|文章|游戏|同人作品|作品|资源)|(?:videos?|music|songs?|gallery|illustrations?|artworks?|literature|novels?|stories|games?|works?))\s*[?？。！!]*$/i

export function extractSearchIntent(rawInput: string): { keyword: string; searchType: MascotSearchChannel } {
  const normalized = rawInput.normalize('NFKC').trim().slice(0, 120)
  let searchType: MascotSearchChannel = 'ALL'
  if (/音乐|歌曲|首歌|曲子|曲目|听歌|lrc|ost|单曲|专辑|\b(?:music|songs?|tracks?|albums?)\b/i.test(normalized)) searchType = 'MUSIC'
  else if (/视频|动画|pmv|番剧|\b(?:videos?|animations?)\b/i.test(normalized)) searchType = 'VIDEO'
  else if (/图集|图库|插画|画集|美图|\b(?:gallery|illustrations?|artworks?)\b/i.test(normalized)) searchType = 'GALLERY'
  else if (/小说|文学|故事|阅读|同人文|\b(?:literature|novels?|stories|fanfic)\b/i.test(normalized)) searchType = 'LITERATURE'
  else if (/游戏|galgame|试玩|安装包|\b(?:games?|demos?)\b/i.test(normalized)) searchType = 'GAME'

  const bookTitleMatch = normalized.match(/《([^》]{1,60})》/)
  if (bookTitleMatch?.[1]?.trim()) {
    return { keyword: bookTitleMatch[1].trim(), searchType }
  }

  let cleaned = normalized.replace(SEARCH_NOISE_PREFIX, '')
  const withoutSuffix = cleaned.replace(SEARCH_NOISE_SUFFIX, '').trim()
  if (withoutSuffix.length >= 1) cleaned = withoutSuffix
  cleaned = cleaned.replace(/^[：:，,\s]+|[?？。！!\s]+$/g, '').trim()

  return { keyword: cleaned || normalized, searchType }
}

function mapSummaryToMascotCard(item: MascotSearchItemSummary, isEnglish: boolean): MascotResourceCard | null {
  const mapping = TYPE_ROUTE_PREFIX[item.type]
  if (!mapping || !item.id || !item.title) return null
  return {
    id: item.id,
    title: item.title,
    typeLabel: isEnglish ? mapping.labelEn : mapping.labelZh,
    to: `${mapping.path}/${item.id}`
  }
}

export function matchMascotKnowledge(
  rawInput: string,
  brandContext?: MascotBrandContext,
  locale?: string
): MascotAssistantReply | null {
  const trimmed = rawInput.normalize('NFKC').trim()
  if (!trimmed) return null
  // 明确包含书名号或「找/搜 + 具体词」时优先走馆藏检索
  if (/《[^》]+》/.test(trimmed)) return null
  if (/^(?:找|搜|搜索|查找)\s*\S+/.test(trimmed) && !/怎么|如何|在哪|入口/.test(trimmed)) return null
  if (/^(?:find|search(?:\s+for)?|look\s+for)\s+\S+/i.test(trimmed) && !/\b(?:how|where)\b/i.test(trimmed)) return null

  const normalizedBrand = normalizeBrandContext(brandContext, locale)
  const matched = KNOWLEDGE_RULES.find(rule => rule.match(trimmed, normalizedBrand))
  if (!matched) return null
  return { ...matched.reply(normalizedBrand), resources: [] }
}

export async function queryMascotAssistant(
  rawInput: string,
  options: {
    signal?: AbortSignal
    searchArchive: MascotArchiveSearchPort
    brand?: MascotBrandContext
    locale?: string
  }
): Promise<MascotAssistantReply> {
  const effectiveLocale = options.locale ?? options.brand?.locale
  const isEnglish = isEnglishLocale(effectiveLocale)
  const knowledgeHit = matchMascotKnowledge(rawInput, options.brand, effectiveLocale)
  if (knowledgeHit) return knowledgeHit

  const { keyword, searchType } = extractSearchIntent(rawInput)

  // 若用户仅输入泛化类别词（如「推荐音乐」）导致提取词过泛，先按对应分类或回退引导进入分区
  const genericOnly = /^(?:(?:推荐|随便|来点|有什么)?(?:视频|音乐|歌曲|图集|图库|文学|小说|游戏|作品|资源)?|(?:recommend\s+)?(?:videos?|music|songs?|gallery|literature|novels?|games?|works?))$/i.test(rawInput.trim())
  if (genericOnly && searchType !== 'ALL') {
    const target = TYPE_ROUTE_PREFIX[searchType]!
    const label = isEnglish ? target.labelEn : target.labelZh
    return isEnglish
      ? {
          text: `To browse ${label.toLowerCase()} works, head straight to the ${label} section, or tell me a specific character, creator, or title.`,
          links: [{ label: `Browse ${label}`, to: target.path }],
          resources: [],
          gesture: 'nod'
        }
      : {
          text: `想逛逛${label}作品的话，可以直接前往${label}分区，或者告诉我更具体的角色、作者或标题关键词。`,
          links: [{ label: `前往${label}分区`, to: target.path }],
          resources: [],
          gesture: 'nod'
        }
  }

  try {
    const page = await options.searchArchive({
      keyword,
      type: searchType,
      page: 1,
      size: 4,
      signal: options.signal
    })
    const cards = page.content
      .map(item => mapSummaryToMascotCard(item, isEnglish))
      .filter((item): item is MascotResourceCard => item !== null)
      .slice(0, 3)

    const searchLink = `/search?q=${encodeURIComponent(keyword)}`
    if (cards.length > 0) {
      return isEnglish
        ? {
            text: `Found works matching "${keyword}" in the archive:`,
            links: page.totalElements > cards.length
              ? [{ label: `View all ${page.totalElements} results`, to: searchLink }]
              : [{ label: 'Refine on Search page', to: searchLink }],
            resources: cards,
            gesture: 'nod'
          }
        : {
            text: `在馆藏里为你找到了与「${keyword}」相关的作品：`,
            links: page.totalElements > cards.length ? [{ label: `查看全部 ${page.totalElements} 条结果`, to: searchLink }] : [{ label: '前往搜索页细筛', to: searchLink }],
            resources: cards,
            gesture: 'nod'
          }
    }

    return isEnglish
      ? {
          text: `No works matching "${keyword}" were found right now. Try another character, title, or creator keyword.`,
          links: [{ label: 'Open site search', to: searchLink }],
          resources: [],
          gesture: 'shake'
        }
      : {
          text: `暂时没有检索到包含「${keyword}」的作品，可以换个角色名、曲名或作者关键词再试一次。`,
          links: [{ label: '打开全站搜索', to: searchLink }],
          resources: [],
          gesture: 'shake'
        }
  } catch (error) {
    if (options.signal?.aborted || (error instanceof DOMException && error.name === 'AbortError')) {
      throw error
    }
    return isEnglish
      ? {
          text: 'Archive search took a quick nap. You can also use the top search bar to find works directly.',
          links: [{ label: 'Open Search page', to: `/search?q=${encodeURIComponent(keyword)}` }],
          resources: [],
          gesture: 'shake'
        }
      : {
          text: '馆藏检索刚刚打了个盹，你可以直接打开顶部搜索框查找作品。',
          links: [{ label: '打开搜索页', to: `/search?q=${encodeURIComponent(keyword)}` }],
          resources: [],
          gesture: 'shake'
        }
  }
}
