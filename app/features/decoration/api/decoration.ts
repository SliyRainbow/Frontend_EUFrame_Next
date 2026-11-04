import { ApiError, buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import { normalizeAmount, type ApiAmount } from '../../../utils/amount'
import { normalizeId, type ApiId } from '../../../utils/id'
import { safeImageUrl } from '../../../utils/safe-url'
import {
  NO_APPEARANCE,
  type Appearance,
  type DecorationItem,
  type DecorationKind,
  type PurchaseReceipt,
  type WardrobeItem
} from '../model/decoration'
import type { WalletPaymentMethod } from '../../system-shop/model/wallet-price'

/**
 * 系统商城的用户侧接口：逛货架、看别人穿着什么（对游客开放），以及我的衣柜、购买、穿戴（要登录）。
 *
 * <p>只认登录身份：衣柜、购买、穿戴的接口都不接受 userId。</p>
 */
export interface DecorationRequestOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

/** 与后端 `PageResult` 对齐；页码对外 1 起。 */
export interface DecorationShopPage {
  content: DecorationItem[]
  totalElements: number
  totalPages: number
  number: number
  size: number
}

export interface DecorationItemApiView {
  id: ApiId
  kind: DecorationKind
  name: string
  description: string | null
  imageUrl: string | null
  titleText: string | null
  color: string | null
  pricePoints: number | null
  priceAmount: ApiAmount
  durationDays: number | null
}

interface WardrobeItemApiView {
  item: DecorationItemApiView
  acquiredAt: string
  expiresAt: string | null
  active: boolean
  equipped: boolean
}

export interface AppearanceApiView {
  avatarFrame?: { itemId: ApiId; name: string; imageUrl: string } | null
  title?: { itemId: ApiId; name: string; text: string; color: string } | null
}

interface PurchaseReceiptApiView {
  purchaseNo: string
  itemId: ApiId
  paymentMethod: WalletPaymentMethod
  paidPoints: number | null
  paidAmount: ApiAmount
  expiresAt: string | null
}

export interface PurchaseInput {
  itemId: string
  paymentMethod: WalletPaymentMethod
  /** 买家看到的价钱：积分付是积分数，余额付是元 */
  confirmedPrice: string
  /** 同一次购买的重试必须带同一个键 */
  idempotencyKey: string
}

const SHOP_PATH = '/api/decorations'
const MINE_PATH = '/api/users/me/decorations'
const HEX_COLOR = /^#[0-9a-f]{6}$/

export function mapDecorationItem(view: DecorationItemApiView): DecorationItem {
  return {
    id: normalizeId(view.id, 'decoration id'),
    kind: view.kind,
    name: view.name,
    description: view.description ?? null,
    imageUrl: view.imageUrl ? safeImageUrl(view.imageUrl) || null : null,
    titleText: view.titleText ?? null,
    color: view.color && HEX_COLOR.test(view.color) ? view.color : null,
    pricePoints: view.pricePoints ?? null,
    priceAmount: normalizeAmount(view.priceAmount),
    durationDays: view.durationDays ?? null
  }
}

/**
 * 外观在边界上再过一道：头像框图过安全地址校验，颜色只认小写 #rrggbb（它会被拼进样式里）。
 * 不合格的那一项当作没穿，不让一条脏数据影响整页。
 */
export function mapAppearance(view: AppearanceApiView | null | undefined): Appearance {
  if (!view) return NO_APPEARANCE
  const frameUrl = view.avatarFrame ? safeImageUrl(view.avatarFrame.imageUrl) : ''
  return {
    avatarFrame: view.avatarFrame && frameUrl
      ? { itemId: normalizeId(view.avatarFrame.itemId, 'decoration id'), name: view.avatarFrame.name, imageUrl: frameUrl }
      : null,
    title: view.title && HEX_COLOR.test(view.title.color)
      ? { itemId: normalizeId(view.title.itemId, 'decoration id'), name: view.title.name, text: view.title.text, color: view.title.color }
      : null
  }
}

function mapWardrobeItem(view: WardrobeItemApiView): WardrobeItem {
  return {
    item: mapDecorationItem(view.item),
    acquiredAt: view.acquiredAt,
    expiresAt: view.expiresAt ?? null,
    active: view.active,
    equipped: view.equipped
  }
}

/** 在卖的装扮。kind 为 null 是全部种类。 */
export async function fetchShopItems(
  params: { kind: DecorationKind | null; page: number; size: number },
  options: DecorationRequestOptions = {}
): Promise<DecorationShopPage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const result = await unwrap(
    () => fetcher<Omit<DecorationShopPage, 'content'> & { content: DecorationItemApiView[] }>(`${SHOP_PATH}/shop`,
      buildOptions({
        apiBase: options.apiBase,
        signal: options.signal,
        query: { ...(params.kind ? { kind: params.kind } : {}), page: params.page, size: params.size }
      })),
    'api.decoration.fetchShopItems'
  )
  return { ...result, content: result.content.map(mapDecorationItem) }
}

