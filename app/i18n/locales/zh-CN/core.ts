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
    confirm: '确认',
    confirmTitle: '确认操作',
    search: '搜索',
    clearSearch: '清除搜索',
    menu: '更多操作',
    retry: '重试',
    loadFailed: '加载失败，请重试',
    loadErrorTitle: '暂时无法加载',
    loadErrorHint: '请稍后重试。',
    commentSort: '评论排序',
    commentRepliesMore: '加载更多回复（剩余 {count} 条）',
    userFallback: '用户{id}',
    smilies: {
      picker: '表情',
      preview: '[表情]',
      categories: {
        classic: '经典',
        pony: '小马'
      }
    },
    // 评论/回复编辑框的通用工具按钮与未登录引导：论坛与各类作品评论区共用一套，不按内容类型分文案
    commentEditor: {
      attachImage: '插入图片',
      removeImage: '移除这张图片',
      insertCode: '插入代码块',
      guestPrefix: '请先',
      guestLogin: '登录',
      guestSuffix: '后发表评论'
    },
    commentActions: {
      pinnedBadge: '置顶',
      pin: '置顶',
      unpin: '取消置顶',
      edit: '编辑',
      edited: '已编辑'
    },
    // 作者账号被封禁后，其帖子、楼层与作品评论原地换成屏蔽提示：论坛与各类作品评论区共用
    bannedAuthor: {
      title: '内容已屏蔽',
      masked: '作者被禁止，内容自动屏蔽',
      badge: '已封禁',
      moderatorNotice: '作者已被封禁，其他用户看到的是屏蔽提示；你有管理权限，所以仍能看到原文。'
    },
    // 老站（WordPress）游客写的评论：署名是他当时填的昵称，没有账号
    legacyGuest: {
      badge: '游客',
      hint: '老站的游客评论，这位游客没有注册账号'
    },
    // 购买数量步进器：商品页、购物车、确认订单共用
    quantityStepper: {
      decrease: '减少数量',
      increase: '增加数量'
    },
    // 表单有未保存的修改时离开页面：作品编辑器与章节编辑器共用
    unsavedChanges: {
      title: '离开此页面？',
      message: '有未保存的修改，离开后这些修改会丢失。',
      stay: '继续编辑',
      leave: '仍然离开'
    },
    close: '关闭',
    cancel: '取消',
    delete: '删除',
    moveUp: '上移',
    moveDown: '下移',
    save: '保存',
    saving: '保存中...',
    reset: '重置',
    loading: '加载中...',
    loadingMore: '加载中...',
    noMoreContent: '已经没有余粮啦，看看其他内容吧~',
    relativeTime: {
      justNow: '刚刚',
      minutes: '{count}分钟前',
      hours: '{count}小时前',
      yesterday: '昨天 {time}'
    },
    calendarDay: {
      today: '今天',
      yesterday: '昨天'
    },
    continueLoading: '继续加载',
    autoLoadPaused: '已加载较多内容，自动加载暂停',
    pagination: {
      label: '分页',
      prev: '上一页',
      next: '下一页',
      info: '第 {page}/{total} 页 · 共 {count} 条'
    },
    carousel: {
      pauseAutoplay: '暂停自动轮播',
      resumeAutoplay: '继续自动轮播'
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
      confirm: '完成裁剪',
      failed: '裁剪失败',
      stageLabel: '图片裁剪区域',
      controlsLabel: '裁剪调整控制',
      moveUp: '向上移动裁剪区域',
      moveDown: '向下移动裁剪区域',
      moveLeft: '向左移动裁剪区域',
      moveRight: '向右移动裁剪区域',
      zoomIn: '放大图片',
      zoomOut: '缩小图片',
      reset: '重置裁剪'
    },
    mediaPlayer: {
      play: '播放视频',
      pause: '暂停视频',
      seek: '拖动视频进度',
      mute: '静音',
      unmute: '开启声音',
      fullscreen: '切换全屏',
      loadFailed: '视频暂时无法加载',
      retry: '重新加载'
    },
    errors: {
      notLoggedIn: '未登录',
      requestInProgress: '请求处理中',
      profileLoadFailed: '用户资料加载失败',
      profileUpdateFailed: '用户资料更新失败',
      imageUploadFailed: '图片上传失败',
      noConversationSelected: '未选中会话',
      notLoggedInCannotSendMessage: '未登录，无法发送私信',
      messageConnectionDisconnected: '消息连接已断开'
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
        subtitle: '输入账号绑定的邮箱，我们会发送验证码'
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
      usernamePlaceholder: '用户名（{min}–30 位字母、数字、_ 或 -）',
      nicknamePlaceholder: '昵称（选填，支持中文）',
      emailPlaceholder: '请输入邮箱',
      passwordPlaceholder: '请输入密码',
      confirmPlaceholder: '请再次输入密码',
      submit: '创建账号',
      submitting: '创建中...'
    },
    reset: {
      emailPlaceholder: '请输入账号绑定的邮箱',
      submit: '发送验证码',
      submitting: '发送中...',
      sent: '如果 {email} 绑定了账号，验证码已经发过去了，10 分钟内有效。',
      changeEmail: '换一个邮箱',
      passwordPlaceholder: '请输入新密码',
      reset: '重设密码',
      resetting: '提交中...',
      done: '密码已重设，其它设备上的登录也已退出，请用新密码登录。',
      goLogin: '去登录',
      unavailable: '找回密码暂不可用：站点还没有配置邮件服务，请联系管理员。'
    },
    code: {
      label: '验证码',
      placeholder: '6 位验证码',
      send: '获取验证码',
      sending: '发送中...',
      resendIn: '{seconds} 秒后重新获取',
      sent: '验证码已发送，请查收邮件（也看看垃圾邮件箱）'
    },
    switches: {
      label: '账号操作切换',
      login: '返回登录',
      register: '注册账号',
      reset: '忘记密码'
    },
    errors: {
      usernameFormat: '用户名需为 {min}–30 位字母、数字、下划线或短横线',
      loginRequired: '请输入账号和密码',
      registerRequired: '请填写注册信息',
      passwordMismatch: '两次输入的密码不一致',
      emailRequired: '请输入邮箱',
      emailFormat: '邮箱格式不正确',
      nicknameTooLong: '昵称最多 30 个字符',
      passwordTooShort: '密码至少 {min} 位',
      passwordTooLong: '密码不超过 64 位',
      passwordWeak: '密码必须同时包含字母和数字',
      accountTooLong: '账号过长',
      codeFormat: '请输入邮件里的 6 位验证码'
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
    qqComplete: { title: 'QQ 登录' },
    terms: {
      prefix: '登录即表示您已阅读并同意',
      userAgreement: '用户协议',
      connector: '和',
      privacyPolicy: '隐私政策'
    }
  },
  upload: {
    hint: '支持 {formats}，单个不超过 {size}',
    closed: '站点暂未开放这类文件的上传',
    rejected: {
      extension: '「{name}」的格式不支持，这里可以上传 {formats}',
      size: '「{name}」超过了 {size} 的上限'
    }
  },
  footer: {
    quote: '一言',
    nextQuote: '换一句',
    copyright: '© EUFrameNext',
    navigation: '站点信息与帮助',
    about: '关于我们',
    terms: '用户协议',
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
      commentPendingReview: '评论已提交，审核通过后公开显示',
      commentFailed: '评论发布失败',
      checkInSuccess: '签到成功 +{exp} 经验 +{points} 积分',
      passwordChanged: '密码修改成功',
      profileSaved: '资料已保存',
      avatarUpdated: '头像已更新',
      bannerUpdated: '封面已更新',
      loggedIn: '欢迎回来',
      loggedOut: '已退出登录',
      registered: '注册成功，欢迎加入'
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
  },
  maintenance: {
    title: '站点正在维护中',
    defaultNotice: '{name}正在协助整理内容与升级服务，请稍后再来看看吧。',
    signTitle: '维护中',
    signSubtitle: '稍后回来哟',
    mascotLabel: '站点向导{name}',
    mascotTap: '正在努力检修中，稍等一下下哟～',
    stillActive: '还没忙完呢，再稍等一会儿吧',
    retry: '刷新试试',
    checking: '正在查看…',
    adminBanner: '全站维护模式已开启，仅管理员可正常浏览与操作',
    manageLink: '前往设置'
  },
  setup: {
    pageTitle: '站点初始化向导',
    title: '初始化你的站点',
    subtitle: '创建首个超级管理员账号并配置站点名称，系统将自动准备初始协议文档与互动策略。',
    alreadyInitializedTitle: '站点已完成初始化',
    alreadyInitializedDesc: '当前站点已存在活跃的超级管理员，安装向导已自动锁定。请使用管理员账号登录后台管理更多设置。',
    enterAdmin: '进入管理后台',
    enterHome: '返回站点首页',
    sections: {
      site: '基础品牌信息',
      admin: '超级管理员账号'
    },
    fields: {
      siteName: '站点名称',
      siteUrl: '站点访问域名',
      slogan: '站点副标题',
      username: '管理员用户名',
      nickname: '显示昵称',
      email: '管理员邮箱',
      password: '登录密码',
      confirmPassword: '确认密码'
    },
    placeholders: {
      siteName: '例如：星光创作社区',
      siteUrl: 'https://example.com',
      slogan: '一句话介绍你的社区定位',
      nickname: '选填，默认使用站点管理员昵称',
      password: '至少 {min} 位，需包含字母与数字'
    },
    errors: {
      siteNameRequired: '请填写站点名称',
      passwordMismatch: '两次输入的密码不一致'
    },
    seedDocsHint: '完成后将自动生成可在线编辑的《关于我们》《隐私政策》《用户协议》初始页面。',
    submit: '完成初始化并进入后台',
    submitting: '正在初始化…',
    successToast: '站点初始化完成，欢迎来到管理后台'
  },
  sharePoster: {
    trigger: '分享',
    dialogTitle: '分享与生成海报',
    themeLabel: '海报风格',
    themeLight: '浅色卡片',
    themeDark: '深色卡片',
    generating: '正在绘制高清海报…',
    generateFailed: '海报生成失败，您仍可直接复制链接分享',
    retry: '重新生成',
    download: '保存海报',
    copyImage: '复制图片',
    copyLink: '复制链接',
    nativeShare: '系统分享',
    scanHint: '扫码或长按识别二维码查看详情',
    anonymousAuthor: '匿名创作者',
    attributeTag: '{name}：{value}',
    emptyExcerpt: '点击或扫码前往站内阅读完整内容。',
    copiedImage: '海报图片已复制，可直接粘贴发送',
    copyImageUnsupported: '当前浏览器不支持直接复制图片，已为您触发保存海报',
    copiedLink: '分享链接已复制到剪贴板',
    copyLinkFailed: '复制链接失败，请手动复制浏览器地址栏链接',
    savedPoster: '高清分享海报已保存'
  },
  errorPage: {
    brandName: 'EUFrame NEXT',
    statusLabel: '错误代码 {code}',
    notFound: {
      eyebrow: '页面未找到',
      title: '这里似乎走偏了方向',
      description: '您访问的页面不存在、已被移动，或链接地址有误。',
      hint: '可以返回首页继续浏览，或通过搜索与帮助中心快速找到目标内容。'
    },
    forbidden: {
      eyebrow: '访问受限',
      title: '您暂时无权访问此页面',
      description: '当前账号缺少访问该页面或资源所需的权限。',
      hint: '如果这是您的专属内容，请确认登录状态，或前往帮助中心了解访问规则。'
    },
    serverError: {
      eyebrow: '服务暂时不可用',
      title: '服务器开了一会儿小差',
      description: '页面暂时无法响应，我们正在处理问题。请稍后重试。',
      hint: '若多次重试仍无法恢复，可以先返回首页或查看帮助中心获取支持。'
    },
    generic: {
      eyebrow: '请求异常',
      title: '当前页面暂时无法打开',
      description: '处理您的请求时遇到意外情况，请稍后再试。',
      hint: '您可以尝试重新加载当前页面，或返回首页重新进入。'
    },
    actions: {
      returnHome: '返回首页',
      tryAgain: '重试',
      search: '搜索内容',
      helpCenter: '帮助中心'
    }
  }
}
