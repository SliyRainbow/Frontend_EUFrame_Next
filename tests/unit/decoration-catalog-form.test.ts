/**
 * 后台装扮表单：与后端同口径地早一步拦下不合规的输入，并把表单变成干净的草稿——
 * 与种类无关的外观字段不发、颜色统一小写、永久的时长为 null。
 */
import {
  catalogDraftOf,
  catalogFormOf,
  catalogFormProblem,
  emptyCatalogForm,
  type CatalogForm
} from '../../app/features/decoration/model/catalog-form'

function form(overrides: Partial<CatalogForm> = {}): CatalogForm {
  return { ...emptyCatalogForm(), name: '樱花', pricePoints: '500', ...overrides }
}

describe('decoration catalog form', () => {
  it('asks for what each kind needs', () => {
    expect(catalogFormProblem('AVATAR_FRAME', form())).toBe('image')
    expect(catalogFormProblem('AVATAR_FRAME', form({ imageUrl: '/api/uploads/frames/a.png' }))).toBeNull()
    expect(catalogFormProblem('USER_TITLE', form())).toBe('title')
    expect(catalogFormProblem('USER_TITLE', form({ titleText: '一'.repeat(13) }))).toBe('title')
    expect(catalogFormProblem('USER_TITLE', form({ titleText: '元老', color: 'red' }))).toBe('color')
    expect(catalogFormProblem('USER_TITLE', form({ titleText: '元老', color: '#C27C00' }))).toBeNull()
    // 头像框用不到颜色，填错了也不挡保存
    expect(catalogFormProblem('AVATAR_FRAME', form({ imageUrl: '/api/uploads/frames/a.png', color: 'red' }))).toBeNull()
  })

  it('checks names, prices, duration and order like the backend', () => {
    const title = (overrides: Partial<CatalogForm>) =>
      catalogFormProblem('USER_TITLE', form({ titleText: '元老', color: '#c27c00', ...overrides }))
    expect(title({ name: ' ' })).toBe('name')
    expect(title({ name: '名'.repeat(41) })).toBe('name')
    expect(title({ pricePoints: '', priceAmount: '' })).toBe('priceRequired')
    expect(title({ pricePoints: '0' })).toBe('pricePoints')
    expect(title({ pricePoints: '1.5' })).toBe('pricePoints')
    expect(title({ pricePoints: '10000001' })).toBe('pricePoints')
    expect(title({ pricePoints: '', priceAmount: '0' })).toBe('priceAmount')
    expect(title({ pricePoints: '', priceAmount: '6.005' })).toBe('priceAmount')
    expect(title({ pricePoints: '', priceAmount: '100000.01' })).toBe('priceAmount')
    expect(title({ pricePoints: '', priceAmount: '100000' })).toBeNull()
    expect(title({ durationDays: '0' })).toBe('duration')
    expect(title({ durationDays: '3651' })).toBe('duration')
    expect(title({ permanent: true, durationDays: '' })).toBeNull()
    expect(title({ sortOrder: '-1' })).toBe('sortOrder')
  })

  it('turns the form into a draft with only the fields of its kind', () => {
    const draft = catalogDraftOf('USER_TITLE', form({
      name: ' 元老 ', description: '  ', imageUrl: '/api/uploads/x.png', titleText: ' 元老 ', color: '#C27C00',
      pricePoints: '500', priceAmount: ' 6.00 ', permanent: true, listed: true, sortOrder: '3'
    }))

    expect(draft).toEqual({
      name: '元老', description: null, imageUrl: null, titleText: '元老', color: '#c27c00',
      pricePoints: 500, priceAmount: '6.00', durationDays: null, listed: true, sortOrder: 3
    })
    expect(catalogDraftOf('AVATAR_FRAME', form({ imageUrl: '/api/uploads/x.png', durationDays: '30' })))
      .toMatchObject({ imageUrl: '/api/uploads/x.png', color: null, titleText: null, durationDays: 30 })
  })

  it('fills the form back from a saved item', () => {
    const filled = catalogFormOf({
      id: '9', kind: 'USER_TITLE', name: '元老', description: null, imageUrl: null, titleText: '元老', color: '#c27c00',
      pricePoints: null, priceAmount: '6.00', durationDays: null, listed: true, sortOrder: 2
    })
    expect(filled).toMatchObject({ name: '元老', titleText: '元老', color: '#c27c00', pricePoints: '', priceAmount: '6.00', permanent: true, sortOrder: '2' })
    expect(catalogFormProblem('USER_TITLE', filled)).toBeNull()
  })
})
