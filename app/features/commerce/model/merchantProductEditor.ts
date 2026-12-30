/**
 * 商户商品一体化发布与编辑工作台的领域状态及转换函数。
 *
 * 封装「单规格 / 多规格」模式切换、封面与商品主图首图合一、规格批量填充及提交载荷构建，
 * 保持页面与表单组件的纯视图职责并便于独立单元测试。
 */
import { compareAmounts } from '../../../utils/amount'
import { createUuid } from '../../../utils/uuid'
import type { ProductWorkspaceInput, WorkspaceSkuInput } from '../api/merchantProduct'
import {
  PRODUCT_DESCRIPTION_MAX_LENGTH,
  type Product,
  type ProductAttribute,
  type ProductSku
} from './product'

export type ProductVariantMode = 'SINGLE' | 'MULTIPLE'

export interface SkuDraftRow {
  /** 前端行渲染稳定键（不影响后端持久化）。 */
  localKey: string
  /** 已落库规格标识；新建规格为 null。 */
  skuId: string | null
  skuCode: string
  displayName: string
  imageUrl: string
  priceAmount: string
  pricePoints: string
  originalAmount: string
  stockQuantity: string
  active: boolean
}

export interface ProductWorkspaceDraft {
  title: string
  subtitle: string
  categoryId: string | null
  /** 商品主图介绍视频地址；空串表示未设置。 */
  videoUrl: string
  /** 商品主图列表；第 1 张固定作为封面主图（coverUrl）。 */
  imageUrls: string[]
  variantMode: ProductVariantMode
  singleSku: SkuDraftRow
  multiSkus: SkuDraftRow[]
  attributes: ProductAttribute[]
  description: string
}

export function nextSkuLocalKey(): string {
  return `sku-row-${createUuid()}`
}

export function createEmptySkuRow(displayName = ''): SkuDraftRow {
  return {
    localKey: nextSkuLocalKey(),
    skuId: null,
    skuCode: '',
    displayName,
    imageUrl: '',
    priceAmount: '',
    pricePoints: '',
    originalAmount: '',
    stockQuantity: '',
    active: true
  }
}

export function skuToDraftRow(sku: ProductSku): SkuDraftRow {
  return {
    localKey: `sku-persisted-${sku.id}`,
    skuId: sku.id,
    skuCode: sku.skuCode ?? '',
    displayName: sku.displayName,
    imageUrl: sku.imageUrl ?? '',
    priceAmount: sku.priceAmount ?? '',
    pricePoints: sku.pricePoints == null ? '' : String(sku.pricePoints),
    originalAmount: sku.originalAmount ?? '',
    stockQuantity: sku.stockQuantity == null ? '' : String(sku.stockQuantity),
    active: sku.active
  }
}

/**
 * 合并已有商品的 coverUrl 与 imageUrls 为统一的有序主图列表，消除重复并确保封面位于首位。
 */
export function mergeProductGallery(coverUrl: string | null, imageUrls: readonly string[]): string[] {
  const merged: string[] = []
  const pushUnique = (raw: string | null | undefined) => {
    const trimmed = raw?.trim() ?? ''
    if (trimmed && !merged.includes(trimmed)) merged.push(trimmed)
  }
  pushUnique(coverUrl)
  for (const item of imageUrls) pushUnique(item)
  return merged
}

/**
 * 根据现有商品（新建时为 null）初始化编辑工作台表单状态。
 *
 * 多于 1 条规格或单条规格配置了专属规格图时，默认展开多规格模式；否则采用简洁的单规格模式，
 * 同时完整保留原有规格的 id、名称与编码，避免保存时丢失历史关联。
 */
export function createProductWorkspaceDraft(product: Product | null, defaultSingleSkuName: string): ProductWorkspaceDraft {
  if (!product) {
    return {
      title: '',
      subtitle: '',
      categoryId: null,
      videoUrl: '',
      imageUrls: [],
      variantMode: 'SINGLE',
      singleSku: createEmptySkuRow(defaultSingleSkuName),
      multiSkus: [createEmptySkuRow('')],
      attributes: [],
      description: ''
    }
  }

  const rows = product.skus.map(skuToDraftRow)
  const useMultiple = rows.length > 1 || Boolean(rows[0]?.imageUrl.trim())
  const primarySingle = rows[0] ? { ...rows[0] } : createEmptySkuRow(defaultSingleSkuName)

  return {
    title: product.title,
    subtitle: product.subtitle ?? '',
    categoryId: product.categoryId,
    videoUrl: product.videoUrl ?? '',
    imageUrls: mergeProductGallery(product.coverUrl, product.imageUrls),
    variantMode: useMultiple ? 'MULTIPLE' : 'SINGLE',
    singleSku: primarySingle,
    multiSkus: rows.length > 0 ? rows : [createEmptySkuRow('')],
    attributes: product.attributes.map(attr => ({ name: attr.name, value: attr.value })),
    description: product.description ?? ''
  }
}

