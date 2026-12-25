/**
 * Material Web 客户端注册插件：
 * - 首屏壳层与公共卡片高频依赖的 7 个轻量基础组件随入口直接注册；
 * - 其余表单、筛选、选项卡与后台组件交给 `materialWebLoader.client` 按路由与 DOM 按需加载；
 * - 已移除全站零引用的 `@material/web/dialog/dialog.js`。
 */
import '@material/web/button/filled-button.js'
import '@material/web/button/filled-tonal-button.js'
import '@material/web/button/text-button.js'
import '@material/web/iconbutton/filled-icon-button.js'
import '@material/web/iconbutton/icon-button.js'
import '@material/web/ripple/ripple.js'
import '@material/web/textfield/filled-text-field.js'
import { defineNuxtPlugin, useRoute, useRouter } from '#imports'
import { createMaterialWebLoader, type MaterialWebGroupLoaders } from '../runtime/materialWebLoader.client'

/** 显式静态字符串确保 Vite 为每个 Material Web 懒加载分组稳定拆包。 */
function createMaterialWebLoaders(): MaterialWebGroupLoaders {
  return {
    'outlined-button': () => import('@material/web/button/outlined-button.js'),
    'outlined-text-field': () => import('@material/web/textfield/outlined-text-field.js'),
    select: () => Promise.all([
      import('@material/web/select/outlined-select.js'),
      import('@material/web/select/select-option.js')
    ]),
    menu: () => Promise.all([
      import('@material/web/menu/menu.js'),
      import('@material/web/menu/menu-item.js')
    ]),
    chips: () => Promise.all([
      import('@material/web/chips/assist-chip.js'),
      import('@material/web/chips/chip-set.js'),
      import('@material/web/chips/filter-chip.js'),
      import('@material/web/chips/input-chip.js')
    ]),
    checkbox: () => import('@material/web/checkbox/checkbox.js'),
    switch: () => import('@material/web/switch/switch.js'),
    radio: () => import('@material/web/radio/radio.js'),
    tabs: () => Promise.all([
      import('@material/web/tabs/tabs.js'),
      import('@material/web/tabs/secondary-tab.js')
    ]),
    list: () => Promise.all([
      import('@material/web/list/list.js'),
      import('@material/web/list/list-item.js')
    ]),
    progress: () => Promise.all([
      import('@material/web/progress/circular-progress.js'),
      import('@material/web/progress/linear-progress.js')
    ]),
    slider: () => import('@material/web/slider/slider.js'),
    divider: () => import('@material/web/divider/divider.js')
  }
}

/**
 * 为 Material Web 带内部滚动容器的自定义元素（如 `md-outlined-select` 内部的 `md-menu`）
 * 注入与全局一致的 MD3 扁平胶囊滚动条样式表，消除 Shadow DOM 隔离导致的 Windows 原生箭头滚动条。
 */
const SHADOW_SCROLLBAR_CSS = `
  .items {
    padding-inline: 6px;
    border: 1px solid var(--ef-menu-outline, rgba(121, 116, 126, 0.22));
    box-shadow: 0 10px 28px -4px var(--ef-menu-shadow-color, rgba(29, 27, 32, 0.18)), 0 2px 8px -2px rgba(0, 0, 0, 0.06);
  }
  ::slotted(:is(md-divider, [role="separator"])) {
    margin: 5px 6px !important;
    opacity: 0.55;
  }
  *::-webkit-scrollbar {
    width: 10px;
    height: 10px;
  }
  *::-webkit-scrollbar-button {
    display: none;
    width: 0;
    height: 0;
  }
  *::-webkit-scrollbar-track {
    margin-block: 8px;
    background: transparent;
  }
  *::-webkit-scrollbar-corner {
    background: transparent;
  }
  *::-webkit-scrollbar-thumb {
    border: 2px solid transparent;
    border-radius: 9999px;
    background-clip: content-box;
    background-color: var(--ef-scrollbar-thumb, color-mix(in srgb, var(--md-sys-color-primary, #4f378b) 82%, transparent));
  }
  *::-webkit-scrollbar-thumb:hover {
    background-color: var(--ef-scrollbar-thumb-hover, var(--md-sys-color-primary, #4f378b));
  }
  *::-webkit-scrollbar-thumb:active {
    background-color: var(--ef-scrollbar-thumb-active, color-mix(in srgb, var(--md-sys-color-primary, #4f378b) 86%, var(--md-sys-color-on-surface, #1d1b20)));
  }
  @supports not selector(::-webkit-scrollbar) {
    * {
      scrollbar-width: thin;
      scrollbar-color: var(--ef-scrollbar-thumb, var(--md-sys-color-primary, #4f378b)) transparent;
    }
  }
`

