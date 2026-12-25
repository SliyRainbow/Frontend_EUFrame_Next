/**
 * 用户中心「内容通行证」的文案：现在的通行证、在售套餐、购买。后台套餐管理的文案在 admin.contentPassPlans；
 * 标价、时长、付款方式等系统商城共用的在 systemShop。
 */
export default {
  contentPass: {
    title: '内容权限',
    premiumName: '高级通行证',
    temporaryName: '临时高级通行证',
    description: '全年龄和青少年作品无需通行证；仅成人分级作品需要有效高级通行证。两种套餐权限相同，区别在于有效期，续期会顺延剩余时间。',
    loadFailed: '通行证信息加载失败',
    plansTitle: '在售套餐',
    history: { title: '购买记录', link: '在订单与售后中查看购买记录', empty: '暂无购买记录', failed: '购买记录加载失败', redemption: '兑换码兑换' },
    noPlans: '暂时没有在售的通行证套餐',
    ratings: {
      TEEN: { label: '全年龄会员通行证', hint: '享有下载与预览加速及会员专属内容权限（不含成人分级作品）' },
      ADULT: { label: '高级通行证', hint: '有效期内可访问成人分级作品并享有完整会员权益' }
    },
    methods: {
      LEGACY_VIP: '老站会员迁移',
      ADMIN_GRANT: '管理员授予',
      PURCHASE: '购买'
    },
    status: {
      title: '高级通行证',
      active: '生效中',
      expired: '已过期',
      none: '还没有通行证',
      noneHint: '非成人分级作品无需通行证；兑换高级通行证后可访问成人分级作品。'
    },
    plan: {
      result: '买下后：{expiry}'
    },
    actions: {
      buy: '开通',
      renew: '续期',
      upgrade: '升级',
      unavailable: '不可购买'
    },
    unavailable: {
      ALREADY_PERMANENT: '你已永久拥有高级通行证，无需再次兑换',
      PLAN_RETIRED: '该套餐已停止销售，请重新选择',
      HIGHER_RATING_HELD: '你持有更高分级的通行证',
      PERMANENT_LOWER_HELD: '你持有永久通行证，升级请选择永久套餐',
      RENEWAL_LIMIT: '有效期最多攒到十年，用掉一些再续',
      UNDER_AGE: '根据你资料里的生日，你还未满 18 周岁'
    },
    purchase: {
      title: '开通通行证',
      renewTitle: '续期通行证',
      successTitle: '已开通',
      result: '兑换后：{name}，{expiry}',
      ageHint: '这一档包含成人分级的作品，只向已满 18 周岁的用户开放。',
      ageAttestation: '我确认已年满 18 周岁',
      shorterHint: '当前通行证原定于 {current} 到期，购买后将改为 {next} 到期。',
      shorterAttestation: '我已了解并同意缩短当前通行证的有效期',
      done: '已买下「{name}」',
      stale: '价格或你的通行证刚刚有变动，这次没有扣款。已为你刷新，请看过再买。',
      close: '完成'
    }
  }
}
