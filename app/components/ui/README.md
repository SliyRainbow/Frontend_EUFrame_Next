# 公共界面组件

页面优先使用 Material Web 控件与以下公共组件，颜色和圆角沿用全站主题令牌。

| 用途 | 组件 | 调用约定 |
| --- | --- | --- |
| 列表搜索 | `components/ui/SearchField` | `v-model` 更新输入；`@search` 提交查询，清空也会提交空查询；输入法组合期间的 Enter 不提交 |
| 页面分页 | `components/shared/PaginationBar` | 页码从 1 开始；传入 `current`、`totalPages`，通过 `@change` 加载对应页；加载期间传 `disabled` |
| 图标操作 | `components/ui/IconButton` | 必须传可读的 `label`；支持 `standard`、`tonal`、`filled`、`overlay` 与 `size`（默认 `md` 为 40x40px，密集图标操作如标签删除、缩略图角标、行内复制和搜索清除使用 `compact`，保证不低于 24x24px 最小点击目标，不再手写 `size-5` 按钮）；支持直接透传到原生 `<button>` 的可选 ARIA 状态属性（`ariaExpanded`、`ariaPressed`、`ariaControls`、`ariaHaspopup`、`ariaCurrent`），以原生按钮保留键盘、禁用与读屏状态行为 |
| 带状态文字/图文操作 | `components/ui/ActionButton` | 基于原生 `<button type="button">` 与 `ui-primitives.css` 中的 `.ui-action` 样式（支持 `filled`、`tonal`、`outlined`、`text` 变体），支持可选前置 `icon` / 后置 `trailingIcon`（或 `#icon` / `#trailing-icon` 插槽）、`<md-ripple>`、禁用态及直接绑定到原生按钮的 ARIA 状态属性（`ariaExpanded`、`ariaPressed`、`ariaControls`、`ariaHaspopup`、`ariaCurrent`） |
| 表单字段 | `components/ui/FormField` | 必须传可读的 `label`；通过 `useId()` 生成唯一 `id`、`${id}-error` 与 `${id}-hint`，经默认插槽导出 `{ id, errorId, hintId, describedBy, invalid }` 供输入框绑定 `aria-invalid` 与 `aria-describedby`；支持 `sr-only`、`hint`、`error`，错误内置 `FormErrorAlert`（`variant="dialog"`）实时播报 |
| 表单错误提示 | `components/ui/FormErrorAlert` | 表单行内校验与提交失败统一复用，禁止手写裸 `<p v-if="error">`；组件始终挂载 `role="alert"` 与 `aria-atomic="true"`（空态用 `sr-only` 占位不产生布局抖动），支持 `inline` / `dialog` / `banner` 变体，重复触发相同错误时递增 `announcementKey` 刷新播报 |
| 认证输入框外壳 | `components/auth/AuthFieldShell` | 认证与账号表单的图标前缀输入外壳；必须传 `label` 与 `icon`，支持 `variant`（`auth` / `dialog`）与带无障碍状态的 `password-toggle` |
| 导航操作 | `components/ui/ActionLink` | 传 `to`；使用原生链接语义；支持 `text`、`tonal`、`filled` |
| 封面标签与入口 | `components/content/common/ContentCoverToolbar` | 默认插槽放标签，`action` 插槽放入口；收起时标签在左、按钮在右，展开时按钮移到右上方，标签在下方占满整行；入口继续使用 `ui-carousel-action` 管理手机可见性 |
| 阅读数据块 | `components/content/common/ContentMetricGrid` | 默认插槽放成对的 `dt` / `dd` 分组，统一两列排布、主题表面和间距；文学 Hero、导读及对应骨架共用 |
| 轮播页点 | `components/content/common/CarouselPagination` | 每项提供稳定 `id` 和可读 `label`；`activeIndex` 从 0 开始，通过 `@select` 切换 |
| 空内容、空列表、无搜索结果 | `components/ui/EmptyState` | 传业务 `message`，可补充 `title` 和资源类型 `icon`；独立区域使用带圆角、主题表面和柔和图标底色的默认样式，卡片内部、侧栏和表格使用 `compact`，操作放入 `actions` 插槽 |
| 加载失败 | `components/ui/LoadErrorState` | 通过 `@retry` 重试；重试时传 `pending`；分页失败使用紧凑展示并保留已有内容 |
| 分区加载状态 | `components/content/common/ContentDiscoverySection` | 传 `type` 与 `hero` 信息流句柄，精选内容放入 `hero` 插槽；统一管理探索列表，整页无可展示内容且失败时合并为一个居中提示，并一起重试相关请求 |
| 操作确认 | `components/ui/ConfirmDialog` | 传 `open`、`message`；`@confirm` 提交，`@close` 关闭；通过 `submitting` 和 `confirmDisabled` 阻止重复操作 |
| 业务表单弹窗 | `components/ui/ModalDialog` | 复用视口边界、焦点管理和过渡；业务表单保留自己的正文和操作插槽 |
| 胶囊页签切换 | `components/ui/UiTabs` / `composables/ui/useTablist` | 遵循 WAI-ARIA APG Tabs 模式：统一提供流动 `tabindex`、`ArrowLeft`/`ArrowRight`/`Home`/`End`（可选 `ArrowUp`/`ArrowDown` 网格/纵向）循环导航、RTL 方向适配、`nextTick` 焦点保持，以及 `id`/`aria-controls`/`role="tabpanel"`/`aria-labelledby` 联动；自定义样式页签直接复用 `useTablist` |

