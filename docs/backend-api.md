# EUFrame 后端 API 文档

本文档对应当前发布分支中的 Spring Boot 后端契约，供前端开发、联调和验收使用。接口由后端服务提供，不属于 Nuxt 服务。

## 1. 预览环境联调方案

预览环境统一使用 `https://next.eqmemory.cn`。不要在前端代码中硬编码云服务器 IP 或 `:8080`，这些属于部署细节，不是稳定的 API 契约。

### 1.1 请求链路

REST 请求保持浏览器同源：

```text
浏览器 http://localhost:3000/api/**
  -> 本机 Nuxt/Nitro
  -> https://next.eqmemory.cn/api/**
  -> Nginx/FRP
  -> Spring Boot
```

WebSocket/SockJS 不经过 Nitro，直接连接预览域名：

```text
浏览器 http://localhost:3000
  -> https://next.eqmemory.cn/api/ws
  -> Nginx WebSocket 代理
  -> Spring Boot STOMP broker relay
```

这样 REST 请求可以继续使用 HttpOnly Cookie，浏览器侧代码始终请求相对路径 `/api/**`；WebSocket 则避开 Nitro 普通 HTTP 代理不处理 Upgrade 的限制。

### 1.2 服务器前置条件

预览后端必须以 `preview` Profile 启动，并允许开发者本机 Origin：

```properties
SPRING_PROFILES_ACTIVE=preview
EUFRAME_ALLOWED_ORIGINS=https://next.eqmemory.cn,http://localhost:3000,http://127.0.0.1:3000
```

若部署平台已经显式设置 `EUFRAME_ALLOWED_ORIGINS`，必须修改现有值；环境变量优先级高于 JAR 内默认值。修改后需要重启 Spring Boot。Nginx 必须分别代理 `/api/` 和支持 Upgrade 的 `/api/ws/`。

### 1.3 前端伙伴本机配置

首次拉取代码后执行：

```bash
npm ci
```

在前端项目根目录创建不提交到 Git 的 `.env`：

```properties
NUXT_API_PROXY_TARGET=https://next.eqmemory.cn
NUXT_PUBLIC_API_BASE=
NUXT_PUBLIC_WS_BASE=https://next.eqmemory.cn
NUXT_PUBLIC_SITE_URL=http://localhost:3000
```

变量说明：

- `NUXT_API_PROXY_TARGET`：仅供 Nuxt 服务端读取的 REST 上游地址，不要追加 `/api`。
- `NUXT_PUBLIC_API_BASE`：必须留空，让浏览器请求当前站点的相对路径 `/api/**`。
- `NUXT_PUBLIC_WS_BASE`：浏览器直连的 WebSocket/SockJS 上游地址，HTTPS 页面必须使用 `https://`，客户端会协商 `wss://`。
- `NUXT_PUBLIC_SITE_URL`：本机 canonical origin；使用 `127.0.0.1` 打开页面时应相应改为 `http://127.0.0.1:3000`。

启动开发服务器：

```bash
npm run dev
```

默认访问 `http://localhost:3000`。不要把真实密钥、网站账号、Swagger 密码或 JWT 写入 `.env`、源码和 Git。

### 1.4 Springdoc

预览环境通过 Nginx Basic Auth 保护 Springdoc：

- Swagger UI：`https://next.eqmemory.cn/swagger-ui/index.html`
- OpenAPI JSON：`https://next.eqmemory.cn/v3/api-docs`

Swagger Basic Auth 是文档入口账号，与 EUFrame 网站账号无关。账号和密码应通过私下渠道交付，不得写入仓库。Swagger UI 适合查询当前请求/响应模型和临时调试；本文档负责说明业务语义、鉴权约束和前端约定，两者应配合使用。

正式 `prod` Profile 默认关闭 Springdoc；不要为了联调修改正式环境策略。

### 1.5 联调前冒烟检查

启动 Nuxt 后依次检查：

```bash
curl -i http://localhost:3000/api/system/settings
curl -i "http://localhost:3000/api/content/feed?type=video&sort=latest&size=3"
curl -i -X OPTIONS -H "Origin: http://localhost:3000" -H "Access-Control-Request-Method: POST" -H "Access-Control-Request-Headers: content-type" http://localhost:3000/api/auth/login
curl -i -H "Origin: http://localhost:3000" "https://next.eqmemory.cn/api/ws/info?t=1"
```

