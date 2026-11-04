/**
 * 系统商城的装扮：头像框、头衔，都是别人看得见的外观。只给自己看的整站外观是自己做的主题（features/theme），不在商城里卖。
 *
 * <p>平台运营的虚拟物品，用站内钱包（积分或余额）购买，与商户商城分开。余额不够先去钱包充值——
 * 充值走的是商城那条在线支付，所以两边是同一个钱包、同一条收款通道。</p>
 *
 * <p>标价、付款方式与钱够不够的判断与内容通行证共用，见 features/system-shop。</p>
 */
import type { WalletPaymentMethod, WalletPriced } from '../../system-shop/model/wallet-price'

/** 装扮种类：每种各占一个穿戴槽位，每人每种至多穿一件。 */
export type DecorationKind = 'AVATAR_FRAME' | 'USER_TITLE'

/** 商城与衣柜里的种类顺序。 */
export const DECORATION_KINDS: readonly DecorationKind[] = ['AVATAR_FRAME', 'USER_TITLE']

/**
 * 一件装扮。外观按种类取用：头像框看 imageUrl，头衔看 titleText + color。
 */
export interface DecorationItem extends WalletPriced {
  id: string
  kind: DecorationKind
  name: string
  description: string | null
  imageUrl: string | null
  titleText: string | null
  /** 小写 #rrggbb */
  color: string | null
  /** 一次购买得到的天数，null 为永久 */
  durationDays: number | null
}

/** 衣柜里的一件。 */
export interface WardrobeItem {
  item: DecorationItem
  acquiredAt: string
  /** null 为永久 */
  expiresAt: string | null
  /** 此刻还能不能穿 */
  active: boolean
  /** 是否占着槽位；过期的也可能是 true，续费后自动恢复显示 */
  equipped: boolean
}

export interface AvatarFrameLook {
  itemId: string
  name: string
  imageUrl: string
}

export interface TitleLook {
  itemId: string
  name: string
  text: string
  color: string
}

/** 一个人此刻穿着的装扮，没穿的为 null。谁看都一样。 */
export interface Appearance {
  avatarFrame: AvatarFrameLook | null
  title: TitleLook | null
}

export const NO_APPEARANCE: Appearance = Object.freeze({ avatarFrame: null, title: null })

/** 一次购买的结果。 */
export interface PurchaseReceipt {
  purchaseNo: string
  itemId: string
  paymentMethod: WalletPaymentMethod
  paidPoints: number | null
  paidAmount: string | null
  /** 买完之后的到期时刻，null 为永久 */
  expiresAt: string | null
}

/**
 * 买家与这件装扮的关系，决定商城里的按钮：
 * 没有 → 购买；限时的（含已过期）→ 续费；永久拥有 → 不能再买。
 */
export type Ownership = 'none' | 'timed' | 'permanent'

export function ownershipOf(itemId: string, wardrobe: readonly WardrobeItem[]): Ownership {
  const owned = wardrobe.find(entry => entry.item.id === itemId)
  if (!owned) return 'none'
  return owned.expiresAt === null ? 'permanent' : 'timed'
}

/** 衣柜按种类分组，组内保持后端给的顺序（新得到的在前）。 */
export function wardrobeByKind(wardrobe: readonly WardrobeItem[]): Record<DecorationKind, WardrobeItem[]> {
  const groups: Record<DecorationKind, WardrobeItem[]> = { AVATAR_FRAME: [], USER_TITLE: [] }
  for (const entry of wardrobe) groups[entry.item.kind].push(entry)
  return groups
}