/**
 * 切换单规格与多规格模式时同步首条规格数据，防止已填写的价格库存丢失。
 */
export function switchVariantMode(
  draft: ProductWorkspaceDraft,
  nextMode: ProductVariantMode,
  defaultSingleSkuName: string
): void {
  if (draft.variantMode === nextMode) return
  if (nextMode === 'MULTIPLE') {
    const seeded: SkuDraftRow = {
      ...draft.singleSku,
      displayName: draft.singleSku.displayName.trim() || defaultSingleSkuName
    }
    if (draft.multiSkus.length <= 1 && !hasAnyPricingOrStock(draft.multiSkus[0])) {
      draft.multiSkus = [seeded]
    } else if (seeded.skuId && !draft.multiSkus.some(item => item.skuId === seeded.skuId)) {
      draft.multiSkus = [seeded, ...draft.multiSkus]
    }
  } else if (draft.multiSkus.length > 0) {
    const first = draft.multiSkus[0]!
    draft.singleSku = {
      ...first,
      displayName: first.displayName.trim() || defaultSingleSkuName,
      imageUrl: ''
    }
  }
  draft.variantMode = nextMode
}

function hasAnyPricingOrStock(row: SkuDraftRow | undefined): boolean {
  if (!row) return false
  return Boolean(row.priceAmount.trim() || row.pricePoints.trim() || row.stockQuantity.trim() || row.skuCode.trim())
}

function isPositiveDecimal(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed) return false
  const num = Number(trimmed)
  return Number.isFinite(num) && num > 0
}

function isValidNonNegativeInt(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed || !/^\d+$/.test(trimmed)) return false
  const num = Number(trimmed)
  return Number.isSafeInteger(num) && num >= 0 && num <= 1_000_000
}

function isPositiveInt(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed || !/^\d+$/.test(trimmed)) return false
  const num = Number(trimmed)
  return Number.isSafeInteger(num) && num > 0
}

export function isSkuRowComplete(row: SkuDraftRow, requireName: boolean): boolean {
  if (requireName && !row.displayName.trim()) return false
  const hasCash = Boolean(row.priceAmount.trim())
  const hasPoints = Boolean(row.pricePoints.trim())
  if (!hasCash && !hasPoints) return false
  if (hasCash && !isPositiveDecimal(row.priceAmount)) return false
  if (hasPoints && !isPositiveInt(row.pricePoints)) return false
  if (row.originalAmount.trim()) {
    if (!hasCash || !isPositiveDecimal(row.originalAmount)) return false
    if (Number(row.originalAmount.trim()) < Number(row.priceAmount.trim())) return false
  }
  return isValidNonNegativeInt(row.stockQuantity)
}

export interface ProductWorkspaceValidation {
  canSaveDraft: boolean
  canSubmitListing: boolean
  duplicateSkuCode: string | null
  invalidOriginalAmount: boolean
}

