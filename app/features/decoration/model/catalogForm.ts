/**
 * 后台装扮表单：上架表单的共用部分（名称、标价、时长……，见 wallet-pay/model/listingForm）
 * 加上各种装扮自己的外观字段。
 *
 * <p>外观规则与后端领域校验同口径（头衔 12 字、颜色 #rrggbb、头像框要有图）。</p>
 */
import {
  emptyListingForm,
  listingDraftOf,
  listingFormOf,
  listingIdentityProblem,
  listingTermsProblem,
  type ListingDraft,
  type ListingForm,
  type ListingIdentityProblem,
  type ListingTermsProblem
} from '../../wallet-pay/model/listingForm'
import type { DecorationItem, DecorationKind } from './decoration'

export const TITLE_MAX_LENGTH = 12

/** 表单的值：数字都是输入框里的字符串，空串表示没填。 */
export interface CatalogForm extends ListingForm {
  imageUrl: string
  titleText: string
  color: string
}

/** 提交给后端的草稿。 */
export interface CatalogDraft extends ListingDraft {
  imageUrl: string | null
  titleText: string | null
  color: string | null
}

export type CatalogFormProblem = ListingIdentityProblem | 'image' | 'title' | 'color' | ListingTermsProblem

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/

export function emptyCatalogForm(): CatalogForm {
  return { ...emptyListingForm(), imageUrl: '', titleText: '', color: '#6750a4' }
}

export function catalogFormOf(item: DecorationItem & { listed: boolean, sortOrder: number }): CatalogForm {
  return {
    ...listingFormOf(item, { pointsOnly: true }),
    imageUrl: item.imageUrl ?? '',
    titleText: item.titleText ?? '',
    color: item.color ?? '#6750a4'
  }
}

/** 第一处不合规的地方；都合规为 null。外观只查这一种装扮用得到的字段。 */
export function catalogFormProblem(kind: DecorationKind, form: CatalogForm): CatalogFormProblem | null {
  const identity = listingIdentityProblem(form)
  if (identity) return identity
  if (kind === 'AVATAR_FRAME' && !form.imageUrl.trim()) return 'image'
  if (kind === 'USER_TITLE') {
    const title = form.titleText.trim()
    if (!title || title.length > TITLE_MAX_LENGTH) return 'title'
    if (!HEX_COLOR.test(form.color.trim())) return 'color'
  }
  return listingTermsProblem(form, { pointsOnly: true })
}

/** 合规的表单 → 草稿。与种类无关的外观字段留空：后端也会忽略，但不发更干净。 */
export function catalogDraftOf(kind: DecorationKind, form: CatalogForm): CatalogDraft {
  return {
    ...listingDraftOf(form, { pointsOnly: true }),
    imageUrl: kind === 'AVATAR_FRAME' ? form.imageUrl.trim() : null,
    titleText: kind === 'USER_TITLE' ? form.titleText.trim() : null,
    color: kind === 'USER_TITLE' ? form.color.trim().toLowerCase() : null
  }
}
