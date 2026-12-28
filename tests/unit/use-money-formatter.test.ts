import { beforeEach, describe, expect, it } from 'vitest'
import { resetNuxtImportMocks, useI18n } from '#imports'
import { useMoneyFormatter } from '../../app/composables/commerce/useMoneyFormatter'

describe('useMoneyFormatter', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
  })

  it('formats money amounts using admin.commerce.money by default', () => {
    const { t } = useI18n()
    const money = useMoneyFormatter()

    expect(money('39.9')).toBe(t('admin.commerce.money', { amount: '39.90' }))
    expect(money('0')).toBe(t('admin.commerce.money', { amount: '0.00' }))
    expect(money('-12.5')).toBe(t('admin.commerce.money', { amount: '-12.50' }))
    expect(money(null)).toBe(t('admin.commerce.money', { amount: '—' }))
    expect(money(undefined)).toBe(t('admin.commerce.money', { amount: '—' }))
    expect(money('0.001')).toBe(t('admin.commerce.money', { amount: '—' }))
  })

  it('supports formatting with the storefront checkout message key', () => {
    const { t } = useI18n()
    const money = useMoneyFormatter('pages.market.card.money')

    expect(money('128')).toBe(t('pages.market.card.money', { amount: '128.00' }))
    expect(money('00035.5000')).toBe(t('pages.market.card.money', { amount: '35.50' }))
  })
})
