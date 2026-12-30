/**
 * 系统商城（装扮、内容通行证）共用的文案：标价、时长、有效期，以及购买框里「用什么付」的那一块。
 */
export default {
  systemShop: {
    price: {
      points: '{points} 积分',
      amount: '¥{amount}'
    },
    duration: {
      permanent: '永久',
      days: '{days} 天'
    },
    expiry: {
      permanent: '永久有效',
      until: '有效期至 {date}',
      expired: '已于 {date} 过期'
    },
    method: '付款方式',
    methods: {
      points: '积分',
      balance: '余额'
    },
    funds: {
      points: '现有 {points} 积分',
      balance: '余额 ¥{amount}'
    },
    insufficient: {
      points: '积分不够',
      balance: '余额不够'
    },
    rechargeHint: '余额不够可以先充值，充值后回来购买。',
    shortOfFunds: '钱包里的钱刚刚不够了，这次没有扣款。',
    recharge: '去钱包充值',
    earnPointsHint: '积分不够？可通过每日签到与成长任务赚取积分。',
    shortOfPoints: '积分刚刚不够了，这次没有扣款。',
    earnPoints: '去签到赚积分',
    confirm: '确认支付 {price}',
    paying: '支付中…',
    receipt: '{expiry}。购买单号 {purchaseNo}，扣款记录可以在钱包明细里查看。'
  }
}
