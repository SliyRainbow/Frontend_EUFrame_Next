/**
 * 用户中心 + 公开主页文案。
 *
 * - account: /account/* 系列页面（资料/安全/成长/钱包）
 * - userHome: /user/[id] 公开主页
 *
 * 两者数据模型相近、文案常对照修改，放一起方便统一调字。
 */
export default {
  account: {
    // 手机上从子页回到用户中心首页的按钮
    title: '用户中心',
    sidebarLabel: '账号概览与导航',
    greeting: '管理你的资料、安全和成长',
    greetingNamed: '你好，{name}',
    menu: {
      wallet: '我的资产',
      growth: '我的等级',
      contentPass: '内容权限',
      contentPassShort: '内容权限',
      appearance: '个性装扮',
      appearanceShort: '个性装扮',
      orders: '订单与售后',
      ordersShort: '订单售后',
      browsing: '浏览推荐',
      settings: '账号设置',
      merchant: '商户入驻'
    },
    // 并成一项的几页在主区顶上的标签
    tabs: {
      decorations: '我的装扮',
      theme: '主题',
      decorationShop: '装扮商城',
      orders: '我的订单',
      afterSales: '退款售后',
      history: '浏览历史',
      recommendation: '推荐设置',
      profile: '个人资料',
      privacy: '隐私设置',
      security: '账号安全',
      moderation: '举报与处罚',
      addresses: '收货地址'
    },
    privacy: {
      description: '选择哪些信息可以在你的主页公开展示。',
      collectionPublic: '公开我的收藏',
      collectionPublicHint: '公开作品收藏，帖子与商品收藏仍仅自己可见。',
      followingListPublic: '公开我的关注列表',
      followingListPublicHint: '允许其他人查看你关注了谁。',
      followerListPublic: '公开我的粉丝列表',
      followerListPublicHint: '允许其他人查看谁关注了你。',
      birthdayPublic: '公开我的生日',
      birthdayPublicHint: '仅展示月日，不公开出生年份。',
      profileVisibility: '社交资料可见范围',
      directMessagePolicy: '谁可以给我发私信',
      directMessageOptions: {
        ALL: '所有人',
        FOLLOWING_ONLY: '仅我关注的人（或已有会话）',
        MUTUAL_FOLLOW: '仅互相关注好友',
        NONE: '关闭陌生人私信（仅接收站务通知）'
      },
      blockedUsersTitle: '私信黑名单',
      blockedUsersHint: '被屏蔽的用户将无法继续向你发送私信。',
      unblock: '解除屏蔽',
      notificationPreferencesTitle: '通知免打扰',
      notificationPreferencesHint: '关闭不需要的站内通知类型。已收到的历史通知仍可正常查看。',
      muteReplies: '免打扰回复与评论通知',
      muteRepliesHint: '不再接收帖子回复和作品评论通知。',
      muteMentions: '免打扰 {\'@\'}提及 通知',
      muteMentionsHint: '不再接收在帖子或评论中 {\'@\'} 你的通知。',
      muteLikes: '免打扰点赞通知',
      muteLikesHint: '不再接收他人点赞你回复的通知。',
      muteSystem: '免打扰非关键系统通知',
      muteSystemHint: '关闭常规社区与内容状态提醒。审核处罚、账号安全以及订单与退款售后等关键通知始终保持开启，不会被静音。',
      notificationPreferencesSaved: '通知偏好已保存',
      notificationPreferencesLoadFailed: '通知偏好加载失败，请重试。',
      notificationPreferencesSaveFailed: '保存通知偏好失败，已恢复原设置。',
      saved: '隐私设置已保存', loadFailed: '部分隐私设置未能加载，请重试。',
      saveFailed: '保存未成功，已恢复原设置。请再试一次。'
    },
    moderation: {
      title: '举报与处罚',
      description: '查看你提交的举报处理进度、账号处罚记录，并对处罚提交申诉。',
      tabs: {
        reports: '我的举报',
        sanctions: '处罚与申诉'
      },
      reports: {
        filterLabel: '按状态筛选',
        filters: {
          ALL: '全部',
          OPEN: '待处理',
          RESOLVED: '已受理',
          DISMISSED: '已驳回'
        },
        status: {
          OPEN: '待处理',
          RESOLVED: '已受理',
          DISMISSED: '已驳回'
        },
        targetMissing: '被举报内容已删除或不可访问',
        targetFallback: '{type} #{id}',
        viewTarget: '查看原内容',
        reasonPrefix: '举报原因：{reason}',
        detailPrefix: '补充说明：{detail}',
        handleNoteLabel: '处理结果说明',
        submittedAt: '提交于 {time}',
        handledAt: '处理于 {time}',
        empty: '暂无举报记录',
        emptyFiltered: '当前状态下暂无举报记录',
        loadFailed: '举报记录加载失败，请重试',
        retry: '重试',
        pagination: '举报记录分页',
        pageInfo: '第 {page} / {total} 页 · 共 {count} 条',
        prev: '上一页',
        next: '下一页'
      },
      sanctions: {
        types: {
          MUTE: '禁言处罚',
          OTHER: '账号处罚'
        },
        state: {
          active: '生效中',
          revoked: '已解除',
          expired: '已结束'
        },
        reasonLabel: '处罚原因',
        startsAt: '生效时间：{time}',
        expiresAt: '到期时间：{time}',
        permanent: '有效期：永久',
        revokedAt: '解除时间：{time}',
        empty: '暂无处罚记录',
        loadFailed: '处罚记录加载失败，请重试',
        retry: '重试'
      },
      appeal: {
        action: '发起申诉',
        pendingAction: '申诉审核中',
        status: {
          PENDING: '申诉审核中',
          APPROVED: '申诉已通过',
          REJECTED: '申诉未通过'
        },
        latestTitle: '最近一次申诉',
        reasonLabel: '申诉理由',
        submittedAt: '申诉于 {time}',
        reviewedAt: '审核于 {time}',
        reviewNoteLabel: '审核回复',
        dialogTitle: '提交处罚申诉',
        dialogLead: '请说明你认为该处罚存在误判或应予调整的具体理由，审核结果将通过站内通知告知。',
        placeholder: '请填写申诉理由（最多 500 字）',
        charCount: '{count} / 500',
        cancel: '取消',
        submit: '提交申诉',
        submitting: '提交中…',
        submitted: '申诉已提交，请等待审核'
      }
    },
    merchant: {
      title: '商户入驻',
      description: '提交店铺信息，通过人工审核后即可开店经营。',
      shopName: '店铺名称',
      intendedProducts: '希望销售的商品',
      formHint: '请尽量具体描述经营品类，有助于加快审核。审核结果会显示在本页。',
      submit: '提交申请',
      submitting: '提交中…',
      withdraw: '撤回申请',
      withdrawing: '撤回中…',
      reviewNote: '审核说明：{note}',
      enterWorkspace: '进入商户中心',
      workspaceHint: '上架商品、处理订单与发货都在商户中心完成。',
      credential: {
        subtitle: '你的账号已取得平台商户入驻资格，以下为当前登记的店铺档案信息。',
        badge: '商户入驻凭证',
        serialNoLabel: '登记编号',
        serialNo: '登记编号 #{id}',
        avatarLabel: '店铺标识',
        emptySummary: '暂未填写店铺简介',
        menuHint: '上架商品、处理订单与结算提现，可在左下角用户面板中点击「商户中心」进入工作台。',
        shopStatus: {
          ACTIVE: '正常营业',
          SUSPENDED: '暂停营业',
          CLOSED: '已关闭'
        },
        privilege: {
          full: '可正常上架与履约经营',
          fulfilOnly: '仅限已付款订单发货与售后履约',
          closed: '已停业（历史单据只读）'
        },
        fields: {
          shopName: '店铺名称',
          owner: '持证店主',
          tier: '店铺分级',
          privilege: '经营权限',
          approvedAt: '核准日期',
          summary: '店铺简介',
          scope: '申请登记品类'
        }
      },
      status: {
        pending: '审核中',
        pendingHint: '我们会尽快处理，期间你可以撤回申请。',
        approved: '已通过',
        approvedHint: '店铺已开通，可前往商户后台上架商品。',
        rejected: '未通过',
        rejectedHint: '按审核说明调整后可以重新提交。',
        withdrawn: '已撤回',
        withdrawnHint: '你撤回了这次申请，随时可以重新提交。'
      }
    },
    history: {
      pagination: '浏览历史分页',
      page: '第 {page} 页',
      title: '浏览历史',
      description: '在作品详情页看了 5 秒以上的作品会记在这里。只有你自己能看到，保留 180 天。',
      clear: '清空历史',
      clearTitle: '清空浏览历史',
      clearHint: '清空后无法恢复，之后的推荐也不再参考这些记录。',
      cleared: '已清空 {count} 条浏览记录',
      remove: '删除这条记录',
      empty: '还没有浏览记录，去看看感兴趣的作品吧。',
      emptyFiltered: '没有找到匹配的浏览记录',
      resetFilters: '重置筛选',
      filterLabel: '按内容类型筛选',
      searchLabel: '搜索浏览历史',
      searchPlaceholder: '搜索浏览过的作品标题',
      types: {
        ALL: '全部',
        VIDEO: '视频',
        MUSIC: '音乐',
        LITERATURE: '文学',
        GALLERY: '图集',
        GAME: '游戏'
      },
      loadFailed: '浏览历史加载失败',
      retry: '重试'
    },
    addresses: {
      title: '收货地址',
      description: '保存常用的收货信息，下单时直接选用。已下单的订单不受此处修改影响。',
      create: '新增地址',
      createTitle: '新增收货地址',
      editTitle: '编辑收货地址',
      edit: '编辑',
      delete: '删除',
      deleteTitle: '删除收货地址',
      deleteHint: '删除后不影响已经下过的订单——订单里存的是下单当时的收货信息。',
      empty: '还没有收货地址，添加一个就能下单了。',
      default: '默认',
      setDefault: '设为默认',
      setAsDefault: '设为默认地址',
      receiverName: '收货人',
      receiverPhone: '联系电话',
      province: '省/直辖市',
      city: '城市',
      district: '区/县（选填）',
      detail: '详细地址',
      postalCode: '邮政编码',
      loadFailed: '收货地址加载失败，请重试'
    },
    hero: {
      uidLabel: 'UID: {uid}',
      unknownLocation: '未知',
      emptyBio: '这个人很懒，没有写简介',
      viewProfile: '个人主页',
      changeBanner: '更换封面'
    },
    stats: {
      // AccountStatsCard 用的五项。作品不按分区拆（视频/图集/音乐各一格对多数用户
      // 就是几个 0），分区细分留给创作者中心。
      articles: '文章',
      posts: '动态',
      // 三种收藏的总和：作品 + 帖子 + 商品
      favorites: '收藏',
      likes: '获赞',
      followers: '粉丝'
    },
    profile: {
      unsetNickname: '未设置昵称',
      saveSuccess: '已保存',
      editable: {
        title: '基础资料',
        subtitle: '昵称、签名、生日等基础信息'
      },
      fields: {
        username: '用户名',
        usernameHint: '支持 {min}–30 位字母、数字、下划线或短横线',
        usernameLocked: '管理员当前已关闭自助修改用户名',
        nickname: '昵称',
        bio: '签名',
        bioPlaceholder: '介绍一下自己吧',
        bioHint: '最多 200 个字符',
        qq: 'QQ',
        qqPlaceholder: '选填',
        birthday: '生日',
        birthdayPlaceholder: '选择生日',
        privacy: '隐私',
        gender: '性别',
        race: '种族',
        racePlaceholder: '例如：创作者 / 自定义身份',
        location: '属地',
        locationPlaceholder: '例如：上海'
      },
      privacy: {
        public: '所有人可见',
        friends: '仅互关可见',
        private: '仅自己可见'
      },
      gender: {
        male: '男',
        female: '女',
        secret: '保密'
      },
      errors: {
        nicknameRequired: '请填写昵称',
        nicknameTooLong: '昵称最多 32 个字符',
        bioTooLong: '签名最多 200 个字符',
        saveFailed: '保存失败，请稍后重试',
        uploadFailed: '上传失败，请稍后重试'
      }
    },
    security: {
      showPassword: '显示密码',
      hidePassword: '隐藏密码',
      hero: {
        heading: '账号安全评分',
        title: '为了更好的保障您账号的安全',
        action: '建议继续完善：',
        prompt: '为了更好的保障您账号的安全，建议继续完善：',
        checklistLabel: '安全项清单',
        bindPhone: '绑定手机',
        bindEmail: '绑定邮箱',
        setPassword: '设置密码',
        bindQq: '绑定 QQ',
        allDone: '当前已完成全部基础安全项，账号安全状况良好。',
        riskLow: '低风险',
        riskMedium: '中风险',
        riskHigh: '高风险'
      },
      settings: {
        title: '账号设置',
        password: {
          label: '密码',
          desc: '安全性高的密码可以使帐号更安全',
          action: '修改密码'
        },
        email: {
          label: '邮箱',
          empty: '您还没有绑定邮箱',
          action: '更换邮箱',
          bind: '绑定邮箱',
          unavailable: '站点还没有配置邮件服务，暂时不能更换邮箱'
        },
        phone: {
          label: '手机',
          empty: '您还没有绑定手机',
          action: '绑定手机',
          changeAction: '更换手机'
        }
      },
      social: {
        title: '社交账号绑定',
        qq: {
          label: 'QQ',
          unbound: '未绑定',
          bind: '绑定',
          unbind: '解绑'
        },
        wx: {
          label: '微信',
          unbound: '未绑定',
          bind: '绑定',
          unbind: '解绑'
        }
      },
      password: {
        title: '修改密码',
        subtitle: '出于账号安全考虑，请定期更换密码',
        old: '当前密码',
        new: '新密码（8–64 位，含字母和数字）',
        confirm: '确认新密码',
        submit: '更新密码',
        cancel: '取消'
      },
      passwordSuccess: '密码已更新',
      emailDialog: {
        title: '更换邮箱',
        bindTitle: '绑定邮箱',
        hint: '验证码会发到新邮箱。邮箱可以用来找回密码，所以更换时要输入当前密码。',
        newEmail: '新邮箱',
        currentPassword: '当前密码',
        passwordRequired: '请输入当前密码',
        cancel: '取消',
        confirm: '确认更换',
        saving: '提交中...',
        changed: '邮箱已更换'
      },
      comingSoon: '即将开放',
      comingSoonHint: '该功能正在开发中，敬请期待。',
      sessions: {
        title: '登录设备与会话',
        subtitle: '查看当前账号的活跃登录会话，可随时远程下线异常或不再使用的设备。',
        refresh: '刷新',
        currentBadge: '当前设备',
        channelWeb: '网页端',
        channelNative: '移动客户端',
        issuedAt: '登录时间',
        expiresAt: '有效期至',
        signOut: '下线',
        signingOut: '下线中...',
        signOutOthers: '下线其他设备',
        signingOutOthers: '处理中...',
        confirmOthersTitle: '下线其他全部设备？',
        confirmOthersMessage: '这将立即退出除当前设备外的所有其他网页和移动端会话（共 {count} 个），不影响个人访问令牌。',
        confirmOthersAction: '确认下线',
        empty: '暂无活跃会话记录',
        revokeSuccess: '已将该设备下线',
        revokeOthersSuccess: '已下线其他全部设备',
        loadFailed: '活跃会话加载失败，请重试',
        revokeFailed: '下线该设备失败，请稍后重试',
        revokeOthersFailed: '下线其他设备失败，请稍后重试'
      },
      errors: {
        mismatch: '两次输入的密码不一致',
        changeFailed: '密码修改失败，请检查当前密码是否正确'
      }
    },
    growth: {
      level: {
        title: '当前等级',
        toNext: '升级还需要 {exp} 经验',
        loadFailed: '等级规则加载失败，刷新重试',
        empty: '管理员尚未配置等级规则',
        preview: '等级预览',
        maxed: '已满级'
      },
      tabs: {
        tasks: '经验任务',
        logs: '经验记录'
      },
      tasks: {
        title: '成长任务',
        subtitle: '完成任务获得经验和积分',
        daily: '每日任务',
        dailyHint: '每日可完成多次',
        recommended: '推荐任务',
        once: '一次性任务',
        done: '已完成',
        loadFailed: '成长任务加载失败，请重试',
        empty: '暂无任务'
      },
      expLog: {
        title: '最近经验记录',
        retentionHint: '仅展示近 {days} 天记录',
        loadFailed: '经验记录加载失败，请重试',
        empty: '近 30 天暂无经验记录'
      },
      rules: {
        title: '等级规则一览'
      }
    },
    wallet: {
      rechargeHistory: {
        title: '充值记录', empty: '暂无充值记录', failed: '充值记录加载失败',
        status: { CREATED: '未支付', PAID: '已支付', REFUNDED: '已退款', CLOSED: '已关闭', FAILED: '失败' }
      },
      summary: {
        balance: '余额',
        points: '积分'
      },
      actions: {
        recharge: '充值余额',
        earnPoints: '去赚积分'
      },
      pointsHint: '做任务赚积分',
      recharge: {
        record: '余额充值',
        title: '充值余额',
        presets: '快捷金额',
        amount: '充值金额（元）',
        amountHint: '0.01 至 50000 元，最多两位小数',
        notice: '充值提醒',
        payAmount: '支付 ¥{amount}',
        confirm: '去支付',
        success: '充值成功，余额已更新',
        received: '充值成功',
        receivedAmount: '¥{amount} 已到账',
        receiptHint: '款项已存入账户余额，可用于商城购物。',
        receivedAt: '到账时间',
        viewHistory: '查看余额明细',
        refreshBalance: '刷新余额与明细',
        updatingBalance: '正在更新余额与明细…',
        balanceRefreshFailed: '充值已到账，余额或明细暂未刷新。请刷新查看，无需再次付款。',
        pending: '充值尚未确认到账。若已付款，请刷新状态，请勿重复付款。',
        syncFailed: '暂时无法确认充值结果，请刷新状态重试，请勿重复付款。',
        refresh: '刷新充值状态',
        refreshing: '正在确认…',
        failed: '充值未完成'
      },
      tabs: {
        balance: '余额记录',
        points: '积分记录'
      },
      filter: {
        all: '全部',
        balance: '余额',
        points: '积分'
      },
      history: {
        title: '资金流水',
        loadFailed: '流水加载失败，请重试',
        empty: '暂无记录'
      }
    }
  },
  userHome: {
    loadFailed: '加载用户信息失败，请稍后重试',
    unsetBio: '这位用户还没有写个性签名',
    // 没有公开主页的两种账号：简介处显示这句说明
    restricted: {
      banned: '该用户已被封禁，主页与发布的内容已屏蔽',
      system: '系统账号：用来保存老站游客的评论，没有个人主页'
    },
    joinedAt: '{date} 加入',
    uid: 'UID',
    unknownLocation: '未知',
    actions: {
      follow: '关注',
      following: '已关注',
      message: '私信',
      editAccount: '用户中心',
      block: '屏蔽',
      unblock: '解除屏蔽',
      visitShop: '逛店铺',
      storefrontTitle: '{action} · {shop}',
      storefrontTitleWithCount: '{action} · {shop}（{count} 件商品）',
      storefrontProductCount: '{count} 件商品'
    },
    block: {
      confirmTitle: '屏蔽该用户',
      confirmMessage: '屏蔽「{name}」后，双方将无法互相关注、发表回复评论、互相提及或发送私信，已有的关注关系也会自动解除。',
      confirmAction: '确认屏蔽',
      blockedSuccess: '已屏蔽该用户',
      unblockedSuccess: '已解除屏蔽',
      blockFailed: '屏蔽失败，请稍后重试',
      unblockFailed: '解除屏蔽失败，请稍后重试',
      followBlocked: '由于屏蔽关系，无法关注该用户'
    },
    stats: {
      followers: '粉丝',
      following: '关注',
      likes: '获赞'
    },
    tabs: {
      label: '个人主页栏目',
      works: '作品',
      posts: '动态',
      favorites: '收藏',
      comments: '评论',
      followers: '粉丝'
    },
    // 收藏 tab 的分组，仅自己可见
    favoriteKinds: {
      articles: '作品',
      topics: '帖子',
      products: '商品'
    },
    worksFilter: {
      typeLabel: '按作品类型筛选',
      sortLabel: '作品排序方式',
      searchLabel: '搜索该作者的作品',
      searchPlaceholder: '搜索标题或标签',
      emptyFiltered: '该类型下还没有作品',
      emptySearch: '没有找到符合条件的作品',
      reset: '查看全部作品',
      sorts: {
        LATEST: '最新发布',
        VIEWS: '最多浏览',
        LIKES: '最多点赞'
      },
      types: {
        ALL: '全部',
        VIDEO: '视频',
        MUSIC: '音乐',
        GALLERY: '图集',
        GAME: '游戏',
        LITERATURE: '文学'
      }
    },
    commentOn: '评论于',
    viewOriginalWork: '查看原作品',
    commentedAction: '发表了评论',
    repliedAction: '回复了',
    empty: { works: '还没有发布作品', posts: '还没有发布动态', favorites: '还没有收藏内容', publicFavorites: '这位用户还没有公开的作品收藏', comments: '还没有发表评论', followers: '还没有粉丝', following: '还没有关注其他人' },
    privateList: { followers: '这位用户未公开粉丝列表', following: '这位用户未公开关注列表' },
    birthdayMonthDay: '生日 {month}月{day}日',
    loadMore: '加载更多'
  }
}
