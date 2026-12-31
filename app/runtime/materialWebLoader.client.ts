/**
 * Material Web 按需注册调度器（仅客户端运行）。
 *
 * 首屏壳层高频用到的 7 个基础元素由插件直接静态注册；其余 21 个表单、筛选、选项卡、
 * 进度条与后台控件拆分为独立异步 chunk，通过两条路径触发加载：
 * 1. 路由预加载：进入表单/后台/商户/创作/商城等路由族时与页面 chunk 并行拉取；
 * 2. 组件声明：跨路由壳层、抽屉与弹窗组件通过 `useMaterialWebGroups` 按需声明依赖分组。
 */

export type MaterialWebGroupKey
  = | 'outlined-button'
    | 'outlined-text-field'
    | 'select'
    | 'menu'
    | 'chips'
    | 'checkbox'
    | 'switch'
    | 'radio'
    | 'tabs'
    | 'list'
    | 'progress'
    | 'slider'
    | 'divider'

export const MATERIAL_WEB_GROUP_TAGS: Readonly<Record<MaterialWebGroupKey, readonly string[]>> = {
  'outlined-button': ['md-outlined-button'],
  'outlined-text-field': ['md-outlined-text-field'],
  'select': ['md-outlined-select', 'md-select-option'],
  'menu': ['md-menu', 'md-menu-item'],
  'chips': ['md-chip-set', 'md-filter-chip', 'md-input-chip', 'md-assist-chip'],
  'checkbox': ['md-checkbox'],
  'switch': ['md-switch'],
  'radio': ['md-radio'],
  'tabs': ['md-tabs', 'md-secondary-tab'],
  'list': ['md-list', 'md-list-item'],
  'progress': ['md-circular-progress', 'md-linear-progress'],
  'slider': ['md-slider'],
  'divider': ['md-divider']
}

const TAG_TO_GROUP: ReadonlyMap<string, MaterialWebGroupKey> = new Map(
  (Object.entries(MATERIAL_WEB_GROUP_TAGS) as [MaterialWebGroupKey, readonly string[]][])
    .flatMap(([group, tags]) => tags.map(tag => [tag, group] as const))
)

interface RoutePreloadRule {
  prefix: string
  groups: readonly MaterialWebGroupKey[]
}

const ROUTE_PRELOAD_RULES: readonly RoutePreloadRule[] = [
  {
    prefix: '/admin',
    groups: ['outlined-button', 'outlined-text-field', 'select', 'menu', 'chips', 'checkbox', 'switch', 'radio', 'tabs', 'list', 'progress', 'slider', 'divider']
  },
  {
    prefix: '/merchant',
    groups: ['outlined-button', 'outlined-text-field', 'select', 'chips', 'checkbox', 'switch', 'radio', 'tabs', 'progress']
  },
  {
    prefix: '/creator',
    groups: ['outlined-button', 'outlined-text-field', 'select', 'chips', 'checkbox', 'switch', 'radio', 'tabs', 'progress']
  },
  {
    prefix: '/account',
    groups: ['outlined-button', 'outlined-text-field', 'select', 'chips', 'checkbox', 'switch', 'radio', 'tabs', 'progress', 'slider']
  },
  {
    prefix: '/market',
    groups: ['outlined-button', 'outlined-text-field', 'chips', 'checkbox', 'radio', 'progress']
  },
  {
    prefix: '/community',
    groups: ['outlined-button', 'outlined-text-field', 'select', 'chips', 'checkbox', 'switch', 'radio', 'progress']
  },
  {
    prefix: '/music',
    groups: ['slider', 'list', 'progress', 'outlined-button']
  },
  {
    prefix: '/search',
    groups: ['chips', 'list', 'progress']
  },
  {
    prefix: '/docs',
    groups: ['outlined-button']
  },
  {
    prefix: '/oauth',
    groups: ['outlined-button']
  }
]

/** 根据路径前缀返回该路由族需要预热的 Material Web 分组；纯公开浏览首屏返回空数组。 */
export function resolveMaterialGroupsForPath(pathname: string): readonly MaterialWebGroupKey[] {
  const normalized = pathname.trim()
  if (!normalized) return []
  for (const rule of ROUTE_PRELOAD_RULES) {
    if (normalized === rule.prefix || normalized.startsWith(`${rule.prefix}/`)) {
      return rule.groups
    }
  }
  return []
}

export type MaterialWebGroupLoaders = Record<MaterialWebGroupKey, () => Promise<unknown>>

export interface MaterialWebLoaderOptions {
  loaders: MaterialWebGroupLoaders
  isDefined?: (tagName: string) => boolean
  onError?: (group: MaterialWebGroupKey, error: unknown) => void
}

export interface MaterialWebLoader {
  ensureGroups: (groups: Iterable<MaterialWebGroupKey>) => Promise<void>
  preloadForPath: (pathname: string) => Promise<void>
  scanNode: (node: ParentNode | Element | null | undefined) => Promise<void>
  observe: (root: Element) => () => void
  remainingTags: () => string[]
}

