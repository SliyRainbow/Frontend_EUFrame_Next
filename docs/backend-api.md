# EUFrame 后端 API 联调文档

本文档对应当前发布分支中的 Spring Boot 后端契约，供前端开发、联调和验收使用。接口由后端服务提供，不属于 Nuxt 服务。

## 1. 联调环境

预览服务器 IP：

```text
115.231.176.218
```

不要在组件中硬编码 `:8080`。8080 通常只是 Spring Boot 进程监听端口，公网应通过反向代理域名和 HTTPS 访问。前端统一通过 Nuxt 运行时配置 `NUXT_PUBLIC_API_BASE` 设置 API 基地址。

当前预览环境没有开放 `/v3/api-docs`，本文档依据当前后端源码整理。本地开发环境可按配置访问：

- Swagger UI：`/swagger-ui/index.html`
- OpenAPI JSON：`/v3/api-docs`

生产环境不建议公开 Swagger；如需开放，应增加管理员鉴权或网络访问限制。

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
| GET | `/api/content/feed` | 公开 | 类型、排序、游标/分页参数 | `ContentFeedView.Page` |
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
5. API 地址、站点地址和 WebSocket 地址全部放入 Nuxt 运行时配置，不写死预览服务器 IP。
6. 页面不得通过隐藏按钮代替后端鉴权；401、403、409、422、429 应有统一交互。
