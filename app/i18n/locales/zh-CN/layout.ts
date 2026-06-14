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
    }
  },
  topbar: {
    searchPlaceholder: '搜索资源、用户或内容...',
    adminSearchPlaceholder: '搜索设置项...',
    adminSearchEmpty: '无匹配的设置项',
    checkIn: '签到',
    upload: '上传',
    notifications: '通知'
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
    loading: '加载中...',
    placeholder: '选一个会话开始聊吧',
    chatEmpty: '还没有消息，先打个招呼吧',
    inputPlaceholder: '输入私信内容...',
    send: '发送',
    online: '在线',
    offline: '离线',
    read: '已读',
    delivered: '已送达',
    sending: '发送中',
    sendFailed: '发送失败',
    back: '返回会话列表',
    stubComing: '即将上线',
    guestHint: '登录后即可查看与好友的私信',
    guestLogin: '登录'
  },
  search: {
    title: '搜索结果',
    description: '关键词："{keyword}"',
    descriptionEmpty: '输入关键词开始搜索',
    emptyKeyword: '请在顶部搜索框输入关键词',
    empty: '没有找到相关结果',
    viewAll: '查看全部 {count} 条',
    pagePrev: '上一页',
    pageNext: '下一页',
    pageInfo: '第 {page}/{total} 页 · 共 {count} 条',
    tabs: {
      all: '综合',
      video: '视频',
      music: '音乐',
      gallery: '图库',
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
  }
}