function defaultIsDefined(tagName: string): boolean {
  return typeof customElements !== 'undefined' && Boolean(customElements.get(tagName))
}

export function createMaterialWebLoader(options: MaterialWebLoaderOptions): MaterialWebLoader {
  const { loaders, isDefined = defaultIsDefined, onError } = options
  const loaded = new Set<MaterialWebGroupKey>()
  const pending = new Map<MaterialWebGroupKey, Promise<void>>()
  let cachedSelector: string | null = null

  function isGroupReady(group: MaterialWebGroupKey): boolean {
    if (loaded.has(group)) return true
    const tags = MATERIAL_WEB_GROUP_TAGS[group]
    if (tags.every(isDefined)) {
      loaded.add(group)
      cachedSelector = null
      return true
    }
    return false
  }

  function remainingTags(): string[] {
    const tags: string[] = []
    for (const [group, groupTags] of Object.entries(MATERIAL_WEB_GROUP_TAGS) as [MaterialWebGroupKey, readonly string[]][]) {
      if (loaded.has(group) || pending.has(group)) continue
      if (isGroupReady(group)) continue
      tags.push(...groupTags)
    }
    return tags
  }

  function getRemainingSelector(): string {
    if (cachedSelector !== null) return cachedSelector
    cachedSelector = remainingTags().join(',')
    return cachedSelector
  }

  function loadGroup(group: MaterialWebGroupKey): Promise<void> {
    if (isGroupReady(group)) return Promise.resolve()
    const existing = pending.get(group)
    if (existing) return existing

    const task = Promise.resolve()
      .then(() => loaders[group]())
      .then(() => {
        loaded.add(group)
      })
      .catch((error: unknown) => {
        onError?.(group, error)
      })
      .finally(() => {
        pending.delete(group)
        cachedSelector = null
      })

    pending.set(group, task)
    cachedSelector = null
    return task
  }

  function ensureGroups(groups: Iterable<MaterialWebGroupKey>): Promise<void> {
    const tasks: Promise<void>[] = []
    for (const group of new Set(groups)) {
      tasks.push(loadGroup(group))
    }
    if (tasks.length === 0) return Promise.resolve()
    return Promise.all(tasks).then(() => {})
  }

  function preloadForPath(pathname: string): Promise<void> {
    const groups = resolveMaterialGroupsForPath(pathname)
    return ensureGroups(groups)
  }

  function scanNode(node: ParentNode | Element | null | undefined): Promise<void> {
    if (!node) return Promise.resolve()
    const selector = getRemainingSelector()
    if (!selector) return Promise.resolve()

    const needed = new Set<MaterialWebGroupKey>()
    if ('tagName' in node && typeof node.tagName === 'string') {
      const ownGroup = TAG_TO_GROUP.get(node.tagName.toLowerCase())
      if (ownGroup) needed.add(ownGroup)
    }
    if (node.childElementCount > 0 && 'querySelectorAll' in node) {
      for (const match of node.querySelectorAll(selector)) {
        const group = TAG_TO_GROUP.get(match.tagName.toLowerCase())
        if (group) needed.add(group)
      }
    }
    return ensureGroups(needed)
  }

  function observe(root: Element): () => void {
    if (typeof MutationObserver === 'undefined') return () => {}
    if (!getRemainingSelector()) return () => {}

    const observer = new MutationObserver((records) => {
      if (!getRemainingSelector()) {
        observer.disconnect()
        return
      }
      for (const record of records) {
        for (const added of record.addedNodes) {
          if (added.nodeType === 1) {
            void scanNode(added as Element)
          }
        }
      }
      if (!getRemainingSelector() && pending.size === 0) {
        observer.disconnect()
      }
    })

    observer.observe(root, { childList: true, subtree: true })
    return () => observer.disconnect()
  }

  return {
    ensureGroups,
    preloadForPath,
    scanNode,
    observe,
    remainingTags
  }
}

let activeMaterialWebLoader: MaterialWebLoader | null = null
const bufferedGroups = new Set<MaterialWebGroupKey>()

/**
 * 绑定当前客户端活跃的 Material Web 调度器实例；若此前已有组件提前声明过分组，会立即补发加载。
 * 测试中可传入 `null` 复位模块状态。
 */
export function registerMaterialWebLoader(loader: MaterialWebLoader | null): void {
  activeMaterialWebLoader = loader
  if (!loader) {
    bufferedGroups.clear()
    return
  }
  if (bufferedGroups.size === 0) return
  const pending = [...bufferedGroups]
  bufferedGroups.clear()
  void loader.ensureGroups(pending)
}

/** 请求确保一组 Material Web 懒加载分组已完成注册；在调度器尚未就绪前暂存并在绑定后补发。 */
export function ensureMaterialWebGroups(groups: Iterable<MaterialWebGroupKey>): Promise<void> {
  if (!activeMaterialWebLoader) {
    for (const group of groups) bufferedGroups.add(group)
    return Promise.resolve()
  }
  return activeMaterialWebLoader.ensureGroups(groups)
}
