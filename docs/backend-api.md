# EUFrame backend API handoff

This document describes the backend contract in the release branch. It is the
source-of-truth handoff reference for frontend development. The API is served
by the Spring Boot application, not by Nuxt.

## Test environment

Use the preview API base only after the deployment reverse proxy has confirmed
its public port and HTTPS host:

```text
http://115.231.176.218
```

Do not hard-code `:8080` in the frontend. Port 8080 is the Spring process port
and is commonly hidden behind a reverse proxy. Configure the base URL through
Nuxt runtime config, for example `NUXT_PUBLIC_API_BASE`.

The current preview deployment does not expose `/v3/api-docs`. This Markdown
document is therefore derived from the backend source. A local developer can
also enable Springdoc and inspect `/swagger-ui/index.html` and `/v3/api-docs`.
API docs must not be exposed publicly in production unless access is restricted.

## Common contract

Most JSON endpoints return this envelope:

```json
{
  "code": 200,
  "message": "success",
  "data": {}
}
```

Treat `code === 200` as success. For failures, `data` can be `null`; display
`message` rather than assuming an HTTP error body shape. HTTP 401, 403, 404,
409, 422, and 429 are also meaningful and must be handled by the request layer.
`GET /api/content/media-assets/{assetId}/content` and QQ redirect endpoints are
HTTP responses rather than `Result` envelopes.

All timestamps are serialized by Spring/Jackson. Preserve the received value
and format it in the UI; do not infer a timezone from a string without an
offset.

### Pagination

All endpoints documented as `PageResult<T>` return:

```ts
export interface PageResult<T> {
  content: T[]
  totalElements: number
  totalPages: number
  number: number       // zero-based current page index
  size: number
  first: boolean
  last: boolean
  empty: boolean
  numberOfElements: number
}
```

Request `page` values are normally one-based (`page=1` is the first page), but
the returned `number` is the Spring-compatible zero-based index. Do not use
Spring's undocumented `PageImpl` JSON fields; this stable shape is intentional.

### Authentication and CSRF

Browser login writes the long-lived JWT to the `euframe_token` HttpOnly cookie.
Use `credentials: 'include'` for browser requests. The token is intentionally
not available to JavaScript.

For every state-changing `/api/**` request made with cookie authentication,
include this header:

```http
X-EUFrame-CSRF: 1
```

For Postman, mobile, or server-to-server callers, use:

```http
Authorization: Bearer <jwt>
```

Bearer callers are exempt from the cookie CSRF header. Do not send both forms
of credentials unless the caller has a concrete reason. CORS origins are
server-side allow-listed; a new frontend domain requires deployment
configuration, not a client-side workaround.

Legend: `Public` does not require login; `User` requires an authenticated user;
`Admin`, `Editor`, and `Super admin` require the corresponding role.

## Authentication and users

| Method | Path | Access | Inputs | `data` |
| --- | --- | --- | --- | --- |
| POST | `/api/auth/register` | Public | `RegisterRequest` JSON | `LoginResponse` and auth cookie |
| POST | `/api/auth/login` | Public | login JSON | `LoginResponse` and auth cookie |
| POST | `/api/auth/logout` | User | none | `null`; clears/revokes cookie session |
| POST | `/api/auth/ws-ticket` | User | none | `{ ticket: string }` |
| GET | `/api/auth/qq/start` | Public | optional `returnTo` | HTTP redirect to QQ |
| GET | `/api/auth/qq/callback` | Public | `code`, `state` | HTTP redirect; may set auth cookie |
| POST | `/api/auth/qq/bind` | Public | `QqBindRequest` JSON | `LoginResponse` and auth cookie |
| GET | `/api/users/me` | User | none | `UserProfileResponse` |
| POST | `/api/users/me/update` | User | `UserUpdateDTO` JSON | `UserProfileResponse` |
| GET | `/api/users/{id}` | Public | user id | `UserProfileResponse` |
| GET | `/api/users/{id}/followers` | Public | `page=1`, `size=20` (1-100) | `PageResult<UserProfileResponse>` |
| GET | `/api/users/{id}/following` | Public | `page=1`, `size=20` (1-100) | `PageResult<UserProfileResponse>` |
| POST | `/api/users/{id}/follow` | User | user id | `{ followed: boolean }` |
| GET | `/api/users/me/wallet/history` | User | `type=BALANCE|POINTS`, `page=1`, `size=20` | `PageResult<WalletEntryDTO>` |
| GET | `/api/growth/signin/calendar` | User | optional calendar parameters | `SignInCalendarVO` |
| POST | `/api/growth/signin` | User | none | `SignInResultVO` |
| GET | `/api/growth/stats` | User | none | `UserGrowthStatsVO` |
| GET | `/api/growth/levels` | Public | none | `GrowthRuleDTO.Level[]` |

