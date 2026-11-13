# 公共界面组件

页面优先使用 Material Web 控件与以下公共组件，颜色和圆角沿用全站主题令牌。

| 用途 | 组件 | 调用约定 |
| --- | --- | --- |
| 列表搜索 | `components/ui/SearchField` | `v-model` 更新输入；`@search` 提交查询，清空也会提交空查询；输入法组合期间的 Enter 不提交 |
| 页面分页 | `components/shared/PaginationBar` | 页码从 1 开始；传入 `current`、`totalPages`，通过 `@change` 加载对应页；加载期间传 `disabled` |
| 图标操作 | `components/ui/IconButton` | 必须传可读的 `label`；支持 `standard`、`tonal`、`filled`，以原生按钮保留键盘与禁用行为 |
| 导航操作 | `components/ui/ActionLink` | 传 `to`；使用原生链接语义；支持 `text`、`tonal`、`filled` |
| 轮播页点 | `components/content/common/CarouselPagination` | 每项提供稳定 `id` 和可读 `label`；`activeIndex` 从 0 开始，通过 `@select` 切换 |
| 空列表 | `components/ui/EmptyState` | 传 `message`；小区域使用 `compact`，操作放入 `actions` 插槽 |
| 加载失败 | `components/ui/LoadErrorState` | 通过 `@retry` 重试；重试时传 `pending`；分页失败使用紧凑展示并保留已有内容 |
| 操作确认 | `components/ui/ConfirmDialog` | 传 `open`、`message`；`@confirm` 提交，`@close` 关闭；通过 `submitting` 和 `confirmDisabled` 阻止重复操作 |
| 业务表单弹窗 | `components/ui/ModalDialog` | 复用视口边界、焦点管理和过渡；业务表单保留自己的正文和操作插槽 |

`StatePanel` 只负责空状态和失败状态共用的排版；业务页面使用对应的语义组件。

公共原生控件样式和菜单过渡位于 `assets/css/ui-primitives.css`。调用方保留位置、显示条件和业务版式，避免重新定义同类按钮的颜色、尺寸、圆角或动画。危险操作使用 `ui-danger-action` / `ui-danger-action-outlined`，不在各弹窗重复覆盖 Material 令牌。

JavaScript 动画和自动轮播使用 `composables/ui/useReducedMotion` 获取响应式偏好，并在卸载时清理定时器和动画。普通控件使用 CSS 反馈，避免全局指针监听对控件叠加缩放。显式 Vue 弹窗过渡时长位于 `utils/ui-motion`，与 CSS 时长令牌保持一致；页面导航继续由 `utils/route-transition` 管理交互和滚动状态。