预期结果：公开 GET、登录预检和 SockJS info 均返回 HTTP 200；预检或 SockJS 返回 403 通常表示服务器未放行本机 Origin。`GET /api/users/me` 在未登录时返回 401 或 403，前端会话初始化应将二者视为“当前没有登录态”，但其他业务接口的 403 仍表示权限不足。

## 2. 通用响应结构

除文件流和第三方登录跳转外，大多数接口返回统一结构：

```json
{
  "code": 200,
  "message": "操作成功",
  "data": {}
}
```

- `code = 200`：业务成功。
- `message`：面向调用方的结果或错误说明。
- `data`：业务数据；失败时可能为 `null`。
- HTTP 401：未登录或登录态失效。
- HTTP 403：权限不足或 Cookie 写请求缺少 CSRF 头。
- HTTP 404：资源不存在。
- HTTP 409：数据版本或幂等冲突。
- HTTP 422：参数语义不合法。
- HTTP 429：请求过于频繁。

`GET /api/content/media-assets/{assetId}/content` 返回媒体流；QQ 登录相关跳转接口返回 302，不使用上述 JSON 包装。

## 3. 分页结构

标记为 `PageResult<T>` 的接口统一返回：

```ts
export interface PageResult<T> {
  content: T[]
  totalElements: number
  totalPages: number
  number: number
  size: number
  first: boolean
  last: boolean
  empty: boolean
  numberOfElements: number
}
```

注意：请求参数 `page` 从 1 开始，而响应中的 `number` 从 0 开始。前端应通过统一分页适配器转换，不要在每个页面重复处理，也不要依赖 Spring `PageImpl` 的内部 JSON 字段。

## 4. 登录、Cookie 与 CSRF

浏览器登录成功后，后端会把长期 JWT 写入名为 `euframe_token` 的 HttpOnly Cookie。前端请求需要启用凭据：

```ts
credentials: 'include'
```

浏览器使用 Cookie 认证时，所有会改变数据的 `/api/**` 请求必须增加：

```http
X-EUFrame-CSRF: 1
```

Postman、移动端或服务端调用可使用：

```http
Authorization: Bearer <jwt>
```

Bearer 调用不要求 `X-EUFrame-CSRF`。不要把长期 JWT 放入 URL、日志、本地存储或可被 JavaScript 读取的 Cookie。新增前端域名时必须同步修改后端 CORS 和 WebSocket Origin 白名单。

权限说明：

- `公开`：无需登录。
- `用户`：需要有效登录态。
- `管理员`：需要 ADMIN 或更高权限。
- `编辑`：需要 EDITOR 或对应更高权限。
- `超级管理员`：仅 SUPER_ADMIN。

## 5. 认证与用户

| 方法 | 路径 | 权限 | 请求参数/请求体 | `data` |
| --- | --- | --- | --- | --- |
| POST | `/api/auth/register` | 公开 | `RegisterRequest` JSON | `LoginResponse`，同时设置登录 Cookie |
| POST | `/api/auth/login` | 公开 | 登录 JSON | `LoginResponse`，同时设置登录 Cookie |
| POST | `/api/auth/logout` | 用户 | 无 | `null`，撤销会话并清除 Cookie |
| POST | `/api/auth/ws-ticket` | 用户 | 无 | `{ ticket: string }` |
| GET | `/api/auth/qq/start` | 公开 | 可选 `returnTo` | 302 跳转至 QQ |
| GET | `/api/auth/qq/callback` | 公开 | `code`、`state` | 302 跳转，成功时设置 Cookie |
| POST | `/api/auth/qq/bind` | 公开 | `QqBindRequest` JSON | `LoginResponse`，同时设置 Cookie |
| GET | `/api/users/me` | 用户 | 无 | `UserProfileResponse` |
| POST | `/api/users/me/update` | 用户 | `UserUpdateDTO` JSON | `UserProfileResponse` |
| GET | `/api/users/{id}` | 公开 | 用户 ID | `UserProfileResponse` |
| GET | `/api/users/{id}/followers` | 公开 | `page=1`、`size=20`，size 最大 100 | `PageResult<UserProfileResponse>` |
| GET | `/api/users/{id}/following` | 公开 | `page=1`、`size=20`，size 最大 100 | `PageResult<UserProfileResponse>` |
| POST | `/api/users/{id}/follow` | 用户 | 用户 ID | `{ followed: boolean }` |
| GET | `/api/users/me/wallet/history` | 用户 | `type=BALANCE\|POINTS`、`page=1`、`size=20` | `PageResult<WalletEntryDTO>` |
| GET | `/api/growth/signin/calendar` | 用户 | 日历查询参数 | `SignInCalendarVO` |
| POST | `/api/growth/signin` | 用户 | 无 | `SignInResultVO` |
| GET | `/api/growth/stats` | 用户 | 无 | `UserGrowthStatsVO` |
| GET | `/api/growth/levels` | 公开 | 无 | `GrowthRuleDTO.Level[]` |

