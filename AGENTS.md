# 项目协作约定

## 界面一致性

- 各内容类型的卡片保留各自的资源特征，统一组件与主题不等于统一版式。图库在桌面和手机都以整张图片为卡片，资料叠在底部渐变层；不要为了展示简介改成图片下方另接文字面板。手机默认显示简介与标签，标签按文字长度自然换行，展开较多标签时卡片和图片一起增高，不嵌套小型滚动区域；标签搜索与打开作品保持独立。作品列表按可用宽度从一列增加到最多五列，手机保留单列。
- 优先复用现有组件、主题令牌和全站排版。不要因主观审美给单个分区增加专用字号、内边距、间距或样式覆盖；差异应来自明确的业务需要或用户要求。
- 修复布局问题时先检查共用组件、父容器和响应式断点，避免局部补丁影响标签、正文、相邻区块或其他页面。
- 调整共用布局后，检查所有使用方，并在桌面、窄桌面和手机宽度下复查实际截图与交互。骨架屏与加载后的内容使用一致的布局。
- 正文排版只作用于正文容器，标签、操作按钮和其他组件保持各自统一的样式边界。
- 搜索用户、个人主页关注和粉丝列表统一复用 `components/user/UserCard`、`UserCardSkeleton` 与现有列表容器，展示模型放在 `features/user/model/userCard`。
- 页面和列表的加载失败统一复用 `components/ui/LoadErrorState`，根据所在区域使用完整或紧凑展示。失败与空数据分别处理，重试期间禁用重复操作，分页失败保留已经加载的内容。
- 图标注册和解析由 `utils/iconRegistry` 提供，展示组件直接依赖共享模块，不从 Nuxt 插件导入工具函数。
- 页面过渡期间通过统一过渡钩子管理交互状态，结束和取消时恢复；保持减少动态效果设置和调用方原有的禁用状态。

## 数据整理

- 小说章节统一使用可复制的文字正文，附件转入时核对原稿与可靠文字来源。
- 迁入内容清理旧平台访问门槛及导出提示，保留正文、署名、版权和有用出处；新的访问条件通过新系统编辑器按需设置。

## 分支与部署

- `feature` 为开发分支，`main` 为主线；上线时同步经过验证的源码，保留可追溯的部署记录。
- 项目仍处于 Dev 阶段，不自动创建 GitHub Release，也不因修复部署擅自增加版本号或标签。
- `main` 分支保护规则集模板存放在 `.github/rulesets/main-protection.json`（`enforcement: "active"`，作用目标 `~DEFAULT_BRANCH`）：禁止删除分支、禁止强制推送（`non_fast_forward`）、要求通过 Pull Request 合并（`required_approving_review_count: 0`，避免阻塞单人维护流程），并将 `.github/workflows/quality.yml` 中的 `ci-gate` 聚合任务设为必需状态检查，统一门禁 `browser-gate`、`quality`、`build` 和 `browser`（不要把各个 `browser` 矩阵分片单独设为必需检查，因为仅文档变更或草稿 PR 会跳过构建与浏览器分片，此时由 `ci-gate` 在 `quality` 通过后放行）。
  - 首次在 GitHub 应用规则集：`gh api --method POST /repos/SliyRainbow/Frontend_EUFrame_Next/rulesets --input .github/rulesets/main-protection.json`
  - 更新已有规则集：`gh api --method PUT /repos/SliyRainbow/Frontend_EUFrame_Next/rulesets/<ruleset_id> --input .github/rulesets/main-protection.json`

## 本地质量检查与 CI 对齐

提交前请在本地执行与 `.github/workflows/quality.yml` 一致的检查命令。生产构建与部分 Nuxt 命令需要显式注入服务地址环境变量（本地无后端时可使用与 CI 相同的占位值）：

```bash
export NUXT_API_PROXY_TARGET=http://127.0.0.1:8080
export NUXT_PUBLIC_API_BASE=''
export NUXT_PUBLIC_WS_BASE=http://127.0.0.1:8080
export NUXT_PUBLIC_SITE_URL=https://ci.invalid
```

- 依赖安装与锁文件校验（不加 `--legacy-peer-deps` 或 `--force`）：`npm ci`（快速验证锁文件与 peer 依赖兼容性可执行 `npm ci --dry-run`）
- 依赖安全审计：`npm run audit:dependencies`
- 代码规范与格式检查（零警告 + `@nuxt/eslint` 样式规则）：`npm run lint`（自动修复可执行 `npm run lint:fix`；若更新了 `nuxt.config.ts` 中的 ESLint 配置，请先执行 `rm -f .nuxt/eslint.config.mjs && npx nuxt prepare`）
- 应用与测试类型检查：`NODE_OPTIONS=--max-old-space-size=3072 npm run typecheck`
- 单元测试与覆盖率门禁：`npm run test:coverage`（日常快速验证可先运行 `npm run test:unit`，推送前请确认覆盖率达标）
- 清理构建目录后的生产构建：`rm -rf .nuxt && NUXT_PUBLIC_SITE_URL=http://127.0.0.1:3100 npm run build`
- 端到端浏览器测试：`npm run test:e2e`（已提前构建 `.output` 时，可通过 `EUFRAME_E2E_SKIP_BUILD=1 npm run test:e2e` 复用现有产物跳过重复构建）
- 本地预提交钩子（Lefthook）：执行 `npm install` 时会通过 `prepare` 自动安装 Git 钩子，也可手动运行 `npx lefthook install` 或 `npx lefthook run pre-commit` 对暂存文件执行严格 ESLint 检查。

