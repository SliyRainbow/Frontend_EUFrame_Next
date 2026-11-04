/**
 * 用户中心「内容通行证」的文案：现在的通行证、在售套餐、购买。后台套餐管理的文案在 admin.contentPassPlans；
 * 标价、时长、付款方式等系统商城共用的在 systemShop。
 */
export default {
  contentPass: {
    title: '内容通行证',
    description: '通行证放开更高分级作品的浏览，用积分或余额购买；到期后恢复为站点默认的浏览范围。',
    loadFailed: '通行证信息加载失败',
    plansTitle: '在售套餐',
    noPlans: '暂时没有在售的通行证套餐',
    ratings: {
      TEEN: { label: '青少年', hint: '可浏览青少年及以下分级的作品' },
      MATURE: { label: '成人指导', hint: '可浏览成人指导及以下分级的作品' },
      ADULT: { label: '仅限成人', hint: '可浏览全部分级的作品' }
    },
    methods: {
      LEGACY_VIP: '老站会员迁移',
      ADMIN_GRANT: '管理员授予',
      PURCHASE: '购买'
    },
    status: {
      title: '{rating}通行证',
      active: '生效中',
      expired: '已过期',
      none: '还没有通行证',
      noneHint: '现在能看站点默认分级范围内的作品；开通通行证可以看到更多。'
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
      ALREADY_PERMANENT: '你已永久拥有这一分级的通行证',
      HIGHER_RATING_HELD: '你持有更高分级的通行证',
      PERMANENT_LOWER_HELD: '你持有永久通行证，升级请选择永久套餐',
      RENEWAL_LIMIT: '有效期最多攒到十年，用掉一些再续',
      UNDER_AGE: '根据你资料里的生日，你还未满 18 周岁'
    },
    purchase: {
      title: '开通通行证',
      renewTitle: '续期通行证',
      upgradeTitle: '升级通行证',
      successTitle: '已开通',
      result: '买下后：{rating}通行证，{expiry}',
      shorter: '你现在的{current}通行证{currentExpiry}；升级后{rating}通行证{newExpiry}，比原来更早到期，到期后不再保留{current}通行证。',
      acceptShorter: '我知道升级后会更早到期，仍要升级',
      ageHint: '这一档包含成人分级的作品，只向已满 18 周岁的用户开放。',
      ageAttestation: '我确认已年满 18 周岁',
      done: '已买下「{name}」',
      stale: '价格或你的通行证刚刚有变动，这次没有扣款。已为你刷新，请看过再买。',
      close: '完成'
    }
  }
}
