/**
 * 全局布局相关文案：导航栏、顶栏、用户菜单、消息中心、搜索、签到弹窗。
 *
 * 这些都是跨页面长期常驻的 UI，跟具体业务页解耦。
 */
export default {
  nav: {
    groups: {
      explore: '探索',
      community: '社区'
    },
    items: {
      home: '首页',
      video: '视频',
      music: '音乐',
      gallery: '图库',
      literature: '文学',
      games: '游戏',
      discussions: '社区讨论',
      market: '周边商城'
    },
    /** 二级菜单收展按钮的无障碍标签；{name} 是一级项名称，如「视频」。 */
    toggleSubmenu: '展开或收起 {name} 的子分类',
    /** 侧栏收展按钮：兼作悬停提示与无障碍名称，随当前状态变化。 */
    collapseSidebar: '收起侧边栏',
    expandSidebar: '展开侧边栏'
  },
  topbar: {
    clearSearch: '清空搜索',
    searchPlaceholder: '搜索资源、用户或内容...',
    // 在商城里这个框搜的是商品，占位符要说清楚，别让人以为搜的还是全站
    mallSearchPlaceholder: '搜索商城里的商品...',
    adminSearchPlaceholder: '搜索设置项...',
    adminSearchEmpty: '无匹配的设置项',
    checkIn: '签到',
    upload: '投稿',
    notifications: '通知',
    cart: '购物车',
    returnHome: '返回主站',
    newWork: '新建作品',
    closeAnnouncement: '关闭公告'
  },
  userMenu: {
    account: '用户菜单',
    signInRegister: '登录 / 注册',
    signedOutSubtitle: '同步收藏与创作空间',
    createAccount: '创建账号',
    language: '语言',
    theme: '主题',
    light: '浅色',
    dark: '深色',
    system: '跟随系统',
    profile: '个人中心',
    adminConsole: '管理后台',
    reviewConsole: '审核后台',
    forumModeration: '版务审核',
    merchantConsole: '商户中心',
    customizeTheme: '自定义主题',
    userHome: '我的主页',
    logout: '退出登录'
  },
  messages: {
    title: '消息中心',
    description: '私信、系统通知和互动消息',
    tabs: {
      chats: '私信',
      system: '系统',
      interactions: '互动'
    },
    empty: '暂无会话',
    loadMore: '加载更多会话',
    loadEarlier: '查看更早的消息',
    loadFailed: '消息加载失败，请重试',
    loading: '加载中...',
    placeholder: '选一个会话开始聊吧',
    chatEmpty: '还没有消息，先打个招呼吧',
    inputPlaceholder: '输入私信内容...',
    send: '发送',
    online: '在线',
    connectionReady: '消息连接正常',
    connectionLost: '连接中断，可先输入，恢复后可发送',
    offline: '离线',
    read: '已读',
    delivered: '已送达',
    sending: '发送中',
    sendFailed: '发送失败',
    back: '返回会话列表',
    stubComing: '即将上线',
    guestHint: '登录后即可查看与好友的私信',
    guestLogin: '登录',
    notifications: {
      markAll: '全部已读',
      empty: '还没有互动通知',
      loadMore: '加载更多',
      types: {
        FORUM_REPLY: '回复了你的帖子',
        FORUM_REPLY_CHILD: '回复了你',
        FORUM_ACCEPT: '采纳了你的回答',
        FORUM_TOPIC_APPROVED: '你的帖子已通过审核',
        FORUM_TOPIC_REJECTED: '你的帖子未通过审核',
        FORUM_REPLY_LIKE: '赞了你的回复',
        FORUM_MENTION: '在帖子里提到了你',
        FORUM_TOPIC_SCORED: '给你的帖子加分了',
        FORUM_TOPIC_FEATURED: '你的帖子被设为精华',
        FORUM_TOPIC_MOVED: '你的帖子被移动了版块',
        FORUM_REPLY_HIGHLIGHTED: '你的回复被设为精彩回复',
        ARTICLE_COMMENT_MENTION: '在评论里提到了你',
        CONTENT_APPROVED: '你的作品已通过审核，已经公开',
        CONTENT_REJECTED: '你的作品未通过审核，改好后可以重新提交',
        CONTENT_REVISION_APPROVED: '你对作品的修改已通过审核，线上内容已更新',
        CONTENT_REVISION_REJECTED: '你对作品的修改未通过审核，线上版本保持不变',
        CONTENT_TAKEN_DOWN: '你的作品被下架退回，改好后可以重新提交',
        CONTENT_DELETED: '你的作品已被管理员删除',
        COMMENT_DELETED: '你的评论已被管理员删除',
        // 订单与售后：给店主的以 MERCHANT_ 开头，点开进商户后台；其余给买家
        MERCHANT_ORDER_PAID: '买家已付款，请尽快发货',
        MERCHANT_ORDER_COMPLETED: '有一张订单已完成',
        MERCHANT_AFTER_SALE_REQUESTED: '买家申请了售后，请在 48 小时内答复',
        MERCHANT_AFTER_SALE_RETURN_SHIPPED: '买家已寄回退货，收到后请确认',
        ORDER_SHIPPED: '你的订单已发货',
        ORDER_TIMEOUT_CANCELLED: '你的订单超时没有付款，已自动取消',
        ORDER_AUTO_CONFIRMED: '你的订单超过了确认期限，系统已代你确认收货',
        ORDER_PAYMENT_UNAPPLIED: '收到你的一笔付款，但订单当时已经不能支付，这笔钱没有入账，会原路退回',
        ORDER_PAYMENT_RETURNED: '那笔没有入账的付款已经原路退回',
        AFTER_SALE_APPROVED: '店主同意了你的退货，请把商品寄回',
        AFTER_SALE_REJECTED: '店主拒绝了你的售后申请，如有异议可以申请平台介入',
        AFTER_SALE_CLOSED: '你的售后已关闭',
        ORDER_REFUNDED: '你的售后退款已原路退回',
        // 提现办结：只发给店主
        MERCHANT_WITHDRAWAL_PAID: '你的提现已打款，请留意到账',
        MERCHANT_WITHDRAWAL_REJECTED: '你的提现被驳回，钱已回到可提现',
        fallback: '给你发来一条通知'
      },
      system: '系统',
      rejectReason: '驳回原因：{reason}',
      reason: '原因：{reason}',
      // 订单类通知附带的事实
      orderNo: '订单号 {no}',
      withdrawalNo: '提现单号 {no}',
      tracking: '物流：{carrier} {trackingNo}',
      amount: '金额：¥{amount}',
      points: '积分：{points}',
      tradeNo: '支付流水号：{tradeNo}',
      paymentReference: '打款流水号：{reference}',
      refusal: '拒绝原因：{note}',
      note: '说明：{note}'
    }
  },
  search: {
    title: '搜索结果',
    description: '关键词："{keyword}"',
    descriptionEmpty: '输入关键词开始搜索',
    emptyKeyword: '请在顶部搜索框输入关键词',
    empty: '没有找到相关结果',
    loadFailed: '搜索暂时失败，请重试',
    pagePrev: '上一页',
    pageNext: '下一页',
    pageInfo: '第 {page}/{total} 页 · 共 {count} 条',
    tabs: {
      all: '综合',
      video: '视频',
      music: '音乐',
      literature: '文学',
      gallery: '图库',
      game: '游戏',
      topic: '帖子',
      user: '用户'
    }
  },
  checkIn: {
    dailyTitle: '每日签到',
    monthFormat: '{month}月累计签到',
    monthNames: ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'],
    monthlyProgress: '{signed} / {total}',
    streakDays: '已连续签到 {days} 天',
    signedToday: '今日已签到',
    notSignedYet: '今日还未签到',
    signInButton: '签到',
    signInButtonReward: '签到 +{points} 积分 +{exp} 经验',
    signInButtonDisabled: '已签到',
    signInButtonGuest: '登录后签到',
    signInSuccess: '签到成功，+{points} 积分 +{exp} 经验',
    weekdays: ['日', '一', '二', '三', '四', '五', '六'],
    cycleRewardsTitle: '周期奖励',
    dayLabel: '第 {day} 天'
  },
  musicPlayer: {
    region: '音乐播放器',
    nowPlaying: '正在播放',
    expand: '展开播放器',
    collapse: '收到边上',
    openFull: '全屏播放《{title}》',
    close: '收起全屏播放',
    viewWork: '查看作品',
    viewAuthor: '查看发布者 {name} 的主页',
    coverTab: '封面',
    lyricsTab: '歌词',
    showLyrics: '切换到歌词视图',
    stopAndClose: '停止播放并关闭'
  },
  mascot: {
    region: '馆长看板娘溯光',
    characterLabel: '与溯光互动',
    characterHint: '点点我，一起拾起记忆',
    recall: '唤出溯光',
    collapse: '收起',
    collapseHint: '收到边上',
    askTitle: '问问溯光',
    askOpen: '问问溯光',
    askClose: '关闭问答浮窗',
    askClear: '清空对话',
    askPlaceholder: '搜作品名，或问问网站怎么用…',
    askSend: '发送',
    askIntro: '我是麒麟馆长溯光。想找某份同人作品，或是想了解投稿、商城与版块入口，都可以告诉我。',
    searching: '正在馆藏里翻找线索…',
    viewAllSearch: '查看全部搜索结果',
    chips: {
      random: '随机拾忆',
      upload: '如何投稿',
      market: '周边商城',
      feedback: '反馈与建议'
    }
  }
}
