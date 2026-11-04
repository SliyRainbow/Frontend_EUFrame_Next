/**
 * 商品分类的前端模型。
 *
 * <p>分类最多两级：parentId 只能指向顶层分类，更深的挂载会被后端以
 * `commerce.category.invalid_parent` 拒绝。因此展示层不需要通用树组件，
 * 一张"顶层 → 其子分类"拍平的表格就够。</p>
 */

/**
 * 输入约束，与后端的领域校验及数据库 CHECK 同源——后端常量、DB 约束、这里，
 * 三处必须同时改，否则会出现界面放行但写入被拒、或界面拦住了合法值。
 *
 * 前端校验只是即时反馈，真正的把关在后端：绕过界面直接调接口时，
 * 后端仍会以可翻译的业务错误拒绝非法值。
 */
export const CATEGORY_SLUG_PATTERN = /^[a-z0-9][a-z0-9-]*$/
export const CATEGORY_NAME_MAX_LENGTH = 60
export const CATEGORY_DESCRIPTION_MAX_LENGTH = 300

/**
 * 后台视角的商品分类（含停用）。
 *
 * <p>id / parentId 是字符串而不是 number：后端 ID 是雪花/BIGINT，
 * 可能超出 `Number.MAX_SAFE_INTEGER`，全站统一以十进制字符串传输，
 * 前端不做任何数值运算，只当不透明标识传递与比较相等性。</p>
 */
export interface AdminProductCategory {
  id: string
  parentId: string | null
  slug: string
  displayName: string
  description: string | null
  position: number
  active: boolean
}

/** 新建 / 编辑共用的表单载荷，与后端的 Upsert 请求体一一对应。 */
export interface CategoryFormInput {
  slug: string
  displayName: string
  description: string | null
  parentId: string | null
  position: number
}

/** 表格行：在分类视图之上附带缩进深度（0 顶层 / 1 子分类），供名称列缩进。 */
export interface AdminProductCategoryRow extends AdminProductCategory {
  depth: number
}

/**
 * 把后端下发的扁平列表拍平成"顶层 → 其子分类"的表格行。
 *
 * <p>后端按 position asc, id asc 排序，但那是全局序而不是树形序——
 * 子分类的 position 可能小于别的顶层分类。展示层要的是每个顶层分类后面
 * 紧跟它自己的子分类，这个分组逻辑只该有一处，各页面各拍一遍必然分叉。</p>
 *
 * <p>排序只按 position 做<strong>稳定</strong>排序：position 相同时保持后端下发的
 * 先后顺序（即 id 序），不在前端对字符串 id 做数值比较。父分类不在列表里的
 * 孤儿按顶层处理——数据异常时让行可见，比悄悄消失更容易被发现。</p>
 */
export function flattenCategoryTree(categories: AdminProductCategory[]): AdminProductCategoryRow[] {
  const ids = new Set(categories.map((category) => category.id))
  const isRoot = (category: AdminProductCategory) => category.parentId === null || !ids.has(category.parentId)
  const byPosition = (a: AdminProductCategory, b: AdminProductCategory) => a.position - b.position

  const childrenByParent = new Map<string, AdminProductCategory[]>()
  for (const category of categories) {
    if (isRoot(category) || category.parentId === null) continue
    const siblings = childrenByParent.get(category.parentId) ?? []
    siblings.push(category)
    childrenByParent.set(category.parentId, siblings)
  }

  const rows: AdminProductCategoryRow[] = []
  for (const root of categories.filter(isRoot).sort(byPosition)) {
    rows.push({ ...root, depth: 0 })
    for (const child of (childrenByParent.get(root.id) ?? []).sort(byPosition)) {
      rows.push({ ...child, depth: 1 })
    }
  }
  return rows
}