`UserProfileResponse` intentionally omits sensitive account fields for public
profiles. Do not reconstruct permissions from its presentation fields.

## Content, media, and discovery

| Method | Path | Access | Inputs | `data` |
| --- | --- | --- | --- | --- |
| GET | `/api/content/feed` | Public | feed filters, cursor/page parameters | `ContentFeedView.Page` |
| GET | `/api/content/articles/{articleId}` | Public | article id | `ContentArticleDetailView` |
| GET | `/api/content/articles/{articleId}/edit` | User | article id | editable `ContentArticleDetailView` (owner access enforced) |
| POST | `/api/content/articles` | User | `CreateContentArticleUseCase` request JSON; idempotency header when supplied | `{ articleId, version, replayed }` |
| PUT | `/api/content/articles/{articleId}` | User | update JSON and expected version | `UpdatedArticle` |
| GET | `/api/content/authors/{authorId}/articles` | Public | `page`, `size`, optional filters | `PageResult<ContentSearchView.Item>` |
| GET | `/api/collections/users/{ownerId}/articles` | Public | `page`, `size`, optional filters | `PageResult<ContentSearchView.Item>` |
| POST | `/api/content/media-upload-sessions` | User | upload-session request JSON | `UploadSession` |
| PUT | `/api/content/media-upload-sessions/{sessionId}/content` | User | binary request body; upload headers from session | `CompletedUpload` |
| GET | `/api/content/media-assets/{assetId}/content` | Public | asset id; supports Range | streamed media response |
| POST | `/api/file/upload` | User | `multipart/form-data`, field `file` | uploaded URL string |
| GET | `/api/search/suggest` | Public | `keyword` (max 100) | `string[]` |
| GET | `/api/search/overview` | Public | `keyword` (max 100) | `SearchResponse` |
| GET | `/api/search/result` | Public | `keyword`, content filters and paging | search result payload |

Use the media upload session API for content-owned media. `POST /api/file/upload`
is a generic authenticated upload endpoint and should not be substituted for a
resumable/session workflow. Treat 409 on article writes as a version conflict:
refresh the edit model, show the user a conflict state, and never silently
overwrite a newer revision.

## Interactions, collections, and messages

| Method | Path | Access | Inputs | `data` |
| --- | --- | --- | --- | --- |
| GET | `/api/interaction/articles/{articleId}/status` | Public | article id | `ArticleStatus` |
| PUT | `/api/interaction/articles/{articleId}/reactions/like` | User | article id | `boolean` |
| DELETE | `/api/interaction/articles/{articleId}/reactions/like` | User | article id | `boolean` |
| GET | `/api/interaction/articles/{articleId}/comments` | Public | article id, page parameters | `CommentPage` |
| POST | `/api/interaction/articles/{articleId}/comments` | User | comment JSON | `CommentView` |
| PUT | `/api/interaction/articles/{articleId}/comments/{commentId}/reactions/like` | User | ids | `boolean` |
| DELETE | `/api/interaction/articles/{articleId}/comments/{commentId}/reactions/like` | User | ids | `boolean` |
| GET | `/api/interaction/users/{userId}/comments` | Public | user id, page parameters | `UserCommentPage` |
| GET | `/api/collections/articles/{articleId}/status` | User | article id | collection `Status` |
| PUT | `/api/collections/default/articles/{articleId}` | User | article id | `boolean` |
| DELETE | `/api/collections/default/articles/{articleId}` | User | article id | `boolean` |
| GET | `/api/messages/conversations` | User | none | `ConversationDTO[]` |
| GET | `/api/messages/unread-total` | User | none | unread-count map |
| GET | `/api/messages/history` | User | conversation user id and paging | `MessageHistoryPageDTO` |
| POST | `/api/messages/conversations/{otherUserId}/read` | User | user id | changed-count map |
| GET | `/api/content/video-episodes/{episodeId}/danmaku` | Public | episode id | `VideoEpisodeDanmakuView[]` |
| GET | `/api/content/video-episodes/{episodeId}/watching` | Public | episode id | `{ watching: number }` |