公开用户资料会主动隐藏邮箱、电话、钱包等敏感字段。前端不得通过展示字段自行推断权限。

## 6. 内容、媒体与搜索

| 方法 | 路径 | 权限 | 请求参数/请求体 | `data` |
| --- | --- | --- | --- | --- |
| GET | `/api/content/feed` | 公开 | `type`、`sort`、`cursor`、`size` | `ContentFeedView.Page` |
| GET | `/api/content/articles/{articleId}` | 公开 | 文章 ID | `ContentArticleDetailView` |
| GET | `/api/content/articles/{articleId}/edit` | 用户 | 文章 ID | 可编辑详情；后端校验作者权限 |
| POST | `/api/content/articles` | 用户 | 创建文章 JSON；支持幂等键 | `{ articleId, version, replayed }` |
| PUT | `/api/content/articles/{articleId}` | 用户 | 更新 JSON 和预期版本 | `UpdatedArticle` |
| GET | `/api/content/authors/{authorId}/articles` | 公开 | `page`、`size`、筛选条件 | `PageResult<ContentSearchView.Item>` |
| GET | `/api/collections/users/{ownerId}/articles` | 公开 | `page`、`size`、筛选条件 | `PageResult<ContentSearchView.Item>` |
| POST | `/api/content/media-upload-sessions` | 用户 | 上传会话 JSON | `UploadSession` |
| PUT | `/api/content/media-upload-sessions/{sessionId}/content` | 用户 | 二进制正文及会话要求的请求头 | `CompletedUpload` |
| GET | `/api/content/media-assets/{assetId}/content` | 公开 | 资源 ID，支持 Range | 媒体文件流 |
| POST | `/api/file/upload` | 用户 | `multipart/form-data`，字段名 `file` | 上传后的 URL 字符串 |
| GET | `/api/search/suggest` | 公开 | `keyword`，最长 100 | `string[]` |
| GET | `/api/search/overview` | 公开 | `keyword`，最长 100 | `SearchResponse` |
| GET | `/api/search/result` | 公开 | `keyword`、内容类型、分页条件 | 搜索结果 |

内容所属媒体优先使用上传会话接口。`POST /api/file/upload` 是通用文件上传，不应替代内容媒体上传流程。文章更新返回 409 时表示版本冲突，前端必须重新拉取数据并提示用户，不能静默覆盖。

### 6.1 文章信息流

分区列表、首页信息流和推荐内容统一请求：

```http
GET /api/content/feed?type=video&sort=latest&size=20
```

- `type` 可省略；支持 `video`、`music`、`literature`、`gallery`、`game`，大小写不敏感。
- `sort` 支持 `latest` 和 `popular`，默认 `latest`。
- `size` 建议范围为 1-50，默认 20。
- `cursor` 仅在加载下一页时传入，值必须原样使用上一次响应的 `nextCursor`，不得自行构造。

```ts
interface ContentFeedPage {
  items: Array<{
    id: string
    authorId: string
    type: 'VIDEO' | 'MUSIC' | 'LITERATURE' | 'GALLERY' | 'GAME'
    title: string
    summary: string
    cover: { id: string, url: string, width: number | null, height: number | null } | null
    author: { id: string, displayName: string, avatarUrl: string } | null
    stats: { views: number, likes: number, comments: number, favorites: number }
    publishedAt: string
    tags: string[]
    preview: Record<string, unknown>
  }>
  nextCursor: string | null
  hasMore: boolean
  size: number
}
```