interface LitHostElement extends HTMLElement {
  updateComplete?: Promise<boolean>
}

interface LitElementConstructor {
  addInitializer?: (initializer: (instance: LitHostElement) => void) => void
}

let installedShadowScrollbars = false

function adoptSheetOnShadowRoot(root: ShadowRoot | null | undefined, sheet: CSSStyleSheet) {
  if (!root || !Array.isArray(root.adoptedStyleSheets)) return
  if (!root.adoptedStyleSheets.includes(sheet)) {
    root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet]
  }
}

function attachScrollbarToDefinedElement(tagName: string, sheet: CSSStyleSheet) {
  const ctor = customElements.get(tagName) as (CustomElementConstructor & LitElementConstructor) | undefined
  ctor?.addInitializer?.((instance) => {
    adoptSheetOnShadowRoot(instance.shadowRoot, sheet)
    void instance.updateComplete?.then(() => adoptSheetOnShadowRoot(instance.shadowRoot, sheet))
  })

  if (typeof document === 'undefined') return
  for (const host of document.querySelectorAll<HTMLElement>(tagName)) {
    adoptSheetOnShadowRoot(host.shadowRoot, sheet)
  }
  if (tagName === 'md-menu') {
    for (const select of document.querySelectorAll<HTMLElement>('md-outlined-select, md-filled-select')) {
      const innerMenu = select.shadowRoot?.querySelector<HTMLElement>('md-menu')
      adoptSheetOnShadowRoot(innerMenu?.shadowRoot, sheet)
    }
  }
}

function installMaterialShadowScrollbars() {
  if (installedShadowScrollbars || typeof CSSStyleSheet === 'undefined' || typeof customElements === 'undefined') return
  installedShadowScrollbars = true

  const sheet = new CSSStyleSheet()
  sheet.replaceSync(SHADOW_SCROLLBAR_CSS)

  // `md-menu` 随 `md-outlined-select` 懒加载注册，通过 `whenDefined` 确保注册瞬间立即挂载滚动条样式。
  for (const tagName of ['md-menu', 'md-dialog']) {
    if (customElements.get(tagName)) {
      attachScrollbarToDefinedElement(tagName, sheet)
    } else if (typeof customElements.whenDefined === 'function') {
      void customElements.whenDefined(tagName).then(() => attachScrollbarToDefinedElement(tagName, sheet))
    }
  }
}

export default defineNuxtPlugin((nuxtApp) => {
  installMaterialShadowScrollbars()

  const loader = createMaterialWebLoader({
    loaders: createMaterialWebLoaders(),
    onError: (group, error) => {
      console.warn(`[material-web] Failed to load component group "${group}":`, error)
    }
  })

  const route = useRoute()
  const router = useRouter()

  // 保持插件同步初始化以确保 Nuxt SSR 水合在 authRefresh.client 异步续期写回前原子完成；
  // 懒加载分组在首屏并行预热，未升级帧由 main.css 中全量 `:not(:defined)` 令牌几何规则无缝兜底。
  void loader.preloadForPath(route.path)

  router.beforeResolve(async (to) => {
    await loader.preloadForPath(to.path)
  })

  nuxtApp.hook('app:mounted', () => {
    if (typeof document === 'undefined') return
    void loader.scanNode(document.body)
    loader.observe(document.body)
  })

  nuxtApp.hook('page:finish', () => {
    if (typeof document === 'undefined') return
    void loader.scanNode(document.body)
  })
})
