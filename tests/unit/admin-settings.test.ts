import {
  adminSettingsCatalog,
  adminSettingsFor,
  fieldsForAdminSettingsEntry,
  resolveAdminSettingsEntry
} from '../../app/config/admin-settings-catalog'
import { systemSettingsSchema } from '../../app/config/system-settings-schema'

describe('admin settings visibility', () => {
  it('编辑只能改公告，与后端 AdminSystemController 放行的一致', () => {
    expect(adminSettingsFor(false).map((entry) => entry.id)).toEqual(['announcement'])
    expect(adminSettingsFor(true)).toEqual(adminSettingsCatalog)
  })
})

describe('admin settings catalog', () => {
  it('is independent from schema ordering and preserves backend config keys', () => {
    expect(adminSettingsCatalog).toHaveLength(15)
    expect(adminSettingsCatalog.map((entry) => entry.configKey)).toEqual(expect.arrayContaining(
      systemSettingsSchema.map((section) => section.key)
    ))
  })

  it('resolves semantic and legacy config-key routes', () => {
    expect(resolveAdminSettingsEntry('site-basics')?.route).toBe('/admin/system/site-basics')
    expect(resolveAdminSettingsEntry('site_basic')?.id).toBe('site-basics')
    expect(resolveAdminSettingsEntry('mail_config')?.id).toBe('mail')
  })

  it('maps third-party login to the OAuth route and complete QQ field set', () => {
    const oauth = resolveAdminSettingsEntry('third-party-login')!

    expect(oauth.configKey).toBe('oauth_config')
    expect(oauth.route).toBe('/admin/system/third-party-login')
    expect(fieldsForAdminSettingsEntry(oauth).map((field) => field.key)).toEqual([
      'qqEnabled',
      'qqAppId',
      'qqAppKey',
      'qqRedirectUri'
    ])
  })

  it('splits announcement and maintenance fields while retaining one config key', () => {
    const announcement = resolveAdminSettingsEntry('announcement')!
    const maintenance = resolveAdminSettingsEntry('maintenance')!

    expect(announcement.configKey).toBe('announcement')
    expect(maintenance.configKey).toBe('announcement')
    expect(fieldsForAdminSettingsEntry(announcement).map((field) => field.key)).toEqual([
      'announcementEnabled',
      'announcementText',
      'announcementLevel'
    ])
    expect(fieldsForAdminSettingsEntry(maintenance).map((field) => field.key)).toEqual([
      'maintenanceMode',
      'maintenanceNotice'
    ])
  })

  it('registers the epay section with the key field marked sensitive', () => {
    const payment = resolveAdminSettingsEntry('mall-payment')!

    expect(payment.configKey).toBe('mall_payment')
    expect(payment.route).toBe('/admin/system/mall-payment')
    const fields = fieldsForAdminSettingsEntry(payment)
    expect(fields.map((field) => field.key)).toEqual(['epayEnabled', 'epayAlipayEnabled', 'epayWechatEnabled', 'rechargePresetAmounts', 'rechargeNotice', 'epayGateway', 'epayPid', 'epayMerchantPrivateKey', 'epayPlatformPublicKey'])
    // 商户密钥只写不读：与邮件密码同一套 sensitive 语义
    expect(fields.find((field) => field.key === 'epayMerchantPrivateKey')?.sensitive).toBe(true)
  })
})
