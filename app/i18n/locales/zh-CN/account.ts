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
    title: '账号设置',
    greeting: '管理你的资料、安全和成长',
    greetingNamed: '你好，{name}',
    menu: {
      profile: '资料设置',
      security: '账号安全',
      growth: '我的等级',
      wallet: '我的资产',
      favorites: '帖子收藏'
    },
    hero: {
      uidLabel: 'UID: {uid}',
      unknownLocation: '未知',
      emptyBio: '这个人很懒，没有写简介',
      viewProfile: '个人主页',
      changeBanner: '更换封面'
    },
    stats: {
      // AccountStatsCard 用：6 个最常看的指标
      video: '视频',
      gallery: '图集',
      music: '音乐',
      posts: '动态',
      likes: '获赞',
      followers: '粉丝',
      // 以下 key 暂时保留供未来扩展：商品/话题/收藏/评论/资源总数
      resources: '作品',
      products: '商品',
      comments: '评论',
      favorites: '收藏'
    },
    profile: {
      unsetNickname: '未设置昵称',
      saveSuccess: '已保存',
      editable: {
        title: '基础资料',
        subtitle: '昵称、签名、生日等公开信息'
      },
      fields: {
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
        racePlaceholder: '例如：独角兽',
        location: '属地',
        locationPlaceholder: '例如：小马镇'
      },
      privacy: {
        public: '社交资料 所有人可见',
        friends: '社交资料 仅好友可见',
        private: '社交资料 仅自己可见'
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
      hero: {
        title: '为了更好的保障您账号的安全',
        action: '请您继续完善：',
        bindPhone: '绑定手机',
        bindEmail: '绑定邮箱',
        setPassword: '设置密码',
        bindQq: '绑定 QQ',
        allDone: '账号安全状况良好',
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
          action: '更换邮箱'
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
        new: '新密码（至少 6 位）',
        confirm: '确认新密码',
        submit: '更新密码',
        cancel: '取消'
      },
      passwordSuccess: '密码已更新',
      comingSoon: '即将开放',
      comingSoonHint: '该功能正在开发中，敬请期待。',
      errors: {
        tooShort: '密码至少 6 位',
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
        empty: '暂无任务'
      },
      expLog: {
        title: '最近经验记录',
        empty: '暂无经验记录'
      },
      rules: {
        title: '等级规则一览'
      }
    },
    wallet: {
      summary: {
        balance: '余额',
        points: '积分'
      },
      actions: {
        withdraw: '提现',
        recharge: '充值余额',
        buyPoints: '购买积分'
      },
      pointsHint: '做任务赚积分',
      comingSoon: '功能即将开放',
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
        empty: '暂无记录'
      }
    }
  },
  userHome: {
    loadFailed: '加载用户信息失败，请稍后重试',
    unsetBio: '这位用户还没有写个性签名',
    joinedAt: '{date} 加入',
    uid: 'UID',
    unknownLocation: '未知',
    actions: {
      follow: '关注',
      following: '已关注',
      message: '私信',
      editAccount: '用户中心'
    },
    stats: {
      followers: '粉丝',
      following: '关注',
      likes: '获赞',
      // resources 在 user/[id] stats 条里展示"作品总数"——聚合 video+music+gallery+game+article
      resources: '作品'
    },
    tabs: {
      works: '作品',
      posts: '动态',
      favorites: '收藏',
      comments: '评论',
      followers: '粉丝',
      // 兼容旧键 resources（其它地方还用着）
      resources: '作品',
      placeholder: '内容区即将上线'
    },
    commentOn: '评论于',
    loadMore: '加载更多'
  }
}
