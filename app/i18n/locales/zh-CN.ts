/**
 * 简体中文 locale 主文件：把按职责拆分的子模块合并成完整 messages 对象。
 *
 * 拆分维度：
 * - core    基础壳层（app / common / auth / footer）
 * - layout  全局 UI（nav / topbar / userMenu / messages / search / checkIn）
 * - account 用户中心 + 公开主页（account / userHome）
 * - content 业务页面（home / pages / video）
 * - admin   管理后台（admin.* 全 namespace）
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
import admin from './zh-CN/admin'

export default {
  ...core,
  ...layout,
  ...account,
  ...content,
  ...forum,
  ...seo,
  ...admin
}