/** 一批用户此刻穿着的头像框与头衔；什么都没穿的人不在结果里。 */
export async function fetchAppearances(
  userIds: readonly string[],
  options: DecorationRequestOptions = {}
): Promise<Record<string, Appearance>> {
  if (!userIds.length) return {}
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const result = await unwrap(
    () => fetcher<Record<string, AppearanceApiView>>(`${SHOP_PATH}/appearances`, buildOptions({
      apiBase: options.apiBase,
      signal: options.signal,
      query: { userIds: userIds.join(',') }
    })),
    'api.decoration.fetchAppearances'
  )
  return Object.fromEntries(Object.entries(result ?? {}).map(([userId, view]) => [userId, mapAppearance(view)]))
}

/** 我拥有的全部装扮，含已到期的。 */
export async function fetchWardrobe(options: DecorationRequestOptions = {}): Promise<WardrobeItem[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const items = await unwrap(
    () => fetcher<WardrobeItemApiView[]>(MINE_PATH, buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.decoration.fetchWardrobe'
  )
  return items.map(mapWardrobeItem)
}

/** 用钱包买下一件装扮（再买是续费）。扣多少由后端按标价决定。 */
export async function purchaseDecoration(
  input: PurchaseInput,
  options: DecorationRequestOptions = {}
): Promise<PurchaseReceipt> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const receipt = await unwrap(
    () => fetcher<PurchaseReceiptApiView>(`${MINE_PATH}/purchases`, buildOptions({
      apiBase: options.apiBase,
      method: 'POST',
      body: { itemId: input.itemId, paymentMethod: input.paymentMethod, confirmedPrice: input.confirmedPrice },
      headers: { 'Idempotency-Key': input.idempotencyKey },
      signal: options.signal
    })),
    'api.decoration.purchase'
  )
  return {
    purchaseNo: receipt.purchaseNo,
    itemId: normalizeId(receipt.itemId, 'decoration id'),
    paymentMethod: receipt.paymentMethod,
    paidPoints: receipt.paidPoints ?? null,
    paidAmount: normalizeAmount(receipt.paidAmount),
    expiresAt: receipt.expiresAt ?? null
  }
}

/** 穿上一件，替下同一种的那件。返回穿好之后自己的样子。 */
export async function equipDecoration(itemId: string, options: DecorationRequestOptions = {}): Promise<Appearance> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const appearance = await unwrap(
    () => fetcher<AppearanceApiView>(`${MINE_PATH}/equipped`, buildOptions({
      apiBase: options.apiBase, method: 'PUT', body: { itemId }, signal: options.signal
    })),
    'api.decoration.equip'
  )
  return mapAppearance(appearance)
}

/** 卸下这一种。本来就没穿也算成功。 */
export async function unequipDecoration(kind: DecorationKind, options: DecorationRequestOptions = {}): Promise<Appearance> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const appearance = await unwrap(
    () => fetcher<AppearanceApiView>(`${MINE_PATH}/equipped/${encodeURIComponent(kind)}`, buildOptions({
      apiBase: options.apiBase, method: 'DELETE', signal: options.signal
    })),
    'api.decoration.unequip'
  )
  return mapAppearance(appearance)
}

/**
 * 价格变了（409 decoration.price_changed）：买家打开购买框之后管理员改了价。后端一分没扣，
 * 调用方重新拿货架，请买家看过新价再买。
 */
export function isDecorationPriceChangedError(error: unknown): boolean {
  return error instanceof ApiError && error.code === 409 && error.messageKey === 'decoration.price_changed'
}
