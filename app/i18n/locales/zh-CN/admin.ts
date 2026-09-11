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
        taxonomy: '内容分类',
        forum: '论坛管理',
        reports: '举报中心',
        growth: '成长体系'
      },
      pendingCount: '{count} 条待处理'
    },
    forum: {
      title: '论坛管理',
      description: '帖子审核处置与版块运营',
      tabs: { topics: '帖子', boards: '版块', categories: '版块分类', applications: '版主申请' },
      topics: {
        filterLabel: '帖子状态筛选',
        filters: {
          all: '全部',
          PENDING: '待审核',
          PUBLISHED: '已发布',
          REJECTED: '已驳回',
          HIDDEN: '已隐藏',
          DELETED: '回收站'
        },
        keywordPlaceholder: '按标题搜索…',
        totalCount: '共 {count} 篇',
        columns: {
          id: 'ID',
          title: '标题',
          board: '版块',
          author: '作者',
          status: '状态',
          stats: '数据',
          createdAt: '发布时间',
          actions: '操作'
        },
        status: {
          PUBLISHED: '已发布',
          PENDING: '待审核',
          REJECTED: '已驳回',
          HIDDEN: '已隐藏',
          DELETED: '回收站'
        },
        statsCell: '{replies} 回复 · {views} 浏览',
        actions: {
          approve: '通过',
          reject: '驳回',
          view: '查看',
          pin: '置顶',
          feature: '精华',
          lock: '锁定',
          unlock: '解锁',
          hide: '隐藏',
          restore: '恢复',
          delete: '删除'
        },
        pinScopes: { NONE: '不置顶', BOARD: '版内置顶', GLOBAL: '全站置顶' },
        rejectTitle: '驳回帖子',
        rejectPlaceholder: '驳回原因（将通知作者）',
        reasonPlaceholder: '处置说明（选填，写入审计）',
        approveSuccess: '已通过并发布',
        rejectSuccess: '已驳回',
        pinned: { NONE: '已取消置顶', BOARD: '已在版内置顶', GLOBAL: '已全站置顶' },
        featuredOn: '已设为精华',
        featuredOff: '已取消精华',
        lockedOn: '已锁定，不能再回复',
        lockedOff: '已解锁，可以回复了',
        hideSuccess: '已隐藏',
        restoreSuccess: '已恢复',
        deleteSuccess: '已移入回收站',
        empty: '没有符合条件的帖子'
      },
      boards: {
        create: '新建版块',
        columns: {
          id: 'ID',
          board: '版块',
          slug: '标识',
          category: '分类',
          access: '门槛',
          sort: '排序',
          status: '状态',
          stats: '数据',
          actions: '操作'
        },
        status: { ACTIVE: '启用', HIDDEN: '停用' },
        uncategorized: '未分类',
        viewAccess: { PUBLIC: '公开阅读', SIGNIN: '登录可见', VIP: 'VIP 可见' },
        postAccess: { ALL: '任何人可发帖', SIGNIN: '登录可发帖', VIP: '仅 VIP 发帖', MODERATOR: '仅版主发帖' },
        statsCell: '{topics} 主题 · {replies} 回复 · {follows} 关注',
        edit: '编辑',
        form: {
          createTitle: '新建版块',
          editTitle: '编辑版块',
          slug: '标识（创建后不可改）',
          slugPlaceholder: '如 general-chat，小写字母/数字/连字符',
          name: '名称',
          description: '简介',
          icon: '图标（i-lucide-*）',
          sort: '排序值（小的在前）',
          status: '状态',
          category: '所属分类',
          viewAccess: '阅读门槛',
          postAccess: '发帖门槛',
          save: '保存',
          cancel: '取消'
        },
        createSuccess: '版块已创建',
        updateSuccess: '版块已更新',
        empty: '还没有版块'
      },
      categories: {
        create: '新建分类',
        columns: { id: 'ID', name: '名称', slug: '标识', sort: '排序', boards: '版块数', actions: '操作' },
        edit: '编辑',
        delete: '删除',
        deleteTitle: '删除分类',
        deleteHint: '删除分类「{name}」？该分类下的 {count} 个版块会变回未分类，版块本身不会被删除。',
        form: {
          createTitle: '新建分类',
          editTitle: '编辑分类',
          slug: '标识（创建后不可改）',
          slugPlaceholder: '如 pony-talk，小写字母/数字/连字符',
          name: '名称',
          sort: '排序值（小的在前）'
        },
        createSuccess: '分类已创建',
        updateSuccess: '分类已更新',
        deleteSuccess: '分类已删除',
        empty: '还没有版块分类'
      },
      applications: {
        statusFilterLabel: '申请状态筛选',
        filters: { PENDING: '待处理', APPROVED: '已批准', REJECTED: '已驳回', ALL: '全部' },
        count: '共 {count} 条',
        columns: {
          applicant: '申请人',
          board: '版块',
          reason: '申请理由',
          status: '状态',
          createdAt: '申请时间',
          actions: '操作'
        },
        status: { PENDING: '待处理', APPROVED: '已批准', REJECTED: '已驳回' },
        approve: '批准',
        reject: '驳回',
        approveTitle: '批准版主申请',
        rejectTitle: '驳回版主申请',
        decisionHint: '{user} 申请成为「{board}」的版主。',
        note: '处理备注（选填，写入审计）',
        empty: '没有符合条件的申请'
      },
      moderators: {
        action: '版主',
        title: '{board} · 版主',
        current: '现任版主',
        empty: '本版块还没有版主',
        grant: '任命',
        revoke: '移除',
        searchLabel: '搜索用户',
        searchHint: '输入昵称或用户名，从结果中任命版主'
      }
    },
    reports: {
      title: '举报中心',
      description: '作品、帖子、回复、评论与用户的举报统一在这里处置',
      statusFilterLabel: '举报状态筛选',
      typeFilterLabel: '举报目标类型筛选',
      statusFilters: { OPEN: '待处理', RESOLVED: '已处理', DISMISSED: '已驳回' },
      allTypes: '全部类型',
      columns: {
        id: 'ID',
        target: '被举报内容',
        reporter: '举报人',
        reason: '原因',
        status: '状态',
        handled: '处置',
        createdAt: '举报时间',
        actions: '操作'
      },
      reasons: {
        SPAM: '垃圾广告',
        ABUSE: '辱骂攻击',
        ILLEGAL: '违法违规',
        PORN: '色情低俗',
        OTHER: '其他'
      },
      status: { OPEN: '待处理', RESOLVED: '已处理', DISMISSED: '已驳回' },
      targetType: { ARTICLE: '作品', TOPIC: '帖子', REPLY: '回复', COMMENT: '评论', USER: '用户' },
      targetMissing: '内容已被删除',
      view: '查看',
      resolve: '处理完成',
      dismiss: '驳回举报',
      handleTitle: '处置举报',
      notePlaceholder: '处置备注（选填，记录在举报单上）',
      handledBy: '{name} · {time}',
      resolveSuccess: '举报已处理',
      muteAuthor: '同时禁言 {name}',
      muteDefaultReason: '举报受理后处置',
      muteSuccess: '已禁言该用户',
      alreadyMuted: '该用户已处于禁言中',
      muteDurationLabel: '禁言时长',
      mute1d: '1 天',
      mute3d: '3 天',
      mute7d: '7 天',
      mute30d: '30 天',
      muteForever: '永久',
      dismissSuccess: '举报已驳回',
      empty: '没有相关举报'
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
      clearSearch: '清除搜索',
      noPermission: '当前账号无管理员权限',
      saveSuccess: '保存成功',
      deleteSuccess: '删除成功',
      operationSuccess: '操作成功',
      operationFailed: '操作失败'
    },
    dashboard: {
      title: '仪表盘',
      subtitle: '社区运营、内容治理与平台状态总览',
      updatedAt: '更新于 {time}',
      stats: {
        totalUsers: '注册用户',
        totalUsersHint: '全站累计账号',
        totalContents: '资源总数',
        totalContentsHint: '包含全部内容状态',
        pendingReviews: '待审内容',
        pendingHint: '占全部内容 {rate}%',
        published: '已发布内容',
        publishedHint: '发布率 {rate}%'
      },
      status: { published: '已发布', pending: '待审核', rejected: '已驳回', draft: '草稿', archived: '已归档' },
      queue: {
        title: '审核待办',
        subtitle: '优先处理最新进入队列的投稿',
        openWorkbench: '进入审核工作台',
        author: '作者 #{id}',
        emptyTitle: '审核队列已清空',
        emptyHint: '当前没有等待处理的稿件'
      },
      health: {
        title: '内容治理概况',
        subtitle: '基于真实内容状态的即时快照',
        attention: '需要关注',
        normal: '运行正常',
        publishedRate: '发布率',
        pendingRate: '待审率',
        rejectedRate: '驳回率',
        inconsistent: '内容状态汇总与总数暂不一致，请刷新或检查历史数据。'
      },
      users: { title: '最新注册用户', subtitle: '按账号创建时间展示最近记录', manage: '管理全部用户' },
      quick: {
        title: '快捷管理',
        subtitle: '直接进入常用运营与平台配置模块',
        review: '内容审核',
        reviewHint: '处理投稿、查看媒体与审核历史',
        users: '用户管理',
        usersHint: '检索账号、调整角色与状态',
        growth: '成长体系',
        growthHint: '配置等级、任务与签到规则',
        storage: '对象存储',
        storageHint: '管理存储位置、凭据与连接测试'
      },
      contentTypes: { video: '视频', music: '音乐', literature: '文学', gallery: '图集', game: '游戏' }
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
      filterLabel: '稿件状态筛选',
      keywordPlaceholder: '按标题搜索…',
      totalCount: '共 {count} 篇',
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
    taxonomy: {
      title: '内容分类',
      description: '维护视频、音乐、文学、图集和游戏的子分类目录',
      typeFilter: '内容分区',
      allTypes: '全部分区',
      catalogHint: '分类目录由后台维护，停用分类会保留已有文章关联。',
      selectTypeFirst: '请先选择一个内容分区',
      loadFailed: '分类目录加载失败',
      saveFailed: '分类目录保存失败',
      newDimension: '新增分类维度',
      newDimensionHint: '维度用于表达一个独立的分类角度，例如题材、形式或长度。',
      editDimension: '编辑分类维度',
      editTerm: '编辑子分类',
      key: 'Key',
      nameZh: '中文名称',
      nameEn: '英文名称',
      descriptionField: '说明',
      selectionMode: '选择模式',
      single: '单选',
      multi: '多选',
      position: '排序',
      active: '启用',
      inactive: '已停用',
      terms: '子分类',
      addTerm: '新增子分类',
      noTerms: '这个维度还没有子分类',
      parent: '父分类',
      root: '顶级分类',
      childTerm: '子分类',
      empty: '没有分类维度',
      columns: { name: '名称', key: 'Key', parent: '父分类', position: '排序', status: '状态', actions: '操作' },
      dimensionCreated: '分类维度已创建',
      dimensionSaved: '分类维度已保存',
      termCreated: '子分类已创建',
      termSaved: '子分类已保存',
      types: { VIDEO: '视频', MUSIC: '音乐', LITERATURE: '文学', GALLERY: '图集', GAME: '游戏' }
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
        'download-policy': { title: '下载策略', desc: '下载登录要求与分档限流（标准用户 / 通行证）' },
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
        download_policy: { title: '下载策略', desc: '下载登录要求、标准用户与通行证用户的限流阈值' },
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
        download_policy: {
          requireLogin: '下载需登录',
          userPerMinute: '标准用户·每分钟',
          userPerHour: '标准用户·每小时',
          passPerMinute: '通行证用户·每分钟',
          passPerHour: '通行证用户·每小时',
          ipPerHour: '单 IP·每小时'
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
          mediaUploadProvider: '投稿媒体上传存储',
          mediaDeliveryMode: '投稿媒体交付方式',
          s3Endpoint: 'S3 兼容 Endpoint',
          s3Region: 'S3 区域 (Region)',
          s3Bucket: 'S3 Bucket',
          workerGatewayBaseUrl: 'Worker 网关地址',
          storageType: '头像与横幅存储方式',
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
        download_policy: {
          requireLogin: '关闭后游客也可下载（不建议）；限流是防盗链与批量抓取的核心闸门',
          ipPerHour: '跨账号维度：同一 IP 每小时下载总数上限，拦截多账号轮换抓取'
        },
        community_policy: { dailyPostLimit: '0 表示不限制' },
        mall_policy: { pointsPerCurrency: '多少积分兑换 1 单位货币' },
        storage_config: {
          mediaUploadProvider: '切换后只影响新建上传会话；已有会话继续使用创建时绑定的存储服务。凭据通过服务端环境变量配置。',
          mediaDeliveryMode: 'S3 预签名与 Worker 网关均为短期授权；Worker 模式需先部署品牌域名网关。',
          s3Endpoint: 'Cloudflare R2、MinIO、OSS/COS S3 兼容接口均可使用。',
          workerGatewayBaseUrl: '例如 https://bucket.eqmemory.cn，不包含对象路径。'
        },
        announcement: { maintenanceMode: '开启后仅管理员可访问（需后端配合拦截）' }
      },
      opt: {
        role: { USER: '普通用户', EDITOR: '审核员', MERCHANT: '商户', VIP: '会员', ADMIN: '管理员' },
        storage: { local: '本地', '123pan': '123 云盘', oss: '阿里云 OSS', s3: 'S3 兼容存储' },
        delivery: { local: '后端受控读取', s3Presign: 'S3 预签名地址', workerGateway: 'Cloudflare Worker 网关' },
        level: { info: '信息', warning: '警告', critical: '严重' }
      }
    }
  }
}
