/**
 * English (en-US) locale entry. See [zh-CN.ts](./zh-CN.ts) for the split rationale.
 *
 * `admin` and `merchant` backoffice dictionaries are lazy-loaded on demand by
 * `app/i18n/loadScopedLocale.ts` instead of being bundled on public routes.
 */
import core from './en-US/core'
import layout from './en-US/layout'
import account from './en-US/account'
import content from './en-US/content'
import forum from './en-US/forum'
import seo from './en-US/seo'
import api from './en-US/api'
import storage from './en-US/storage'
import recommendation from './en-US/recommendation'
import decoration from './en-US/decoration'
import systemShop from './en-US/systemShop'
import contentPass from './en-US/contentPass'
import theme from './en-US/theme'
import documentation from './en-US/documentation'
import commerce from './en-US/commerce'

import developer from './en-US/developer'

export default {
  ...developer,
  ...core,
  ...layout,
  ...account,
  ...content,
  ...forum,
  ...seo,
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
