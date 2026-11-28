import { compareAmounts, formatMoneyAmount, isZeroAmount } from '../../../utils/amount'

export interface RechargeDisplaySettings {
  presetAmounts: string[]
  notice: string
}

export function isRechargeAmount(value: string): boolean {
  return /^\d{1,5}(?:\.\d{1,2})?$/.test(value) && !isZeroAmount(value) && compareAmounts(value, '50000') !== 1
}

/** The editor accepts local punctuation. The API carries ordered decimal strings. */
export function parseRechargePresets(text: string): string[] | null {
  const entries = text.trim().split(/[\s,，、]+/u).filter(Boolean)
  if (entries.length > 12 || !entries.every(isRechargeAmount)) return null
  return new Set(entries.map(formatMoneyAmount)).size === entries.length ? entries : null
}
