/**
 * Material Web 按需注册调度器（仅客户端运行）。
 *
 * 首屏壳层高频用到的 7 个基础元素由插件直接静态注册；其余 19 个表单、筛选、选项卡、
 * 进度条与后台控件拆分为独立异步 chunk，通过两条路径触发加载：
 * 1. 路由预加载：进入表单/后台/商户/创作/商城等路由族时与页面 chunk 并行拉取；
 * 2. DOM 兜底观测：监听新增节点中的未注册 `md-*` 元素，按需触发升级，全部加载完毕后自动断开观察器。
 */

export type MaterialWebGroupKey =
  | 'outlined-button'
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
  select: ['md-outlined-select', 'md-select-option'],
  menu: ['md-menu', 'md-menu-item'],
  chips: ['md-chip-set', 'md-filter-chip', 'md-input-chip', 'md-assist-chip'],
  checkbox: ['md-checkbox'],
  switch: ['md-switch'],
  radio: ['md-radio'],
  tabs: ['md-tabs', 'md-secondary-tab'],
  list: ['md-list', 'md-list-item'],
  progress: ['md-circular-progress', 'md-linear-progress'],
  slider: ['md-slider'],
  divider: ['md-divider']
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
    groups: ['outlined-button', 'outlined-text-field', 'select', 'menu', 'chips', 'checkbox', 'switch', 'radio', 'tabs', 'list', 'progress', 'divider']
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
    groups: ['outlined-button', 'outlined-text-field', 'chips', 'radio', 'progress']
  },
  {
    prefix: '/community',
    groups: ['outlined-button', 'outlined-text-field', 'select', 'chips', 'checkbox', 'switch', 'radio', 'progress']
  },
  {
    prefix: '/music',
    groups: ['slider', 'progress', 'outlined-button']
  },
  {
    prefix: '/search',
    groups: ['chips', 'list', 'progress']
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