前端页面应使用现有 `useContentFeed()`，不要重新实现分页、竞态取消和缓存逻辑。

### 6.2 单篇文章详情

```http
GET /api/content/articles/{articleId}
```

公开详情包含通用字段 `title`、`summary`、`bodyHtml`、`cover`、`author`、`stats`、`tags`，以及随文章类型变化的 `content`：

- `VIDEO`：`episodes`、视频源、海报和字幕；
- `MUSIC`：专辑信息、`tracks`、音频源、封面和歌词；
- `LITERATURE`：字数和预计阅读时长；
- `GALLERY`：布局方式和图片列表；
- `GAME`：开发者、引擎、发布日期和安装包。

普通详情页使用现有 `fetchContentArticle()` 或对应详情 composable。`GET /api/content/articles/{articleId}/edit` 只供已登录作者进入编辑器使用，不能作为公开详情接口。

## 7. 点赞、评论、收藏与消息

| 方法 | 路径 | 权限 | 请求参数/请求体 | `data` |
| --- | --- | --- | --- | --- |
| GET | `/api/interaction/articles/{articleId}/status` | 公开 | 文章 ID | `ArticleStatus` |
| PUT | `/api/interaction/articles/{articleId}/reactions/like` | 用户 | 文章 ID | `boolean` |
| DELETE | `/api/interaction/articles/{articleId}/reactions/like` | 用户 | 文章 ID | `boolean` |
| GET | `/api/interaction/articles/{articleId}/comments` | 公开 | 文章 ID、分页参数 | `CommentPage` |
| POST | `/api/interaction/articles/{articleId}/comments` | 用户 | 评论 JSON | `CommentView` |
| PUT | `/api/interaction/articles/{articleId}/comments/{commentId}/reactions/like` | 用户 | 文章 ID、评论 ID | `boolean` |
| DELETE | `/api/interaction/articles/{articleId}/comments/{commentId}/reactions/like` | 用户 | 文章 ID、评论 ID | `boolean` |
| GET | `/api/interaction/users/{userId}/comments` | 公开 | 用户 ID、分页参数 | `UserCommentPage` |
| GET | `/api/collections/articles/{articleId}/status` | 用户 | 文章 ID | 收藏状态 |
| PUT | `/api/collections/default/articles/{articleId}` | 用户 | 文章 ID | `boolean` |
| DELETE | `/api/collections/default/articles/{articleId}` | 用户 | 文章 ID | `boolean` |
| GET | `/api/messages/conversations` | 用户 | 无 | `ConversationDTO[]` |
| GET | `/api/messages/unread-total` | 用户 | 无 | 未读数量 Map |
| GET | `/api/messages/history` | 用户 | 对话用户 ID、分页参数 | `MessageHistoryPageDTO` |
| POST | `/api/messages/conversations/{otherUserId}/read` | 用户 | 对方用户 ID | 已更新数量 Map |
| GET | `/api/content/video-episodes/{episodeId}/danmaku` | 公开 | 视频分集 ID | `VideoEpisodeDanmakuView[]` |
| GET | `/api/content/video-episodes/{episodeId}/watching` | 公开 | 视频分集 ID | `{ watching: number }` |

## 8. 主题与系统设置

| 方法 | 路径 | 权限 | 请求参数/请求体 | `data` |
| --- | --- | --- | --- | --- |
| POST | `/api/themes/save` | 用户 | `ThemeVo` JSON | `null` |
| GET | `/api/themes/my` | 用户 | 无 | `ThemeVo[]` |
| GET | `/api/themes/market` | 公开 | 无 | `ThemeVo[]` |
| GET | `/api/themes/{id}` | 公开 | 主题 ID | `ThemeVo` |
| DELETE | `/api/themes/{id}` | 用户 | 主题 ID | `null` |
| GET | `/api/system/settings` | 公开 | 无 | 系统设置 Map |

## 9. 后台管理

前端可以根据用户角色隐藏无权限菜单，但最终授权必须以后端为准，不能把前端菜单隐藏当作安全控制。

