/**
 * 简体中文 locale 主文件：把按职责拆分的子模块合并成完整 messages 对象。
 *
 * 拆分维度：
 * - core    基础壳层（app / common / auth / footer）
 * - layout  全局 UI（nav / topbar / userMenu / messages / search / checkIn）
 * - account 用户中心 + 公开主页（account / userHome）
 * - content 业务页面（home / pages / video）
 * - merchant 商户平台（merchant.* 全 namespace）
 * - admin   管理后台（admin.* 全 namespace）
 * - recommendation 推荐的用户侧（首页兴趣引导与「不感兴趣」、推荐设置页及其内页）
 * - decoration 系统商城（装扮）：商城、购买、我的装扮；后台目录在 admin.decorations
 * - theme   用户自己做的主题：编辑器、用户中心的「主题」页、预设
 *
 * 加文案时只需改一个子模块；加新顶层 namespace 时再考虑扩 spread。
 * 与 [en-US](../en-US.ts) 主文件结构镜像，新增 namespace 必须两边同步。
 */
import core from './zh-CN/core'
import layout from './zh-CN/layout'
import account from './zh-CN/account'
import content from './zh-CN/content'
import forum from './zh-CN/forum'
import seo from './zh-CN/seo'
import merchant from './zh-CN/merchant'
import admin from './zh-CN/admin'
import api from './zh-CN/api'
import storage from './zh-CN/storage'
import recommendation from './zh-CN/recommendation'
import decoration from './zh-CN/decoration'
import systemShop from './zh-CN/system-shop'
import contentPass from './zh-CN/content-pass'
import theme from './zh-CN/theme'
import documentation from './zh-CN/documentation'

export default {
  ...core,
  ...layout,
  ...account,
  ...content,
  ...forum,
  ...seo,
  ...merchant,
  ...admin,
  ...api,
  ...storage,
  ...recommendation,
  ...decoration,
  ...systemShop,
  ...contentPass,
  ...theme,
  ...documentation
}
