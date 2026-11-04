# public/ 目录文件清单

放进这个目录下的文件会原样出现在站点根路径（例如 `og-default.png` → `/og-default.png`）。

## 必备资源

### 必须补上（生产前）

#### `og-default.png` — 全站 OG / Twitter card 默认图
- **尺寸**：1200 × 630 px（Facebook/Twitter/Discord 标准）
- **格式**：PNG 或 JPG（**不能用 SVG**——大多数社交平台抓取器不解析 SVG）
- **用途**：用户分享到 IM/社交平台时，没有更具体图（比如分类页、搜索页）就用这张
- **当前状态**：**未提供**——分享时会显示 404，需要补图后才能生效
- **设计建议**：站名 logo + 副标题"下一代小马同人收录与整理平台" + 留白；避免文字过小

#### `favicon.ico`
- 已存在，无需改动

### 可选

- `apple-touch-icon.png`（180×180，iOS 添加到主屏图标）
- `manifest.json`（PWA 支持，本期未规划）

## 不要放这里的

- 业务上传的图片（用户头像、视频封面）→ 走统一上传管线，存进后台配置的存储位置，页面里用 `/api/content/media-assets/{id}/content`
- 设计稿/原型图 → 已经放在 `public/prototype/`（仅设计参考，**不在生产构建中渲染**）

## 改动 OG default 图后的发布提醒

1. 不要改文件名——`useSeo` composable 与 `nuxt.config.ts` 的 head 默认值都硬编码引用 `/og-default.png`
2. 改图后须在 Facebook Sharing Debugger / Twitter Card Validator 重新抓取，否则平台会缓存旧图（最长 30 天）