`StatePanel` 只负责空状态和失败状态共用的排版；业务页面使用对应的语义组件。

空状态只在数据加载成功且确实为空时展示，加载中继续使用对应骨架，失败继续使用 `LoadErrorState`。图库、播放来源、说明、资源库、文档、消息及工作台的空内容提示复用 `EmptyState`。评论区无评论时保留原有的简洁文字，不套用带图标、边框的大空状态卡片。空态文案描述当前结果，不把数据缺失归因于发布者。

页面包含 Hero 和下方列表等独立请求时，使用 `composables/ui/usePageLoadState` 协调失败状态。所有区域都完成首次请求且没有可展示内容时，只渲染一个完整失败状态；整页重试覆盖当前可见区域，并保持失败布局直到重试结束。已有内容继续展示，部分失败可用紧凑提示重试失败区域。筛选改变时传入新的查询标识，避免旧重试影响新页面状态。分页错误仍由列表管理，保留已经加载的条目。

公共原生控件样式和菜单过渡位于 `assets/css/ui-primitives.css`。调用方保留位置、显示条件和业务版式，避免重新定义同类按钮的颜色、尺寸、圆角或动画。危险操作使用 `ui-danger-action` / `ui-danger-action-outlined`，不在各弹窗重复覆盖 Material 令牌。

**原生有状态控件规则（WCAG 2.2 SC 4.1.2 / SC 1.3.1）**：`@material/web` 2.5.0 自定义元素不会把宿主元素上的 `aria-expanded`、`aria-pressed`、`aria-controls`、`aria-haspopup`、`aria-current` 或 `role="radio"` 透传给 Shadow DOM 内部的交互控件，且 `md-filter-chip` 内部自带 `aria-pressed` 按钮会与 `role="radio"` 冲突。凡需要暴露上述 ARIA 状态的按钮、单选芯片组或语义列表项，必须使用原生 `<button>`（优先复用 `IconButton`、`ActionButton` 或 `.ui-chip` / `.ui-chip-group` 原语），禁止将这些状态属性绑定在 `<md-*>` 宿主标签上（由 `tests/components/ui/no-md-host-aria-state.test.ts` 静态守护）。无状态的普通 `<md-*>` 按钮可继续按需使用。

JavaScript 动画和自动轮播使用 `composables/ui/useReducedMotion` 获取响应式偏好，并在卸载时清理定时器和动画。普通控件使用 CSS 反馈，避免全局指针监听对控件叠加缩放。显式 Vue 弹窗过渡时长位于 `utils/uiMotion.ts`，与 CSS 时长令牌保持一致；页面导航继续由 `utils/routeTransition.ts` 管理交互和滚动状态。

Hero 的作品入口按钮及对应骨架使用 `ui-carousel-action`；内容容器不足 40rem 时统一隐藏，封面或标题链接继续提供作品导航。鼠标悬停与键盘焦点可以暂停轮播，触摸留下的焦点不应持续阻止自动轮换；键盘操作时通过捕获阶段恢复焦点暂停。

关闭过渡期间保留的菜单、下拉列表通过 `createTransitionInteraction` 暂停交互；事件处理同时检查打开和禁用状态。菜单高亮与键盘焦点保持一致，下拉列表只在打开期间监听外部点击及视口变化。
