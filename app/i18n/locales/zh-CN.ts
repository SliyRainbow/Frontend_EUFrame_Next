/**
 * 组合各业务域的简体中文文案，顶层命名空间与 en-US 保持一致。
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
import systemShop from './zh-CN/systemShop'
import contentPass from './zh-CN/contentPass'
import theme from './zh-CN/theme'
import documentation from './zh-CN/documentation'
import commerce from './zh-CN/commerce'

import developer from './zh-CN/developer'

export default {
  ...developer,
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
  ...documentation,
  ...commerce
}