export function validateProductWorkspaceDraft(
  draft: ProductWorkspaceDraft,
  imagesPending: boolean
): ProductWorkspaceValidation {
  const baseValid = Boolean(draft.title.trim())
    && !imagesPending
    && draft.description.length <= PRODUCT_DESCRIPTION_MAX_LENGTH

  if (draft.variantMode === 'SINGLE') {
    const singleTouched = hasAnyPricingOrStock(draft.singleSku) || draft.singleSku.skuId !== null
    const singleComplete = isSkuRowComplete(draft.singleSku, false)
    const invalidOriginalAmount = Boolean(draft.singleSku.originalAmount.trim()) && (
      !draft.singleSku.priceAmount.trim()
      || (compareAmounts(draft.singleSku.originalAmount.trim(), draft.singleSku.priceAmount.trim()) ?? -1) < 0
    )
    return {
      canSaveDraft: baseValid && (!singleTouched || singleComplete),
      canSubmitListing: baseValid && singleComplete && draft.singleSku.active,
      duplicateSkuCode: null,
      invalidOriginalAmount
    }
  }

  const activeRows = draft.multiSkus.filter(row =>
    Boolean(row.skuId || row.displayName.trim() || hasAnyPricingOrStock(row) || row.imageUrl.trim())
  )
  const seenCodes = new Set<string>()
  let duplicateSkuCode: string | null = null
  let invalidOriginalAmount = false
  for (const row of activeRows) {
    const code = row.skuCode.trim()
    if (code) {
      if (seenCodes.has(code)) duplicateSkuCode = code
      seenCodes.add(code)
    }
    if (row.originalAmount.trim() && (
      !row.priceAmount.trim()
      || (compareAmounts(row.originalAmount.trim(), row.priceAmount.trim()) ?? -1) < 0
    )) {
      invalidOriginalAmount = true
    }
  }

  const allRowsValid = activeRows.every(row => isSkuRowComplete(row, true))
  const hasSellableRow = activeRows.some(row => row.active && isSkuRowComplete(row, true))

  return {
    canSaveDraft: baseValid && duplicateSkuCode === null && allRowsValid,
    canSubmitListing: baseValid && duplicateSkuCode === null && activeRows.length > 0 && allRowsValid && hasSellableRow,
    duplicateSkuCode,
    invalidOriginalAmount
  }
}

function optionalText(value: string): string | null {
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

function optionalNumber(value: string): number | null {
  const trimmed = value.trim()
  return trimmed ? Number(trimmed) : null
}

function toSkuInput(row: SkuDraftRow, fallbackName: string): WorkspaceSkuInput {
  return {
    skuId: row.skuId,
    skuCode: optionalText(row.skuCode),
    displayName: row.displayName.trim() || fallbackName,
    imageUrl: optionalText(row.imageUrl),
    priceAmount: optionalText(row.priceAmount),
    pricePoints: optionalNumber(row.pricePoints),
    originalAmount: optionalText(row.originalAmount),
    stockQuantity: optionalNumber(row.stockQuantity),
    active: row.active
  }
}

function normalizeSkuRowForSnapshot(row: SkuDraftRow) {
  return {
    skuId: row.skuId,
    skuCode: row.skuCode,
    displayName: row.displayName,
    imageUrl: row.imageUrl,
    priceAmount: row.priceAmount,
    pricePoints: row.pricePoints,
    originalAmount: row.originalAmount,
    stockQuantity: row.stockQuantity,
    active: row.active
  }
}

export function serializeProductWorkspaceDraft(draft: ProductWorkspaceDraft): string {
  return JSON.stringify({
    title: draft.title,
    subtitle: draft.subtitle,
    categoryId: draft.categoryId,
    videoUrl: draft.videoUrl,
    imageUrls: draft.imageUrls,
    variantMode: draft.variantMode,
    singleSku: normalizeSkuRowForSnapshot(draft.singleSku),
    multiSkus: draft.multiSkus.map(normalizeSkuRowForSnapshot),
    attributes: draft.attributes.map(attr => ({ name: attr.name, value: attr.value })),
    description: draft.description
  })
}

export function buildProductWorkspacePayload(
  draft: ProductWorkspaceDraft,
  defaultSingleSkuName: string,
  submit: boolean
): ProductWorkspaceInput {
  const cleanedImages = draft.imageUrls.map(url => url.trim()).filter(Boolean)
  const cleanedAttributes = draft.attributes
    .map(attr => ({ name: attr.name.trim(), value: attr.value.trim() }))
    .filter(attr => attr.name && attr.value)

  let skus: WorkspaceSkuInput[] = []
  if (draft.variantMode === 'SINGLE') {
    if (submit || hasAnyPricingOrStock(draft.singleSku) || draft.singleSku.skuId !== null) {
      skus = [toSkuInput({ ...draft.singleSku, imageUrl: '' }, defaultSingleSkuName)]
    }
  } else {
    skus = draft.multiSkus
      .filter(row => Boolean(row.skuId || row.displayName.trim() || hasAnyPricingOrStock(row) || row.imageUrl.trim()))
      .map(row => toSkuInput(row, defaultSingleSkuName))
  }

  return {
    title: draft.title.trim(),
    subtitle: optionalText(draft.subtitle),
    description: optionalText(draft.description),
    coverUrl: cleanedImages[0] ?? null,
    videoUrl: optionalText(draft.videoUrl),
    categoryId: draft.categoryId,
    imageUrls: cleanedImages,
    attributes: cleanedAttributes,
    skus,
    submit
  }
}
