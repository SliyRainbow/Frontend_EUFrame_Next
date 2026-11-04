/**
 * 系统商城（装扮）的文案：商城、购买、我的装扮，以及装扮在各处的展示。自己做的主题在 theme。
 * 后台管理目录的文案在 admin.decorations。
 */
export default {
  decoration: {
    kinds: {
      AVATAR_FRAME: '头像框',
      USER_TITLE: '头衔'
    },
    preview: {
      nickname: '你的昵称'
    },
    shop: {
      title: '装扮商城',
      description: '头像框与头衔，用积分或余额购买，穿上之后别人在你的主页和评论里都看得到。',
      buy: '购买',
      renew: '续费',
      owned: '已拥有',
      ownedTimed: '已拥有 · 可续费',
      empty: '这一类还没有上架的装扮',
      loadFailed: '装扮加载失败',
      more: '加载更多'
    },
    purchase: {
      title: '购买装扮',
      renewTitle: '续费装扮',
      successTitle: '购买成功',
      renewHint: '续费从当前的到期时间往后顺延；已经过期的从现在起算。',
      done: '已买下「{name}」',
      priceChanged: '价格刚刚有变动，这次没有扣款。已为你刷新，请看过新价格再买。',
      wearNow: '立即穿上',
      later: '稍后再说'
    },
    wardrobe: {
      title: '我的装扮',
      description: '穿上之后，头像框和头衔会出现在你的主页与评论里。',
      empty: '还没有装扮，去装扮商城看看吧',
      loadFailed: '装扮加载失败',
      wearing: '穿戴中',
      expired: '已过期',
      equip: '穿上',
      unequip: '卸下',
      renew: '续费',
      equipped: '已穿上「{name}」'
    }
  }
}
