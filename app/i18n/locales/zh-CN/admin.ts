/**
 * 管理后台文案。
 *
 * 与公开站文案完全隔离：管理员入口不会出现在普通访客侧栏，所以即便公开端
 * 没用某条 key，删它也不会影响访客 UI。
 *
 * 命名约定：
 *   - admin.brand            侧栏品牌名
 *   - admin.nav.*            侧栏分组 / 项目标题
 *   - admin.dashboard.*      仪表盘
 *   - admin.users.*          用户管理
 *   - admin.content.*        内容审核
 *   - admin.growth.*         成长体系
 *   - admin.system.*         系统配置
 *   - admin.common.*         多页复用（操作按钮等）
 */
export default {
  admin: {
    brand: '管理中心',
    nav: {
      groups: {
        overview: '总览',
        operations: '运营',
        rulesIncentives: '规则与激励',
        siteConfiguration: '站点配置',
        platform: '平台'
      },
      items: {
        dashboard: '仪表盘',
        users: '用户管理',
        content: '内容审核',
        growth: '成长体系'
      }
    },
    common: {
      refresh: '刷新',
      reload: '重新加载',
      save: '保存',
      cancel: '取消',
      confirm: '确认',
      delete: '删除',
      edit: '编辑',
      add: '新增',
      empty: '暂无数据',
      loading: '加载中...',
      pageInfo: '第 {page}/{total} 页 · 共 {count} 条',
      prev: '上一页',
      next: '下一页',
      keywordPlaceholder: '输入关键词搜索',
      noPermission: '当前账号无管理员权限',
      saveSuccess: '保存成功',
      deleteSuccess: '删除成功',
      operationSuccess: '操作成功',
      operationFailed: '操作失败'
    },
    dashboard: {
      title: '仪表盘',
      subtitle: '社区运营关键指标速览',
      stats: {
        totalUsers: '注册用户',
        totalContents: '资源总数',
        pendingReviews: '待审内容'
      }
    },
    users: {
      title: '用户管理',
      subtitle: '检索、调整角色 / 状态、修改余额与积分',
      columns: {
        id: 'ID',
        nickname: '昵称',
        username: '用户名',
        email: '邮箱',
        role: '角色',
        status: '状态',
        balance: '余额',
        points: '积分',
        createdAt: '注册时间',
        actions: '操作'
      },
      status: {
        active: '正常',
        banned: '封禁'
      },
      detail: {
        title: '用户详情',
        backToList: '返回列表',
        sectionProfile: '账号信息',
        sectionWallet: '资金调整',
        sectionGrowth: '成长干预'
      },
      form: {
        username: '用户名',
        password: '重置密码（留空不修改）',
        role: '角色',
        status: '状态',
        balanceLabel: '余额（直接覆盖）',
        pointsLabel: '积分（直接覆盖）',
        reason: '操作原因',
        reasonPlaceholder: '将写入流水审计，建议简明说明',
        adjustAmount: '调整数量（正负）',
        adjustType: '调整类型',
        adjustTypePoints: '积分',
        adjustTypeExperience: '经验'
      }
    },
    content: {
      title: '内容审核',
      subtitle: '查看与处理用户上传的资源',
      filters: {
        all: '全部',
        pending: '待审',
        published: '已发布',
        rejected: '已驳回'
      },
      columns: {
        id: 'ID',
        title: '标题',
        type: '类型',
        author: '作者',
        status: '状态',
        createdAt: '发布时间',
        actions: '操作'
      },
      review: {
        approve: '通过',
        reject: '驳回',
        reasonPlaceholder: '驳回原因（最多 500 字）',
        confirmTitle: '审核确认',
        confirmApprove: '确认通过该资源？',
        confirmReject: '确认驳回该资源？驳回后作者将收到通知。'
      }
    },
    growth: {
      title: '成长体系',
      subtitle: '维护等级、任务与签到规则',
      tabs: {
        levels: '等级',
        tasks: '任务',
        signin: '签到'
      },
      levels: {
        level: '等级',
        minExp: '所需经验',
        name: '称号',
        icon: '图标 URL',
        privileges: '特权（JSON 字符串）'
      },
      tasks: {
        taskCode: '任务标识',
        name: '名称',
        description: '说明',
        expReward: '经验奖励',
        pointsReward: '积分奖励',
        dailyLimit: '每日上限（0=不限）',
        type: '类型',
        typeDaily: '每日',
        typeOnce: '一次性',
        isActive: '启用'
      },
      signin: {
        dayNumber: '第 N 天',
        rewardPoints: '积分奖励',
        rewardExp: '经验奖励',
        extraReward: '额外奖励 JSON',
        isCycleEnd: '周期末',
        saveAll: '保存整套配置',
        replaceHint: '后端按整集替换：保存时会覆盖当前周期内全部配置。'
      }
    },
    system: {
      title: '系统设置',
      subtitle: '集中管理站点信息、功能模块、用户与内容策略等全局配置',
      reset: '重置',
      entries: {
        'user-policy': { title: '用户策略', desc: '注册、验证与默认账号规则' },
        'content-policy': { title: '内容策略', desc: '发布审核、评论、弹幕与上传限制' },
        'community-policy': { title: '社区策略', desc: '社区发帖、审核与浏览权限' },
        'mall-policy': { title: '商城策略', desc: '货币、积分兑换与交易规则' },
        'site-basics': { title: '站点基础', desc: '站点名称、品牌、备案与版权信息' },
        'feature-modules': { title: '功能模块', desc: '控制公开站点的内容模块入口' },
        storage: { title: '存储', desc: '上传、CDN 与对象存储配置' },
        mail: { title: '邮件', desc: '验证码与通知的 SMTP 服务配置' },
        'third-party-login': { title: '第三方登录', desc: '配置 QQ OAuth 登录与已有账号绑定' },
        announcement: { title: '公告', desc: '配置面向全站用户的公告内容' },
        maintenance: { title: '维护', desc: '配置维护模式与维护提示' }
      },
      sensitivePlaceholder: '出于安全已隐藏；留空表示不修改',
      status: { active: '已生效', presentation: '仅展示', planned: '规划中', restartRequired: '需重启' },
      statusHelp: { active: '保存后运行时生效。', presentation: '此项仅供展示，无法保存。', planned: '该功能尚未实现，当前只读。', restartRequired: '支持保存，但需要重启服务后生效。' },
      sections: {
        site_basic: { title: '站点基础', desc: '站点名称、Logo、备案与版权等基础信息' },
        feature_modules: { title: '功能模块', desc: '开关各内容模块，关闭后将从前台导航隐藏' },
        user_policy: { title: '用户与注册', desc: '注册开关、验证方式与默认账号策略' },
        content_policy: { title: '内容与审核', desc: '发布审核、评论、弹幕与上传限制' },
        community_policy: { title: '社区论坛', desc: '发帖、审核与浏览权限' },
        mall_policy: { title: '社区商城', desc: '货币、积分兑换与交易策略' },
        storage_config: { title: '上传与存储', desc: '存储方式、CDN 与对象存储凭证' },
        mail_config: { title: '邮件服务', desc: 'SMTP 发信配置（用于验证码 / 通知）' },
        announcement: { title: '公告与维护', desc: '全站公告与维护模式' }
      },
      fields: {
        site_basic: {
          siteName: '站点名称',
          siteUrl: '站点地址',
          logoUrl: 'Logo 链接',
          faviconUrl: 'Favicon 链接',
          slogan: '站点标语',
          description: '站点描述',
          keywords: 'SEO 关键词',
          icpBeian: 'ICP 备案号',
          policeBeian: '公安备案号',
          copyright: '版权信息',
          contactEmail: '联系邮箱'
        },
        feature_modules: {
          video: '视频',
          music: '音乐',
          gallery: '图集',
          literature: '文学',
          games: '游戏',
          community: '社区论坛',
          market: '社区商城',
          search: '搜索'
        },
        user_policy: {
          allowRegistration: '开放注册',
          requireEmailVerification: '注册需邮箱验证',
          allowGuestBrowse: '允许游客浏览',
          allowChangeUsername: '允许修改用户名',
          defaultRole: '默认角色',
          usernameMinLength: '用户名最小长度',
          passwordMinLength: '密码最小长度',
          defaultAvatarUrl: '默认头像链接'
        },
        content_policy: {
          requireReviewBeforePublish: '发布前需审核',
          allowComments: '开放评论',
          commentRequireReview: '评论需审核',
          allowDanmaku: '开启弹幕',
          sensitiveWords: '敏感词',
          maxUploadSizeMb: '单文件上限(MB)',
          allowedFileTypes: '允许的文件类型'
        },
        community_policy: {
          allowNewThreads: '允许发帖',
          threadRequireReview: '发帖需审核',
          allowGuestView: '游客可浏览',
          dailyPostLimit: '每日发帖上限',
          minLevelToPost: '发帖最低等级'
        },
        mall_policy: {
          mallEnabled: '启用商城',
          currencySymbol: '货币符号',
          pointsPerCurrency: '积分兑换比例',
          allowPointsPayment: '允许积分支付',
          minWithdrawAmount: '最低提现额',
          shippingFee: '默认运费'
        },
        storage_config: {
          storageType: '存储方式',
          cdnDomain: 'CDN 域名',
          maxImageSizeMb: '图片上限(MB)',
          allowedImageTypes: '允许的图片类型',
          bucket: 'Bucket',
          endpoint: 'Endpoint',
          region: '区域 (Region)',
          accessKeyId: 'AccessKey ID',
          accessKeySecret: 'AccessKey Secret'
        },
        mail_config: {
          smtpHost: 'SMTP 主机',
          smtpPort: 'SMTP 端口',
          smtpUsername: 'SMTP 账号',
          smtpPassword: 'SMTP 密码',
          fromAddress: '发件地址',
          fromName: '发件人名称',
          useSsl: '启用 SSL'
        },
        oauth_config: { qqEnabled: '启用 QQ 登录', qqAppId: 'QQ App ID', qqAppKey: 'QQ App Key', qqRedirectUri: 'QQ 回调地址' },
        announcement: {
          maintenanceMode: '维护模式',
          maintenanceNotice: '维护公告',
          announcementEnabled: '启用全站公告',
          announcementText: '公告内容',
          announcementLevel: '公告级别'
        }
      },
      help: {
        site_basic: { keywords: '多个关键词用英文逗号分隔' },
        content_policy: {
          sensitiveWords: '命中词将被拦截 / 替换；多个用英文逗号分隔',
          allowedFileTypes: '文件扩展名，用英文逗号分隔'
        },
        community_policy: { dailyPostLimit: '0 表示不限制' },
        mall_policy: { pointsPerCurrency: '多少积分兑换 1 单位货币' },
        announcement: { maintenanceMode: '开启后仅管理员可访问（需后端配合拦截）' }
      },
      opt: {
        role: { USER: '普通用户', EDITOR: '编辑' },
        storage: { local: '本地', '123pan': '123 云盘', oss: '阿里云 OSS', s3: 'AWS S3' },
        level: { info: '信息', warning: '警告', critical: '严重' }
      }
    }
  }
}
