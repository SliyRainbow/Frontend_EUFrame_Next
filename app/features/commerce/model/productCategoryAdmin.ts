import { flattenCategoryTree, type AdminProductCategory, type AdminProductCategoryRow } from './category'

/**
 * 管理员编辑商品时的分类选择。
 *
 * <p>后台改商品是整体替换（标题、副标题、详情、封面、分类一起提交），表单不带分类就等于把分类清空——
 * 所以编辑表单必须预填当前分类、原样提交回去。</p>
 *
 * <p>可选的只有对买家可见的分类：自己启用、上级（如果有）也启用。停用的分类前台不展示，
 * 挂上去等于把商品藏起来；当前分类已经不可选时，预选「不分类」并提示管理员。</p>
 *
 * <p>分类列表来自后台分类接口（含停用项），id 已在接口层统一成字符串，与商品上的 categoryId 直接比较。</p>
 */

/** 可以把商品归入的分类，按「顶层 → 其子分类」排好（子分类 depth 为 1）。 */
export function assignableCategories(all: readonly AdminProductCategory[]): AdminProductCategoryRow[] {
  const byId = new Map(all.map((category) => [category.id, category]))
  const usable = all.filter((category) => {
    if (!category.active) return false
    if (category.parentId === null) return true
    return byId.get(category.parentId)?.active === true
  })
  return flattenCategoryTree(usable)
}

export interface CategoryChoice {
  /** 选择框的初始值；空串表示「不分类」。 */
  value: string
  /** 当前分类还在、但已经不能选（它或它的上级停用了）：提示时要说出它的名字。 */
  retired: AdminProductCategory | null
  /** 当前分类在列表里找不到了（已被删除）。 */
  missing: boolean
}

/** 打开编辑表单时分类该预选什么：当前分类可选就选它，否则预选「不分类」并说明原因。 */
export function initialCategoryChoice(
  all: readonly AdminProductCategory[],
  currentId: string | null
): CategoryChoice {
  if (currentId === null) return { value: '', retired: null, missing: false }
  if (assignableCategories(all).some((category) => category.id === currentId)) {
    return { value: currentId, retired: null, missing: false }
  }
  const existing = all.find((category) => category.id === currentId) ?? null
  return { value: '', retired: existing, missing: existing === null }
}
