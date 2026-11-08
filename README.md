# EUFrame NEXT · 前端

Nuxt 4 SSR 应用，使用 Vue 3、Pinia、Tailwind CSS、Material Web 和中英文 i18n。
包括五类作品、论坛、推荐、创作者工作台、账号中心、商城、商户平台及运营后台。

配套后端：[Backend_EUFrame_Next](https://github.com/SliyRainbow/Backend_EUFrame_Next)。
团队内部开发、数据库与事务记录仅保留在后端本地 `docs/`，不纳入 Git 跟踪，也不随克隆分发。

## 内容浏览与创作

- 站内登录入口使用分栏弹窗，登录、注册和找回密码共用表单组件；登录后保留当前页面或明确指定的站内目标。直接访问 `/auth/login`、`/auth/register`、`/auth/forgot-password` 仍由服务端渲染完整表单，供外链和路由鉴权使用。弹窗关闭或路由切换时清理目标，键盘焦点限制在弹窗内，移动侧栏在打开弹窗时收起。
- 侧栏收展保留导航元素，宽度、图标位置和文字使用一致的 Material 动效；收展按钮提供中英文状态提示，减少动态效果设置下关闭位移动画。
- 搜索综合页将五类作品聚合为同一数据流，复用各分区的内容卡片；论坛结果使用独立的帖子卡片。
- 视频字幕失败通过 Artplayer 内部提示展示。字幕和歌词按当前作品及会话读取，页面切换、切换账号和卸载会取消旧请求并释放临时资源。
- 创作中心 `/creator/media` 提供上传文件预览、类型/状态筛选、游标分页、重命名与删除。重命名保留扩展名和引用地址；正在使用的素材由后端引用校验保护。
- 小说详情的下载弹窗支持 TXT、EPUB、MOBI，默认选择 EPUB。当前提供文本阅读版本，插图保留为文字说明；MOBI 转换器部署见后端 README。
- 论坛详情将类型与状态标签放在标题右上角，移动端按可用空间排列。
- 我的帖子列表按账号与筛选条件管理请求；切换账号立即清空私有草稿，旧响应不能覆盖当前结果。分页失败保留已加载内容并允许重试。
- 论坛编辑器将加载、保存和发布绑定到当前账号及编辑目标；加载失败时禁止提交并提供重试。小图上传在账号变化或组件卸载时停止本地任务，取消结果不能触发后续资料保存或继续多图上传。
- 论坛板块与版主范围在当前 Nuxt 应用及会话内共享加载；账号变化清除关注和权限展示，旧请求不能回填新会话。
- 账号权益与商户共享查询使用 `useSessionResource`，按 Nuxt 应用和会话去重；Promise 不进入 SSR payload，单个组件卸载不会取消其他组件仍在等待的共享读取。
- 商户、订单、售后及后台表单通过 `useRequestScope` 管理账号、对象和卸载边界。旧保存结果不能串联新会话的写入或关闭新打开的编辑目标；配置读取失败时禁止提交默认值。
- 私信按 `beforeId` 加载更早历史，支持失败重试、已读回执和实时新消息；切换账号清空私有草稿。深链接的历史/连接在浏览器初始化，异步回调复用捕获的会话引用。私信与弹幕的传输文本只解码一次，仍以纯文本渲染。
- Artplayer 弹幕保留未来时间点，迟到的实时消息在当前播放时间后显示，避免两位观众进度不同导致弹幕不出现。

## 本地运行

使用 Node 24.15.0+（CI 使用 Node 24），执行 `npm ci` 后运行 `npm run dev`。
Node 版本须同时满足 Nuxt 和 nuxt-security 的要求，项目在 `package.json` 中声明了支持范围。
生产构建必须显式配置以下环境变量：

```dotenv
NUXT_API_PROXY_TARGET=http://127.0.0.1:8080
NUXT_PUBLIC_API_BASE=
NUXT_PUBLIC_WS_BASE=http://127.0.0.1:8080
NUXT_PUBLIC_SITE_URL=http://localhost:3000
```

浏览器 REST 请求经 Nitro 的 `/api` 白名单代理访问后端，认证使用 HttpOnly Cookie。
WebSocket 直接连接 `NUXT_PUBLIC_WS_BASE`，使用短期 ticket。私有 SSR 请求使用当前请求的凭据，
账号状态和缓存不能作为进程级单例共享。后端 bigint ID 在前端保持字符串。
携带访问会话 Cookie 的 SSR 页面返回 `Cache-Control: private, no-store`，包括含有用户状态的首页，
防止浏览器或共享代理复用个性化 HTML 与 Nuxt payload。

QQ 登录交接与绑定页面禁止缓存及 Referer 传递，并在挂载后从地址栏移除一次性票据；
绑定仍需后端验证同一浏览器的 HttpOnly state Cookie。正文净化采用显式栈遍历，
HTML 与纯文本摘要共用遍历逻辑，避免深层嵌套内容耗尽 SSR 或浏览器调用栈。
最终 HTML 最多保留 128 层容器，超出层级展开容器并继续净化其内容，避免浏览器布局因极深 DOM 崩溃。

上线后还需检查页面 CSP：`/api/system/storage/browser-origins` 返回的确切存储来源应出现在实际 HTML 的 `connect-src` 中。来源由 Nitro 在运行时读取并刷新；若接口有值但页面缺失，核对部署版本、服务进程的 `NUXT_API_PROXY_TARGET` 和 `[storage-origins]` 启动日志。否则浏览器会拦截直传及字幕等跨域读取，即使 S3 签名与桶 CORS 本身正常。不要通过关闭 CSP、放开全部 HTTPS 来源或开放私有桶规避问题。

## 质量检查

```sh
npm run audit:dependencies
npm run lint
npm run typecheck
npm run test:unit
npx playwright install chromium
npm run test:e2e
```

依赖审计覆盖生产和开发依赖，所有未排除的告警（包括低危）都会阻断 CI。`glob` 与 `minimatch` 固定到已修复版本；跨主版本覆盖由完整 lint、类型检查、单测和生产构建验证，不使用 `npm audit fix --force` 降级 Nuxt。

`eslint-plugin-import-x` 4.17.1 尚未适配 minimatch 11 移除的 `makeRe`。安装时按上游 PR #570（提交 `37cac47b1713d5e111e8d75cce46ecb78b54b93f`）的匹配方案修补 ESM/CJS 两个入口，保留目录、花括号、否定及空模式的语义；修补前验证精确版本及文件 SHA-256，未知版本或源文件变化立即失败。规则没有禁用，也没有引回存在漏洞的旧 minimatch。对应回归见 `tests/unit/dependency-compatibility.test.ts`；上游正式修复后应移除此临时补丁。

唯一的排除是 `deepmerge` 的 `GHSA-gcqx-w48m-w2h4` / `CVE-2026-93753`：官方在 2026-11-02 撤销该 CVE，理由为它不构成安全漏洞，但 npm 尚保留旧记录。审计脚本每次从 CVE 官方服务读取当前记录，仅在包名、公告、受影响范围、低危等级及撤销理由完全匹配时排除对应依赖链；网络失败、记录恢复或新增公告都会阻断。原始 npm 报告、官方记录与判断结果保存在 `.euframe-cache/dependency-audit/`，CI 同时上传证据，不把原始告警数改写为零。

Playwright 默认先执行生产构建，再启动预览服务，因此 CI 无需重复运行 `npm run build`。
构建脚本在缺少 `.nuxt/tsconfig.*.json` 时先执行 prepare，CI 也验证清空生成配置后的生产构建。
单独交付构建时执行 `npm run build`，产物为 `.output/`。
需要真实后端的浏览器用例通过 `EUFRAME_E2E_LIVE_BACKEND` 显式开启；默认 CI 使用接口夹具。
媒体管理与小说下载的完整流程由后端 `LiveBrowserSmokeIT` 启动一次性数据库及真实接口，
通过 `-Deuframe.browser-spec=creator-media-export.spec.ts` 选择用例；包含真实 MOBI 下载时需配置 `EUFRAME_EBOOK_CONVERTER`。
`security-boundaries.spec.ts` 在同一隔离后端上验证桌面/移动端 QQ 绑定拒绝与成功流程、票据重用，以及深层正文的 SSR 和 hydration。
QQ 上游交接使用合成票据，此用例不调用真实 QQ 服务。
不指定后端 `euframe.browser-spec` 时运行完整套件，包含真实邮件验证码/账号恢复、账号权益、五类投稿与审核、
商城与售后、私信历史/实时收发、弹幕、后台编辑/管理员权限与设置持久化。商城流程之后由后端夹具追加财务结算与提现阶段。
`forum-governance.spec.ts` 需单独选择，使隔离后端开启论坛审核策略；覆盖举报去重、帖子处置、禁言/解除和版主任免。
外部真实支付和 QQ 平台人工授权需要另外验收，不计入合成用例通过结果。
`forum-authoring.spec.ts` 使用同一真实后端，覆盖桌面与移动端的封面上传、草稿保存、编辑发布、回复、点赞和删除；
配套页面测试覆盖延迟响应、筛选切换、账号变更、卸载及分页失败重试。
`r2-publication.spec.ts` 只由后端的 `LiveBrowserSmokeIT` 在显式 R2 测试模式下开启：真实生产构建、浏览器分片直传及一次网络重试、草稿保存、发布、展示和删除均使用一次性数据库；真实 R2 对象由后端夹具按上传会话清理。该用例关闭 trace、截图和录像，避免将临时上传许可或会话写入浏览器报告。

## 目录与清理

- `app/pages` 负责路由与组合，`app/features` 放领域接口、模型与展示映射。
- `app/services/http.ts` 统一响应解包、错误与会话刷新；`server` 放 Nitro 扩展。
- `tests` 保留单元、组件、页面和浏览器回归；测试夹具不放入 `public`。
- `public` 中的文件原样对外发布，只保留实际使用的静态资源。默认分享图是 `og-default.png`，图标是 `favicon.ico`。
- `.nuxt`、`.euframe-cache`、`.output`、`target`、`coverage`、`test-results`、`playwright-report` 都是可重新生成的目录。停止相关开发或预览进程后可以清理；`npm ci` 可重建 `node_modules`。

环境文件、上传内容和数据库备份不是构建缓存，不属于常规清理范围。