| 方法 | 路径 | 权限 | `data` |
| --- | --- | --- | --- |
| GET | `/api/admin/dashboard/stats` | 管理员 | `DashboardStats` |
| GET | `/api/admin/users` | 管理员 | `PageResult<AdminUserView>` |
| GET | `/api/admin/users/{id}` | 管理员 | `AdminUserView` |
| POST | `/api/admin/users/{id}/update` | 管理员 | 状态字符串 |
| POST | `/api/admin/users/{id}/wallet` | 超级管理员 | 状态字符串 |
| GET | `/api/admin/content/list` | 编辑 | `PageResult<ContentAdministrationView.Item>` |
| GET | `/api/admin/content/pending` | 编辑 | `PageResult<ContentAdministrationView.Item>` |
| POST | `/api/admin/content/{id}/review` | 编辑 | 状态字符串 |
| GET | `/api/admin/growth/levels` | 管理员 | `GrowthRuleDTO.Level[]` |
| POST | `/api/admin/growth/levels` | 管理员 | `null` |
| DELETE | `/api/admin/growth/levels/{id}` | 管理员 | `null` |
| GET | `/api/admin/growth/tasks` | 管理员 | `GrowthRuleDTO.Task[]` |
| POST | `/api/admin/growth/tasks` | 管理员 | `null` |
| DELETE | `/api/admin/growth/tasks/{id}` | 管理员 | `null` |
| GET | `/api/admin/growth/signin` | 管理员 | `GrowthRuleDTO.SignIn[]` |
| POST | `/api/admin/growth/signin` | 管理员 | `null` |
| POST | `/api/admin/growth/users/{userId}/adjust` | 超级管理员 | `null` |
| GET | `/api/admin/system/configs` | 超级管理员 | `SysConfigDTO.View[]` |
| GET | `/api/admin/system/config/{key}` | 超级管理员 | `SysConfigDTO.View` |
| POST | `/api/admin/system/config` | 超级管理员 | `null` |

## 10. WebSocket 与 STOMP

连接端点为 `/ws`，SockJS 兼容端点为 `/api/ws`。浏览器应先调用 `POST /api/auth/ws-ticket` 获取短期票据，然后在 STOMP CONNECT 原生请求头中传递：

```http
Authorization: Bearer <ticket>
```

禁止把长期 JWT 放在 WebSocket URL 查询参数中。

- 客户端发送目标前缀：`/app`
- 用户私有订阅前缀：`/user`
- 视频弹幕主题：`/topic/video-episode.{episodeId}`
- 视频观看人数主题：`/topic/video-episode.stats.{episodeId}`

服务端会校验 CONNECT、SUBSCRIBE 和 SEND。连接断开后，客户端必须重新连接并恢复订阅；私信队列是会话级临时队列，不能假设断线后仍保留。

## 11. 前端联调规范

1. 只维护一个基础 HTTP 客户端，集中处理 API 基地址、Cookie、CSRF、业务错误和 HTTP 错误。
2. API DTO 与页面展示状态分离，不直接修改被多个组件或 Store 共享的响应对象。
3. 所有分页接口统一通过分页适配器转换，明确请求页码和响应页码的基数差异。
4. 更新文章时携带当前版本号，并显式处理 HTTP 409。
5. REST 继续请求相对路径 `/api/**`；新增后端顶级路径时同步补充 `nuxt.config.ts` 中的 Nitro `routeRules` 白名单。
6. API 地址、站点地址和 WebSocket 地址全部放入 Nuxt 运行时配置，不写死预览服务器 IP。
7. WebSocket 使用 `runtimeConfig.public.wsBase` 直连，不复用 REST `apiBase`，也不把长期 JWT 放入 URL。
8. 页面不得通过隐藏按钮代替后端鉴权；401、403、409、422、429 应有统一交互。

交接前至少完成以下验收：

1. 未登录访问首页、视频、音乐、图库以及一个内容详情页，数据和媒体正常加载，控制台没有 CORS、CSP 或 404 错误。
2. 使用专用测试账号登录，刷新页面后 `GET /api/users/me` 仍能恢复登录态。
3. 完成一次需要 Cookie 与 `X-EUFrame-CSRF: 1` 的写请求，确认不是 401/403。
4. 调用 `POST /api/auth/ws-ticket`，建立 STOMP/SockJS 连接并收到视频观看人数或其他订阅消息。
5. 退出登录后确认 Cookie 被清理，受保护接口恢复为未登录状态。
6. 在 Swagger UI 核对本次使用接口的请求模型和响应模型，不以猜测字段代替契约。
