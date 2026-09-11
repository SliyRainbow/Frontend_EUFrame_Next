import { describe, expect, it } from 'vitest'
import { collapseSmilies, isKnownSmiley, smileyCode, smileyUrl, splitSmileyText } from '../../app/utils/smilies'

describe('smilies utils', () => {
  it('splits text with legacy [g=分类/文件] codes into segments', () => {
    const segments = splitSmileyText('有迪士尼那味了[g=经典/qiang.gif]收尾')
    expect(segments).toEqual([
      { type: 'text', text: '有迪士尼那味了' },
      {
        type: 'smiley',
        text: '[g=经典/qiang.gif]',
        category: '经典',
        file: 'qiang.gif',
        url: smileyUrl('经典', 'qiang.gif')
      },
      { type: 'text', text: '收尾' }
    ])
  })

  it('also accepts the legacy bare format without g= prefix', () => {
    expect(splitSmileyText('不至于[小马/colgate.png]')).toEqual([
      { type: 'text', text: '不至于' },
      {
        type: 'smiley',
        text: '[小马/colgate.png]',
        category: '小马',
        file: 'colgate.png',
        url: smileyUrl('小马', 'colgate.png')
      }
    ])
    expect(splitSmileyText('[经典/fanu.gif][经典/fanu.gif]').filter(s => s.type === 'smiley')).toHaveLength(2)
    // 普通方括号文字不在清单里，保持原文
    expect(splitSmileyText('[天气/心情]')).toEqual([{ type: 'text', text: '[天气/心情]' }])
  })

  it('resolves miscategorized references by file name across categories', () => {
    // 老数据把小马表情写在经典分类下：[经典/aj.gif] 实际文件在 小马/
    const [segment] = splitSmileyText('[经典/aj.gif]')
    expect(segment).toMatchObject({ type: 'smiley', category: '小马', file: 'aj.gif', url: smileyUrl('小马', 'aj.gif') })
  })

  it('maps lost legacy files to surviving same-character smilies', () => {
    const cases: Array<[string, string]> = [
      ['fs1.gif', 'fluttershy.png'],
      ['pp1.gif', 'pp_smile.gif'],
      ['rd1.gif', 'rdsmile.png'],
      ['ts1.gif', 'ts_peaceful.gif']
    ]
    for (const [legacy, alias] of cases) {
      const [segment] = splitSmileyText(`[g=经典/${legacy}]`)
      expect(segment, legacy).toMatchObject({ type: 'smiley', file: alias, category: '小马' })
    }
  })

  it('keeps unknown codes as plain text (whitelist)', () => {
    expect(splitSmileyText('[g=经典/not-exists.gif]')).toEqual([
      { type: 'text', text: '[g=经典/not-exists.gif]' }
    ])
    expect(splitSmileyText('[g=../../etc/passwd]')).toEqual([
      { type: 'text', text: '[g=../../etc/passwd]' }
    ])
    expect(isKnownSmiley('经典', 'qiang.gif')).toBe(true)
    expect(isKnownSmiley('经典', '../x.gif')).toBe(false)
  })

  it('handles plain text and empty input', () => {
    expect(splitSmileyText('普通文本')).toEqual([{ type: 'text', text: '普通文本' }])
    expect(splitSmileyText('')).toEqual([])
  })

  it('builds codes and URL-encodes asset paths', () => {
    expect(smileyCode('经典', 'qiang.gif')).toBe('[g=经典/qiang.gif]')
    expect(smileyUrl('经典', 'qiang.gif')).toBe('/smilies/%E7%BB%8F%E5%85%B8/qiang.gif')
  })

  it('collapses codes into a preview placeholder', () => {
    expect(collapseSmilies('好[g=经典/qiang.gif]', '[表情]')).toBe('好[表情]')
    expect(collapseSmilies('[g=经典/not-exists.gif]', '[表情]')).toBe('[g=经典/not-exists.gif]')
  })
})
