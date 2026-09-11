/**
 * 基础壳层文案：app 元信息、common 通用、auth 登录注册弹窗、footer。
 *
 * 这一类文案变化最少、跨页面复用最多，集中放一起避免到处搜。
 */
export default {
  app: {
    name: 'EUFrameNext',
    tagline: 'CONNECT TO THE WORLD OF LOVE'
  },
  common: {
    menu: '更多操作',
    smilies: {
      picker: '表情',
      preview: '[表情]'
    },
    // 评论/回复编辑框的通用工具按钮：论坛与各类作品评论区共用一套，不按内容类型分文案
    commentEditor: {
      attachImage: '插入图片',
      removeImage: '移除这张图片',
      insertCode: '插入代码块'
    },
    close: '关闭',
    cancel: '取消',
    save: '保存',
    saving: '保存中...',
    reset: '重置',
    loading: '加载中...',
    loadingMore: '加载中...',
    noMoreContent: '没有更多内容了',
    pagination: {
      prev: '上一页',
      next: '下一页',
      info: '第 {page}/{total} 页 · 共 {count} 条'
    },
    uploader: {
      pickAvatar: '更换头像',
      changeBanner: '更换横幅',
      cropAvatarTitle: '裁剪头像',
      cropBannerTitle: '裁剪横幅'
    },
    cropper: {
      title: '调整图片',
      empty: '请先选择图片',
      processing: '处理中...',
      confirm: '完成裁剪'
    }
  },
  auth: {
    close: '关闭',
    account: 'Account',
    modes: {
      login: {
        title: '欢迎回来',
        subtitle: '登录以体验更多精彩内容'
      },
      register: {
        title: '创建账号',
        subtitle: '加入后同步收藏、投稿和创作空间'
      },
      forgotPassword: {
        title: '找回密码',
        subtitle: '输入邮箱，我们会发送重置邮件'
      }
    },
    login: {
      accountPlaceholder: '请输入邮箱或用户名',
      passwordPlaceholder: '请输入密码',
      submit: '登录',
      submitting: '登录中...',
      noAccount: '还没有账号？',
      registerLink: '前往注册',
      forgotPassword: '忘记密码？',
      socialDivider: '或通过以下方式'
    },
    register: {
      nicknamePlaceholder: '请输入昵称',
      emailPlaceholder: '请输入邮箱',
      passwordPlaceholder: '请输入密码',
      confirmPlaceholder: '请再次输入密码',
      submit: '创建账号',
      submitting: '创建中...'
    },
    reset: {
      emailPlaceholder: '请输入邮箱',
      submit: '发送重置邮件',
      submitting: '发送中...',
      delivered: '重置邮件已发送'
    },
    switches: {
      login: '返回登录',
      register: '注册账号',
      reset: '忘记密码'
    },
    errors: {
      loginRequired: '请输入账号和密码',
      registerRequired: '请填写注册信息',
      passwordMismatch: '两次输入的密码不一致',
      emailRequired: '请输入邮箱',
      emailFormat: '邮箱格式不正确',
      nicknameTooLong: '昵称最多 30 个字符',
      passwordTooShort: '密码至少 8 位',
      passwordTooLong: '密码不超过 64 位',
      passwordWeak: '密码必须同时包含字母和数字',
      accountTooLong: '账号过长',
      uploadType: '文件类型不支持，请选择 JPG / PNG / WebP / GIF 图片',
      uploadSize: '文件超过 {max}MB 上限'
    },
    socials: {
      qq: 'QQ',
      wechat: '微信',
      weibo: '微博',
      github: 'GitHub',
      unavailable: '{brand}（暂不可用）'
    },
    registrationClosed: '当前已关闭新用户注册',
    qqBind: { title: '绑定 QQ 到已有账号', subtitle: 'QQ 登录不会自动创建账号，请验证已有账号后继续。', account: '用户名或邮箱', password: '密码', submit: '绑定并登录', submitting: '绑定中...', expired: '绑定凭证无效或已过期，请重新发起 QQ 登录。' },
    terms: {
      prefix: '登录即表示您已阅读并同意',
      userAgreement: '用户协议',
      connector: '和',
      privacyPolicy: '隐私政策'
    }
  },
  footer: {
    copyright: '© EUFrameNext',
    terms: '服务条款',
    privacy: '隐私政策',
    contact: '联系我们'
  },
  /**
   * 全局反馈文案（toast / 提示条）。
   * useFeedback 默认从这里拿 fallback 标题；后端 message 优先级高于这里的兜底。
   */
  feedback: {
    success: { default: '操作成功' },
    error: { default: '操作失败，请稍后重试' },
    warning: { default: '请注意' },
    info: { default: '提示' },
    network: '网络异常，请检查连接后重试',
    serverError: '服务器开小差了，请稍后重试',
    rateLimited: '操作太频繁，请稍后再试',
    loginRequired: '请先登录后再继续操作',
    loginExpired: '登录状态已过期，请重新登录',
    forbidden: '权限不足，无法执行该操作',
    actions: {
      followed: '已关注',
      unfollowed: '已取消关注',
      liked: '点赞成功',
      unliked: '已取消点赞',
      collected: '已收藏',
      uncollected: '已取消收藏',
      commentPosted: '评论发布成功',
      commentFailed: '评论发布失败',
      checkInSuccess: '签到成功 +{exp} 经验 +{points} 积分',
      passwordChanged: '密码修改成功',
      profileSaved: '资料已保存',
      avatarUpdated: '头像已更新',
      bannerUpdated: '封面已更新',
      loggedIn: '欢迎回来',
      loggedOut: '已退出登录',
      registered: '注册成功，欢迎加入',
      passwordResetSent: '重置邮件已发送，请查收'
    }
  }
,
  /** 举报：作品/帖子/回复/评论/用户共用同一套文案。 */
  report: {
    action: '举报',
    title: '举报',
    reasonLabel: '举报原因',
    reasons: {
      SPAM: '垃圾广告',
      ABUSE: '辱骂攻击',
      ILLEGAL: '违法违规',
      PORN: '色情低俗',
      OTHER: '其他'
    },
    targets: {
      ARTICLE: '作品',
      TOPIC: '帖子',
      REPLY: '回复',
      COMMENT: '评论',
      USER: '用户'
    },
    detailPlaceholder: '补充说明（选填，最多 500 字）',
    submit: '提交举报',
    cancel: '取消',
    success: '举报已提交，感谢反馈'
  }
}