## Themes and system settings

| Method | Path | Access | Inputs | `data` |
| --- | --- | --- | --- | --- |
| POST | `/api/themes/save` | User | `ThemeVo` JSON | `null` |
| GET | `/api/themes/my` | User | none | `ThemeVo[]` |
| GET | `/api/themes/market` | Public | none | `ThemeVo[]` |
| GET | `/api/themes/{id}` | Public | theme id | `ThemeVo` |
| DELETE | `/api/themes/{id}` | User | theme id | `null` |
| GET | `/api/system/settings` | Public | none | settings map |

## Administration

The frontend must hide administration UI based on the authenticated user's
roles, but the server remains the authority. Never rely on client-side hiding
as authorization.

| Method | Path | Required role | `data` |
| --- | --- | --- | --- |
| GET | `/api/admin/dashboard/stats` | Admin | `DashboardStats` |
| GET | `/api/admin/users` | Admin | `PageResult<AdminUserView>` |
| GET | `/api/admin/users/{id}` | Admin | `AdminUserView` |
| POST | `/api/admin/users/{id}/update` | Admin | status string |
| POST | `/api/admin/users/{id}/wallet` | Super admin | status string |
| GET | `/api/admin/content/list` | Editor | `PageResult<ContentAdministrationView.Item>` |
| GET | `/api/admin/content/pending` | Editor | `PageResult<ContentAdministrationView.Item>` |
| POST | `/api/admin/content/{id}/review` | Editor | status string |
| GET | `/api/admin/growth/levels` | Admin | `GrowthRuleDTO.Level[]` |
| POST | `/api/admin/growth/levels` | Admin | `null` |
| DELETE | `/api/admin/growth/levels/{id}` | Admin | `null` |
| GET | `/api/admin/growth/tasks` | Admin | `GrowthRuleDTO.Task[]` |
| POST | `/api/admin/growth/tasks` | Admin | `null` |
| DELETE | `/api/admin/growth/tasks/{id}` | Admin | `null` |
| GET | `/api/admin/growth/signin` | Admin | `GrowthRuleDTO.SignIn[]` |
| POST | `/api/admin/growth/signin` | Admin | `null` |
| POST | `/api/admin/growth/users/{userId}/adjust` | Super admin | `null` |
| GET | `/api/admin/system/configs` | Super admin | `SysConfigDTO.View[]` |
| GET | `/api/admin/system/config/{key}` | Super admin | `SysConfigDTO.View` |
| POST | `/api/admin/system/config` | Super admin | `null` |

## WebSocket/STOMP

Connect to `/ws` (or SockJS fallback `/api/ws`). Before connecting, call
`POST /api/auth/ws-ticket` as the logged-in browser user. Pass the returned
short-lived ticket in the STOMP CONNECT native header
`Authorization: Bearer <ticket>`; never place the long-lived cookie JWT in a
query string.

Client send destinations begin with `/app`. Topic subscriptions use the video
episode topic form `/topic/video-episode.{episodeId}` or
`/topic/video-episode.stats.{episodeId}`. The server authorizes every CONNECT,
SUBSCRIBE, and SEND frame. Private messages use the `/user` destination prefix.
The broker relay is RabbitMQ-compatible; reconnect and resubscribe after a
transport disconnect.

## Frontend integration checklist

1. Configure one API client with `credentials: 'include'`, error normalization,
   and the CSRF header on cookie-authenticated writes.
2. Keep API DTOs separate from page view-state types. Do not mutate response
   objects shared by stores/components.
3. Parse `PageResult` only through one pagination helper. Request pages are
   one-based; returned `number` is zero-based.
4. Use the current article version for updates and handle 409 explicitly.
5. Keep the API base URL, public-site URL, and WebSocket URL in runtime config;
   do not embed preview IP addresses in components.
