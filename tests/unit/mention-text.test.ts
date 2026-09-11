import { describe, expect, it } from 'vitest'
import { claimMentions } from '../../app/utils/mention-tokens'
import { splitSmileyText } from '../../app/utils/smilies'

/**
 * 纯文本里的 @ 提及定位。正文只有给人看的 "@昵称"，谁被 @ 了由权威名单决定
 * （服务端返回或本地点选），**不做扫描反查**——老库昵称含空格和中文，反查既有歧义又匹配不到人。
 */
describe('claimMentions', () => {
  it('claims each mention at its own occurrence, ordered by position', () => {
    const claims = claimMentions('@A 和 @B 都看下', [
      { id: '2', label: 'B' },
      { id: '1', label: 'A' }
    ])
    expect(claims.map(claim => claim.id)).toEqual(['1', '2'])
    expect(claims[0]).toMatchObject({ start: 0, end: 2, label: 'A' })
  })

  it('handles display names containing spaces', () => {
    const claims = claimMentions('@Kraver Solans 看看', [{ id: '7', label: 'Kraver Solans' }])
    expect(claims).toHaveLength(1)
    expect(claims[0]?.end).toBe('@Kraver Solans'.length)
  })

  it('drops mentions whose text is gone and never overlaps two claims', () => {
    expect(claimMentions('算了', [{ id: '1', label: '圣刃' }])).toEqual([])
    const duplicates = claimMentions('@重名 @重名', [
      { id: '1', label: '重名' },
      { id: '2', label: '重名' }
    ])
    expect(duplicates.map(claim => claim.start)).toEqual([0, 4])
  })

  it('ignores non-numeric ids to match the backend whitelist', () => {
    expect(claimMentions('@x', [{ id: 'not-a-number', label: 'x' }])).toEqual([])
  })
})

describe('splitSmileyText with mentions', () => {
  it('keeps the plain smiley behaviour when no mentions are supplied', () => {
    expect(splitSmileyText('你好')).toEqual([{ type: 'text', text: '你好' }])
  })

  it('splits a mention into its own linkable segment', () => {
    const segments = splitSmileyText('@圣刃 在吗', [{ id: '42', label: '圣刃' }])
    expect(segments).toEqual([
      { type: 'mention', text: '@圣刃', userId: '42' },
      { type: 'text', text: ' 在吗' }
    ])
  })

  it('still renders smilies in the text around a mention', () => {
    const segments = splitSmileyText('@圣刃 [g=经典/keai.gif] 收到', [{ id: '42', label: '圣刃' }])
    expect(segments.map(segment => segment.type)).toEqual(['mention', 'text', 'smiley', 'text'])
    expect(segments.at(-1)?.text).toBe(' 收到')
  })

  it('leaves unmatched "@名字" as ordinary text', () => {
    // 没有名单支撑的 @ 只是普通文字，绝不猜用户
    const segments = splitSmileyText('@某个路人 你好', [])
    expect(segments).toEqual([{ type: 'text', text: '@某个路人 你好' }])
  })
})
