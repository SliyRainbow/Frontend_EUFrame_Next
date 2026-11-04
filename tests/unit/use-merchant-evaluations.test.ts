/**
 * 商户后台评价列表的状态。
 *
 * 钉住：换筛选回到第一页、回复就地替换那一条且不因为离开「待回复」筛选就消失
 * （刚写完的回复一闪就没了，店主会以为没发出去）、回复中只锁那一条。
 */
import { useMerchantEvaluations } from '../../app/composables/commerce/useMerchantEvaluations'
import type { EvaluationPage } from '../../app/features/commerce/api/product-evaluation'
import type { EvaluationReplyFilter, PublicEvaluation } from '../../app/features/commerce/model/evaluation'

function evaluation(id: string, reply: PublicEvaluation['reply'] = null): PublicEvaluation {
  return {
    id,
    productId: '31',
    productTitle: '亚克力立牌',
    score: 2,
    sentiment: 'NEGATIVE',
    content: '边角有划痕',
    imageUrls: [],
    anonymous: true,
    systemDefault: false,
    author: null,
    skuName: '标准款',
    createdAt: '2026-09-20T08:00:00Z',
    reply
  }
}

function pageOf(items: PublicEvaluation[]): EvaluationPage<PublicEvaluation> {
  return { content: items, totalElements: items.length, totalPages: 3, number: 1, size: 20 }
}

describe('useMerchantEvaluations', () => {
  it('starts unloaded and passes the reply filter through from the first page', async () => {
    const seen: Array<{ replied: EvaluationReplyFilter; page: number }> = []
    const evaluations = useMerchantEvaluations({
      loader: async (params) => {
        seen.push({ replied: params.replied, page: params.page })
        return pageOf([evaluation('1')])
      }
    })
    expect(evaluations.loaded.value).toBe(false)

    await evaluations.refresh()
    await evaluations.goToPage(2)
    await evaluations.filterBy('unreplied')

    expect(seen).toEqual([
      { replied: 'all', page: 1 },
      { replied: 'all', page: 2 },
      { replied: 'unreplied', page: 1 }
    ])
    expect(evaluations.loaded.value).toBe(true)
  })

  it('replaces the replied evaluation in place, even under the "awaiting reply" filter', async () => {
    const loader = vi.fn(async () => pageOf([evaluation('1'), evaluation('2')]))
    const replier = vi.fn(async (id: string, content: string) =>
      evaluation(id, { content, repliedAt: '2026-09-22T08:00:00Z' }))
    const evaluations = useMerchantEvaluations({ loader, replier })
    await evaluations.filterBy('unreplied')

    expect(await evaluations.replyTo('2', '已为你补发')).toBe(true)

    expect(replier).toHaveBeenCalledWith('2', '已为你补发')
    expect(evaluations.evaluations.value.map((item) => item.id)).toEqual(['1', '2'])
    expect(evaluations.evaluations.value[1]?.reply?.content).toBe('已为你补发')
    expect(loader).toHaveBeenCalledTimes(1)
    expect(evaluations.busyId.value).toBeNull()
  })

  it('refuses a second reply while one is in flight and releases the lock on failure', async () => {
    let fail!: (reason: unknown) => void
    const replier = vi.fn(() => new Promise<PublicEvaluation>((_, reject) => { fail = reject }))
    const evaluations = useMerchantEvaluations({ loader: async () => pageOf([evaluation('1'), evaluation('2')]), replier })
    await evaluations.refresh()

    const first = evaluations.replyTo('1', '谢谢')
    expect(evaluations.busyId.value).toBe('1')
    expect(await evaluations.replyTo('2', '也谢谢')).toBe(false)

    fail(new Error('409'))
    await expect(first).rejects.toThrow('409')
    expect(evaluations.busyId.value).toBeNull()
    expect(replier).toHaveBeenCalledTimes(1)
  })
})
