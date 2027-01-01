import { describe, expect, it } from 'vitest'
import { cleanRoutePath } from '../../app/utils/routePath'

describe('cleanRoutePath', () => {
  it('returns plain paths unchanged', () => {
    expect(cleanRoutePath('/admin/system')).toBe('/admin/system')
    expect(cleanRoutePath('/')).toBe('/')
    expect(cleanRoutePath('')).toBe('')
  })

  it('strips query strings', () => {
    expect(cleanRoutePath('/admin/comments?scope=forum')).toBe('/admin/comments')
    expect(cleanRoutePath('/merchant/orders?status=PAID&page=2')).toBe('/merchant/orders')
  })

  it('strips hash fragments', () => {
    expect(cleanRoutePath('/merchant/settings#return-address')).toBe('/merchant/settings')
    expect(cleanRoutePath('/admin/system#smtp')).toBe('/admin/system')
  })

  it('strips from the first delimiter when both query and hash are present', () => {
    expect(cleanRoutePath('/admin/system?tab=mail#smtp')).toBe('/admin/system')
    expect(cleanRoutePath('/admin/system#smtp?tab=mail')).toBe('/admin/system')
  })

  it('returns empty string when input starts with a delimiter', () => {
    expect(cleanRoutePath('?tab=mail')).toBe('')
    expect(cleanRoutePath('#smtp')).toBe('')
  })
})
