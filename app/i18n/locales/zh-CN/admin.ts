/**
 * 管理后台各业务域的简体中文文案，与 en-US 保持相同键结构。
 */
export default {
  admin: {
    brand: '管理中心',
    reviewBrand: '审核中心',
    nav: {
      groups: {
        overview: '总览',
        content: '内容',
        community: '社区',
        operations: '运营',
        commerce: '商城',
        system: '系统'
      },
      items: {
        dashboard: '仪表盘',
        users: '用户管理',
        content: '内容审核',
        heroPicks: '分区精选',
        comments: '评论管理',
        catalog: '分类与标签',
        taxonomy: '内容分类',
        contentTags: '标签管理',
        contentSettings: '内容设置',
        recommendationMetrics: '推荐效果',
        forum: '论坛管理',
        reports: '举报中心',
        communitySettings: '社区设置',
        merchantApplications: '商户入驻',
        merchants: '店铺管理',
        products: '商品处置',
        evaluations: '评价处置',
        productCategories: '商品分类',
        orders: '订单总览',
        afterSales: '售后裁定',
        refunds: '退款核对',
        withdrawals: '提现打款',
        commerceSettings: '商城设置',
        growth: '成长体系',
        decorations: '装扮商城',
        contentPassPlans: '通行证套餐',
        siteSettings: '站点设置',
        serviceSettings: '服务接入'
      },
      pendingCount: '{count} 条待处理'
    },
    systemShop: {
      form: {
        name: '名称',
        description: '简介（选填）',
        pricePoints: '积分价',
        priceAmount: '余额价（元）',
        priceHint: '积分价与余额价至少填写一项；同时填写时买家可任选其一支付。',
        permanent: '永久',
        durationDays: '时长（天）',
        listed: '上架',
        sortOrder: '排序（越小越靠前）'
      },
      errors: {
        name: '请填写名称，最多 {max} 个字',
        pricePoints: '请输入 1 到 {max} 的整数',
        priceAmount: '余额价须大于 0，最多两位小数且不超过 100000 元',
        duration: '请输入 1 到 {max} 天',
        sortOrder: '请输入 0 到 9999 的整数'
      }
    },
    contentPassPlans: {
      title: '通行证套餐',
      description: '配置高级通行证套餐的时长、定价与上下架状态',
      create: '新建套餐',
      createTitle: '新建套餐',
      editTitle: '编辑套餐',
      created: '套餐已创建',
      updated: '套餐已保存',
      deleted: '已删除「{name}」',
      edit: '编辑',
      delete: '删除',
      deleteTitle: '删除套餐',
      deleteConfirm: '确定删除套餐「{name}」吗？删除后不可恢复。',
      deleteBlocked: {
        sold: '已有购买记录，仅支持下架',
        listed: '请先下架后再删除'
      },
      empty: '暂无通行证套餐',
      columns: {
        name: '套餐',
        rating: '分级',
        price: '价格',
        status: '状态',
        purchases: '已售次数'
      },
      status: {
        listed: '在售',
        unlisted: '未上架'
      },
      form: {
        rating: '分级',
        adultHint: '高级通行证仅面向年满 18 周岁的用户开放。'
      }
    },
    decorations: {
      title: '装扮商城',
      description: '管理平台自营头像框与头衔的样式、定价及上下架状态',
      create: '新建装扮',
      createTitle: '新建装扮',
      editTitle: '编辑装扮',
      created: '装扮已创建',
      updated: '装扮已保存',
      deleted: '已删除「{name}」',
      edit: '编辑',
      delete: '删除',
      deleteTitle: '删除装扮',
      deleteConfirm: '确定删除装扮「{name}」吗？删除后不可恢复。',
      deleteBlocked: {
        owned: '已有用户购买，仅支持下架',
        listed: '请先下架后再删除'
      },
      allKinds: '全部',
      empty: '暂无装扮商品',
      columns: {
        preview: '预览',
        name: '名称',
        price: '价格',
        status: '状态',
        owners: '拥有人数'
      },
      status: {
        listed: '在售',
        unlisted: '未上架'
      },
      form: {
        kind: '类型',
        kindFixed: '类型：{kind}（创建后不可修改）',
        image: '头像框图片',
        imageHint: '请上传正方形透明背景图（PNG 或 WebP），中心约 74% 区域显示头像，外圈为边框装饰。',
        uploadImage: '上传图片',
        changeImage: '更换图片',
        uploading: '上传中…',
        uploadFailed: '图片上传失败',
        titleText: '头衔文字',
        titleColor: '头衔颜色',
        preview: '预览'
      },
      errors: {
        title: '请填写头衔文字，最多 {max} 个字',
        color: '请输入 #RRGGBB 格式的颜色值',
        image: '请上传头像框图片'
      }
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
        reasonPlaceholder: '处置说明（选填，记入审计日志）',
        approveSuccess: '已通过并发布',
        rejectSuccess: '已驳回',
        pinned: { NONE: '已取消置顶', BOARD: '已在版内置顶', GLOBAL: '已全站置顶' },
        featuredOn: '已设为精华',
        featuredOff: '已取消精华',
        lockedOn: '帖子已锁定，禁止新回复',
        lockedOff: '帖子已解锁，恢复回复',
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
        viewAccess: { PUBLIC: '公开阅读', SIGNIN: '登录可见', VIP: '有效通行证可见' },
        postAccess: { ALL: '任何人可发帖', SIGNIN: '登录可发帖', VIP: '仅通行证持有者发帖', MODERATOR: '仅版主发帖' },
        statsCell: '{topics} 主题 · {replies} 回复 · {follows} 关注',
        edit: '编辑',
        form: {
          createTitle: '新建版块',
          editTitle: '编辑版块',
          slug: '标识（创建后不可修改）',
          slugPlaceholder: '如 general-chat，小写字母/数字/连字符',
          name: '名称',
          description: '简介',
          icon: '图标（i-lucide-*）',
          sort: '排序（越小越靠前）',
          status: '状态',
          category: '所属分类',
          viewAccess: '阅读门槛',
          postAccess: '发帖门槛',
          save: '保存',
          cancel: '取消'
        },
        createSuccess: '版块已创建',
        updateSuccess: '版块已更新',
        empty: '暂无版块'
      },
      categories: {
        create: '新建分类',
        columns: { id: 'ID', name: '名称', slug: '标识', sort: '排序', boards: '版块数', actions: '操作' },
        edit: '编辑',
        delete: '删除',
        deleteTitle: '删除分类',
        deleteHint: '确定删除分类「{name}」吗？其下 {count} 个版块将转为未分类，版块本身不会被删除。',
        form: {
          createTitle: '新建分类',
          editTitle: '编辑分类',
          slug: '标识（创建后不可修改）',
          slugPlaceholder: '如 pony-talk，小写字母/数字/连字符',
          name: '名称',
          sort: '排序（越小越靠前）'
        },
        createSuccess: '分类已创建',
        updateSuccess: '分类已更新',
        deleteSuccess: '分类已删除',
        empty: '暂无版块分类'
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
        decisionHint: '{user} 申请成为「{board}」版主。',
        note: '处理备注（选填，记入审计日志）',
        empty: '没有符合条件的申请'
      },
      moderators: {
        action: '版主',
        title: '{board} · 版主',
        current: '现任版主',
        empty: '当前版块暂无版主',
        grant: '任命',
        revoke: '移除',
        searchLabel: '搜索用户',
        searchHint: '输入昵称或用户名检索并任命版主'
      }
    },
    merchantApplications: {
      title: '商户入驻审核',
      description: '审核用户提交的开店申请，通过后自动开通店铺权限',
      empty: '暂无待处理的入驻申请',
      approve: '通过',
      reject: '驳回',
      approved: '已通过「{shop}」的入驻申请',
      rejected: '已驳回「{shop}」的入驻申请',
      rejectTitle: '驳回入驻申请',
      rejectHint: '请说明未通过的具体原因，申请人可在页面查看并修改后重提。',
      rejectReason: '驳回理由',
      reviewedBy: '审核人 UID {uid}',
      columns: {
        shopName: '店铺名称',
        intendedProducts: '主营商品说明',
        applicant: '申请人',
        review: '审核记录',
        actions: '操作'
      },
      status: { pending: '待审核', approved: '已通过', rejected: '已驳回', withdrawn: '已撤回' }
    },
    products: {
      title: '商品处置',
      description: '审核待上架商品，管理全站商品的信息修改、强制下架与删除',
      empty: '暂无符合条件的商品',
      approve: '通过',
      reject: '驳回',
      suspend: '强制下架',
      reinstate: '恢复',
      edit: '编辑',
      delete: '删除',
      confirm: '确认',
      approved: '已通过「{title}」',
      rejected: '已驳回「{title}」',
      suspended: '已强制下架「{title}」',
      reinstated: '已恢复「{title}」，商品已退回商户草稿箱',
      edited: '已保存「{title}」的修改',
      deleted: '已删除「{title}」',
      rejectTitle: '驳回商品',
      rejectHint: '请填写驳回原因，商户可根据说明修改后重新提交审核。',
      suspendTitle: '强制下架商品',
      suspendHint: '强制下架后商户无法自行上架，须由管理员恢复。请填写下架原因。',
      reason: '处置理由',
      editTitle: '修改商品',
      editHint: '管理员修改直接生效，不会变更商品当前上架状态或重新进入审核。',
      deleteTitle: '删除商品',
      deleteHint: '确定永久删除「{title}」及其全部规格吗？此操作不可撤销。',
      reviewedBy: '处置人 UID {uid}',
      merchantId: '商户 {id}',
      noSku: '无规格',
      skuSummary: '{total} 条规格 · {active} 条在售',
      view: '查看「{title}」的详情',
      imageCount: '{count} 张图',
      detail: {
        open: '详情',
        close: '关闭',
        mainImage: '主图',
        showcaseVideo: '主图视频',
        openImage: '在新标签页打开第 {index} 张原图',
        noImage: '暂无商品图片',
        reviewNote: '处置理由：{note}',
        skus: '规格（{count}）',
        skuImage: '图片',
        skuName: '规格名',
        price: '售价',
        originalPrice: '划线价',
        stock: '库存',
        unlimited: '不限量',
        state: '状态',
        active: '在售',
        inactive: '已停用',
        listedAt: '上架时间：{time}',
        reviewedAt: '处置时间：{time}',
        noDescription: '未填写商品详情'
      },
      columns: {
        product: '商品',
        merchant: '商户',
        skus: '规格',
        review: '处置记录',
        actions: '操作'
      },
      status: {
        draft: '草稿',
        in_review: '待审核',
        listed: '在售',
        rejected: '已驳回',
        delisted: '商户已下架',
        suspended: '已强制下架'
      },
      fields: {
        title: '商品标题',
        subtitle: '副标题',
        description: '商品详情',
        coverUrl: '封面图地址',
        category: '商品分类'
      },
      category: {
        none: '未分类',
        path: '{parent} / {name}',
        loading: '正在加载分类…',
        loadFailed: '分类加载失败，本次保存将保留商品原有分类。',
        retired: '原分类「{name}」已停用，当前已默认选为「未分类」，保存后将解除原分类关联。',
        missing: '原分类已被删除，当前已默认选为「未分类」。'
      }
    },
    evaluations: {
      title: '评价处置',
      description: '巡查全站商品评价与买家晒图，对违规内容执行屏蔽',
      tabsLabel: '评价状态筛选',
      totalCount: '共 {count} 条',
      searchPlaceholder: '搜索评价正文或掌柜回复…',
      focusLabel: '快捷筛选',
      focus: { all: '全部评价', negative: '1-2★ 差评', with_images: '带晒图' },
      filters: {
        label: '筛选条件',
        product: '商品：{name}',
        user: '买家：{name}',
        remove: '移除此筛选条件'
      },
      onlyThisBuyer: '仅看该买家评价',
      onlyThisProduct: '仅看该商品评价',
      empty: '没有符合条件的评价',
      visibility: { all: '全部', visible: '公开中', hidden: '已屏蔽' },
      columns: { evaluation: '评价内容', author: '买家', product: '所评商品', status: '状态与记录', actions: '操作' },
      authorUnknown: '（账号已注销）',
      anonymous: '匿名评价',
      imported: '旧站导入',
      systemDefault: '默认好评',
      systemDefaultPlaceholder: '买家超时未评价，系统自动生成默认好评',
      noContent: '仅评分，未填写评价内容',
      merchantReplyLabel: '掌柜回复',
      photoCount: '含 {count} 张买家晒图',
      productId: '商品 #{id}',
      hiddenBy: '处置人 UID {uid} · {date}',
      hiddenByActor: '{actor} 屏蔽于 {date}',
      hide: '屏蔽',
      unhide: '解除屏蔽',
      hideTitle: '屏蔽违规评价',
      hideHint: '屏蔽后该评价将从商品页隐藏且不计入评分；买家可在订单详情中查看屏蔽原因。',
      presetsLabel: '常见屏蔽原因',
      presets: {
        advertising: '包含广告、微信号或站外导流信息',
        abuse: '包含人身攻击、辱骂或恶意诋毁内容',
        astroturfing: '涉嫌恶意刷评、虚假交易或同行攻讦',
        inappropriateImage: '晒图包含违规、低俗或侵权内容',
        offTopic: '与所购商品无关的无意义灌水刷屏'
      },
      reason: '屏蔽理由',
      reasonHint: '必填，最多 200 字，买家可在订单详情中查看',
      hidden: '评价已屏蔽',
      unhidden: '已解除屏蔽，评价恢复公开'
    },
    categories: {
      title: '商品分类',
      description: '维护商城两级商品分类与前台展示状态',
      create: '新建分类',
      empty: '暂无商品分类',
      edit: '编辑',
      activate: '启用',
      deactivate: '停用',
      delete: '删除',
      created: '已创建「{name}」',
      updated: '已保存「{name}」',
      activated: '已启用「{name}」',
      deactivated: '已停用「{name}」，前台不再展示',
      deleted: '已删除「{name}」',
      deleteTitle: '删除分类',
      deleteHint: '删除分类「{name}」后，其下商品将归为未分类（商品本身不会删除），此操作不可撤销。若存在子分类，请先迁移或删除子分类。',
      columns: {
        name: '名称',
        slug: '标识',
        parent: '父分类',
        position: '排序',
        status: '状态',
        actions: '操作'
      },
      status: { active: '启用', inactive: '已停用' },
      form: {
        createTitle: '新建分类',
        editTitle: '编辑分类',
        slug: '标识（slug）',
        slugHint: '仅限小写字母、数字和连字符，用于生成分类链接，创建后建议保持稳定',
        slugInvalid: '标识需以小写字母或数字开头，只能含小写字母、数字和连字符',
        displayName: '名称',
        description: '描述',
        parent: '父分类',
        root: '作为顶层分类',
        position: '排序（越小越靠前）'
      }
    },
    commerce: {
      money: '¥{amount}',
      points: '{points} 积分',
      or: ' 或 ',
      none: '—',
      copy: '复制{label}',
      copied: '已复制{label}',
      copyFailed: '复制失败，请手动选中复制',
      unknownMerchant: '店铺 #{id}',
      unknownUser: '（账号已注销）',
      userId: 'UID {id}',
      payNo: '支付单号',
      channelTradeNo: '通道流水号',
      orderStatus: {
        PENDING_PAYMENT: '待付款',
        PAID: '待发货',
        SHIPPED: '已发货',
        FULFILLED: '已完成',
        CANCELLED: '已取消',
        REFUNDED: '已退款'
      },
      afterSaleType: { REFUND_ONLY: '仅退款', RETURN_AND_REFUND: '退货退款' },
      afterSaleStatus: {
        REQUESTED: '待店主答复',
        REJECTED: '店主已拒绝',
        ESCALATED: '待平台裁定',
        AWAITING_RETURN: '待买家寄回',
        RETURN_SHIPPED: '退货待签收',
        REFUNDING: '退款中',
        REFUNDED: '已退款',
        WITHDRAWN: '买家已撤回',
        CLOSED: '已关闭'
      },
      refundStatus: { PROCESSING: '处理中', SUCCEEDED: '已退回', FAILED: '退款失败', UNKNOWN: '结果不明' },
      paymentStatus: { CREATED: '待付款', PAID: '已收款', CLOSED: '已关闭', UNAPPLIED: '待退回', RETURNED: '已退回' },
      paymentStatusHint: {
        CREATED: '支付单已创建，尚未收到款项。',
        PAID: '款项已到账并完成订单结算。',
        CLOSED: '未收到款项，支付单已关闭。',
        UNAPPLIED: '款项到账时订单已关闭或已由其他方式付清，须原路退回买家。',
        RETURNED: '未入账款项已原路退回买家。'
      },
      paymentMethod: { POINTS: '积分', BALANCE: '余额', CASH: '在线支付' },
      actor: { BUYER: '买家', MERCHANT: '店主', ADMIN: '平台', SYSTEM: '系统' },
      merchantStatus: { ACTIVE: '经营中', SUSPENDED: '已暂停', CLOSED: '已关店' },
      merchantAction: { SUSPEND: '暂停经营', REACTIVATE: '恢复经营', CLOSE: '关店', CHANGE_TIER: '调整分级' },
      withdrawalStatus: { REQUESTED: '排队中', PROCESSING: '打款中', PAID: '已打款', REJECTED: '已驳回', CANCELLED: '已撤回' },
      payoutMethod: { ALIPAY: '支付宝', BANK_CARD: '银行卡' },
      timeline: {
        placed: '下单',
        requested: '提交申请',
        transition: '{from} → {to}',
        remark: '{status} · 记录',
        refundProgress: { RETRIED: '平台重新发起退款', FAILED: '退款失败', UNKNOWN: '退款结果不明' },
        empty: '暂无记录'
      }
    },
    afterSales: {
      title: '售后裁定',
      description: '裁定买家申请平台介入的售后纠纷，处理失败退款重试',
      filterLabel: '售后状态筛选',
      filters: { all: '全部' },
      totalCount: '共 {count} 件',
      empty: '没有符合条件的售后',
      emptyEscalated: '暂无待平台裁定的售后申请',
      decide: '裁定',
      view: '详情',
      back: '返回',
      close: '关闭',
      timeline: '处理记录',
      columns: {
        order: '订单号',
        merchant: '店铺',
        type: '类型',
        status: '状态',
        value: '退款金额',
        createdAt: '申请时间',
        dueAt: '处理期限',
        actions: '操作'
      },
      detail: {
        title: '售后 · 订单 {orderNo}',
        loadingTitle: '售后详情',
        loadFailed: '售后详情加载失败，请关闭后重试',
        escalatedHint: '买家对店主拒绝结果存在异议并申请平台介入。请核实双方说明后作出裁定：支持买家将继续执行退款或退货流程，驳回则关闭本次售后。'
      },
      fields: {
        order: '订单',
        buyer: '买家',
        merchant: '店铺',
        value: '退款金额',
        refundTo: '原路退回（{method}）',
        createdAt: '申请时间',
        dueAt: '当前期限',
        closedAt: '办结时间',
        reason: '买家申请原因',
        rejection: '店主拒绝理由',
        denial: '平台驳回理由',
        closing: '关闭说明',
        lastFailure: '最近失败原因'
      },
      return: {
        title: '退货物流',
        receiver: '收件人',
        address: '退货地址',
        tracking: '物流单号',
        shippedAt: '寄出时间：{time}',
        notShipped: '买家尚未寄出'
      },
      refunds: {
        title: '退款记录',
        empty: '暂无退款记录',
        unknownHint: '当前存在结果不明的退款记录。为避免重复退款，请勿直接重试，先前往「退款核对」凭通道流水号核实实际退款状态。',
        openDesk: '前往退款核对',
        processingHint: '退款处理中，等待支付通道返回结果。',
        failedHint: '退款请求未成功，款项尚未退回。排查并修复失败原因后可重新发起。',
        failureReason: '原因：{reason}',
        startedAt: '发起时间：{time}',
        finishedAt: '完结时间：{time}'
      },
      uphold: {
        action: '支持买家',
        confirm: '确认支持买家',
        refundOnly: '仅退款：确认后立即原路退回 {value}（{method}）。在线支付将调用支付通道，退款结果记录在下方退款明细中。',
        returnAndRefund: '退货退款：确认后向买家发送店铺退货地址，待店主确认收货（或超时自动确认）后原路退回 {value}；店铺未设置退货地址时直接发起退款。',
        note: '裁定说明（选填）',
        noteHint: '记入售后记录，买卖双方均可见'
      },
      deny: {
        action: '驳回',
        confirm: '确认驳回',
        hint: '驳回后本次售后即告关闭，驳回理由将展示给买家。',
        note: '驳回理由（必填）',
        noteHint: '请填写不支持本次售后申请的具体依据'
      },
      retry: {
        action: '重新发起退款',
        confirm: '确认重新发起',
        hint: '上次退款未成功，款项尚未退回。请先排查失败原因（如支付通道配置或通道拒绝原因），确认修复后再重新发起。'
      },
      upheld: {
        refunded: '已支持买家，款项已原路退回',
        awaitingReturn: '已支持买家，等待买家退回商品',
        refunding: '已支持买家，已发起退款，请查看退款记录'
      },
      denied: '已驳回，售后已关闭',
      retried: {
        refunded: '已重新发起退款，款项已原路退回',
        pending: '已重新发起退款，请查看退款记录'
      }
    },
    refunds: {
      title: '退款核对',
      description: '核对通道结果不明的退款、失败退款及异常待退收款',
      tabsLabel: '退款栏目',
      tabs: { unknown: '结果不明', failed: '退款失败', due: '待退回款项' },
      totalCount: '共 {count} 笔',
      banner: {
        unknown: {
          title: '结果不明的退款请勿直接重试',
          body: '退款请求已发出但未收到通道明确回执。由于易支付接口不支持退款单号幂等校验，直接重试可能导致重复退款。请先凭「通道流水号」在支付通道后台查询实际退款状态，再登记核对结果。'
        },
        failed: {
          title: '退款请求失败（款项未退回）',
          body: '支付通道已明确拒绝退款或通道尚未配置。排查修复后，售后退款可在对应售后详情中重新发起，未入账收款可在「待退回款项」中重新退回；若已在通道后台人工退款，请在此登记为「已在通道后台人工退款」。'
        },
        due: {
          title: '未入账的异常收款',
          body: '此类款项到账时订单已关闭或已通过其他方式结清，须原路退回买家。系统每 5 分钟自动执行一次原路退回；仅当自动退回失败且已在通道后台核实未退款时，再在此手动退回。'
        }
      },
      columns: {
        refund: '退款',
        order: '订单',
        payment: '收款',
        reason: '原因',
        createdAt: '发起时间',
        actions: '操作'
      },
      empty: { unknown: '暂无结果不明的退款', failed: '暂无失败的退款记录', due: '暂无待退回款项' },
      afterSaleLink: '查看售后',
      unappliedSource: '未入账收款退回',
      retryInAfterSale: '前往售后重试',
      retryInDue: '前往待退回款项',
      resolve: {
        action: '登记核对结果',
        title: '登记通道核对结果',
        warningTitle: '请先在支付通道后台核实流水状态',
        warning: '请凭下方通道流水号前往支付通道后台查询是否已产生退款记录。登记为「已退回」后关联售后与订单将立即办结且不可撤销，请核实准确后再提交。',
        refundNo: '退款单号',
        order: '订单号',
        value: '金额',
        reason: '原因',
        conclusion: '核对结果',
        options: {
          refunded: '已退回（通道后台已有退款记录）',
          refundedManually: '已在通道后台人工退款',
          notRefunded: '未退款（通道后台无退款记录）'
        },
        consequence: {
          refunded: {
            afterSale: '提交后关联售后办结、订单更新为「已退款」并通知买家，此操作不可撤销。',
            unapplied: '提交后该笔异常收款标记为「已退回」并通知买家，此操作不可撤销。'
          },
          notRefunded: {
            afterSale: '提交后可前往售后详情重新发起退款。',
            unapplied: '提交后可在「待退回款项」中重新发起退回。'
          }
        },
        note: '核对依据（必填）',
        noteHint: '请填写通道后台查询到的退款状态、时间或流水信息（最多 {max} 字）',
        confirm: '确认登记',
        done: {
          refunded: {
            afterSale: '已登记为已退回：{refundNo} 关联售后与订单已办结',
            unapplied: '已登记为已退回：{refundNo} 对应款项已办结'
          },
          notRefunded: {
            afterSale: '已登记为未退款，可前往售后详情重新发起退款',
            unapplied: '已登记为未退款，可在「待退回款项」中重新退回'
          }
        }
      },
      due: {
        columns: {
          payNo: '支付单号',
          order: '订单',
          amount: '金额',
          channelTradeNo: '通道流水号',
          paidAt: '到账时间',
          actions: '操作'
        },
        orderLink: '订单 #{id}',
        return: '退回',
        returnTitle: '手动原路退回款项',
        returnWarning: '系统每 5 分钟自动处理待退回款项。仅当自动退回失败，且已在支付通道后台核实该笔款项尚未退回时，再执行手动退回；若已存在结果不明的退款单，请先在「结果不明」栏目完成核对。',
        returnConfirm: '确认退回',
        returned: {
          succeeded: '已原路退回 {amount}',
          failed: '通道退款失败：{reason}。款项未退回，排查修复后可重试。',
          unknown: '退款结果不明，已转入「结果不明」栏目，请前往支付通道后台核实后登记结果。',
          processing: '退款请求已提交，等待支付通道返回结果。'
        }
      }
    },
    merchants: {
      title: '店铺管理',
      description: '管理入驻店铺的经营状态、抽成分级与结算资金',
      filterLabel: '店铺状态筛选',
      filters: { all: '全部' },
      totalCount: '共 {count} 家',
      empty: '没有符合条件的店铺',
      shopId: '店铺 #{id}',
      commission: '抽成 {percent}%',
      commissionUnknown: '抽成未知',
      orders: '订单',
      reasonRequired: '原因（必填）',
      reasonOptional: '原因（选填）',
      reasonHint: '记入店铺处置记录，店主可见',
      columns: {
        shop: '店铺',
        owner: '店主',
        status: '状态',
        tier: '分级与抽成',
        actions: '操作'
      },
      actions: {
        SUSPEND: {
          action: '暂停',
          title: '暂停「{name}」',
          hint: '暂停期间店铺商品全部下架、停止接单且不可编辑商品；已付款订单仍须正常发货并处理售后。后续可随时恢复经营。',
          confirm: '确认暂停',
          done: '已暂停「{name}」'
        },
        REACTIVATE: {
          action: '恢复',
          title: '恢复「{name}」的经营',
          hint: '恢复后店铺原在售商品将重新上架，恢复正常接单与商品编辑。',
          confirm: '确认恢复',
          done: '「{name}」已恢复经营'
        },
        CLOSE: {
          action: '关店',
          title: '关闭「{name}」',
          warningTitle: '关店为终态操作，关闭后不可恢复',
          hint: '关店后店铺永久停止经营：全部商品下架、停止接单，店主无法继续发货或处理售后；未完结售后按超时规则流转，未完成订单由平台介入处理。',
          acknowledge: '我已知晓关闭「{name}」后不可恢复',
          confirm: '确认关店',
          done: '已关闭「{name}」'
        }
      },
      tier: {
        action: '调整分级',
        title: '调整「{name}」的抽成分级',
        current: '当前：{tier}，{commission}',
        hint: '平台抽成仅针对在线支付与余额成交订单，积分支付订单免收抽成。',
        select: '新的分级',
        loadFailed: '分级加载失败，请稍后再试',
        confirm: '确认调整',
        done: '「{name}」已调整为{tier}'
      },
      detail: {
        action: '详情',
        title: '「{name}」',
        loadingTitle: '店铺 #{id}',
        loadFailed: '店铺信息加载失败，资金与处置记录仍可查看',
        owner: '店主 {name}',
        close: '关闭'
      },
      funds: {
        title: '结算资金',
        openDesk: '前往提现打款',
        available: '可提现',
        withdrawing: '提现中',
        withdrawn: '已提现',
        settledNet: '累计结算所得',
        settledOrders: '共 {count} 单',
        commission: '累计抽成',
        pending: '待结算',
        settledPoints: '累计结算积分',
        loadFailed: '资金加载失败，请稍后重试',
        hint: '可提现金额 = 累计结算所得 − 提现中 − 已提现。待结算包含运输中、售后处理中及确认收货未满 7 天的已付款订单；积分订单免收抽成，结算时全额划入店主账户。'
      },
      history: {
        title: '处置记录',
        empty: '暂无处置记录',
        loadFailed: '处置记录加载失败，请稍后重试'
      }
    },
    withdrawals: {
      title: '提现打款',
      description: '处理商户提现申请，线下转账后登记打款流水号或驳回申请',
      tabsLabel: '提现状态筛选',
      totalCount: '共 {count} 笔',
      empty: {
        REQUESTED: '暂无待打款的提现申请',
        PROCESSING: '暂无打款中的提现记录',
        PAID: '暂无已打款记录',
        REJECTED: '暂无已驳回记录',
        CANCELLED: '暂无店主撤回记录'
      },
      columns: {
        withdrawalNo: '单号',
        merchant: '店铺',
        amount: '金额',
        account: '收款账户',
        requestedAt: '申请时间',
        progress: '认领 / 办结时间',
        handler: '经办人',
        reference: '打款流水号',
        rejectReason: '驳回原因',
        actions: '操作'
      },
      progress: {
        processing: '开始打款 {time}',
        PAID: '已打款 {time}',
        REJECTED: '已驳回 {time}',
        CANCELLED: '已撤回 {time}'
      },
      handlerSelf: 'UID {id}（你）',
      takenByOther: '管理员 #{id} 正在打款（开始于 {time}）',
      start: '开始打款',
      continue: '继续打款',
      reject: {
        action: '驳回',
        title: '驳回提现 {withdrawalNo}',
        consequence: '驳回后本次提现关闭，冻结金额退回店铺可提现余额，店主可重新发起申请。驳回原因将展示给店主。',
        reason: '驳回原因（必填）',
        reasonHint: '请说明无法打款的原因，如收款户名与实名信息不符（最多 {max} 字，店主可见）',
        confirm: '确认驳回',
        done: '已驳回提现 {withdrawalNo}，金额已退回店铺可提现余额'
      },
      payout: {
        title: '打款 · {withdrawalNo}',
        warningTitle: '认领并查看完整收款账号',
        warning: '确认认领后提现单将进入「打款中」状态，店主无法撤回，仅限经办人本人登记打款结果或驳回。关闭弹窗不影响认领状态，后续可在「打款中」列表继续操作。',
        claim: '认领并查看收款账号',
        loading: '正在加载收款账户信息…',
        claimedHint: '当前由你经办打款，店主无法撤回，仅你本人可登记流水号或驳回。关闭弹窗不影响状态，后续可在「打款中」继续处理。',
        fields: {
          withdrawalNo: '单号',
          merchant: '店铺',
          amount: '金额',
          account: '收款账户',
          method: '收款方式',
          holder: '户名',
          accountNo: '完整账号',
          bank: '开户行'
        },
        funds: {
          title: '核对店铺资金',
          available: '可提现',
          withdrawing: '提现中',
          loading: '正在加载店铺资金…',
          failed: '未能获取店铺资金概览，不影响当前打款，可稍后前往店铺管理核对。',
          match: '店铺冻结提现金额与本单一致。',
          mismatch: '店铺当前提现中金额（{withdrawing}）与本单金额（{amount}）不一致，请先前往店铺管理核实资金明细后再打款。'
        },
        close: '关闭',
        back: '返回',
        toPaid: '已转账，登记流水号',
        toReject: '驳回',
        paid: {
          consequence: '提交后本单将办结为「已打款」并通知店主（店主可查看流水号）。此操作不可撤销，请确认线下转账已成功。',
          reference: '打款流水号或备注（必填）',
          referenceHint: '请填写支付宝或网银转账流水号，供店主查询与财务对账（最多 {max} 字）',
          confirm: '确认登记',
          done: '已登记打款：{withdrawalNo}'
        },
        rejectWarning: '请确认尚未向对方实际转账后再执行驳回；若已完成转账，请返回登记打款流水号。'
      }
    },
    orders: {
      title: '订单总览',
      description: '查看全站交易订单、物流进度与支付售后记录',
      filterLabel: '订单状态筛选',
      filters: { all: '全部' },
      totalCount: '共 {count} 张',
      empty: '没有符合条件的订单',
      notFound: '没有订单号为 {orderNo} 的订单',
      searchPlaceholder: '输入订单号精确查找',
      filtersLabel: '筛选条件',
      merchantFilter: '店铺：{name}',
      removeFilter: '移除此筛选条件',
      view: '详情',
      unpaid: '未付款',
      itemsOne: '{title} · 共 {count} 件',
      itemsMore: '{title} 等 · 共 {count} 件',
      refundsDue: '待退回款项',
      refundsDueCount: '待退回款项（{count}）',
      columns: {
        order: '订单号',
        merchant: '店铺',
        items: '商品',
        buyer: '买家',
        total: '金额',
        status: '状态',
        actions: '操作'
      },
      detail: {
        title: '订单详情',
        drawerSubtitle: '查看商品明细、收货物流与支付售后记录',
        closeDrawer: '关闭订单详情',
        buyerUnknown: '（账号已注销）',
        back: '返回订单列表',
        missing: '未找到该订单',
        orderNo: '订单号',
        merchant: '店铺',
        buyer: '买家',
        total: '合计',
        paymentMethod: '付款方式',
        createdAt: '下单时间',
        paidAt: '付款时间',
        cancelled: '已取消',
        lines: '商品明细（共 {count} 件）',
        lineSku: '规格：{sku}',
        timeline: '订单记录',
        shipment: {
          title: '收货与物流',
          receiver: '收货人',
          address: '地址',
          tracking: '物流',
          shippedLabel: '发货时间',
          shippedAt: '发货时间：{time}',
          notShipped: '尚未发货',
          note: '发货备注',
          confirmedAt: '确认收货',
          none: '未记录收货信息（历史订单）'
        },
        payments: {
          title: '现金收款',
          paidLabel: '到账时间',
          paidAt: '到账时间：{time}',
          toDue: '前往待退回款项',
          empty: '暂无在线支付记录'
        },
        afterSales: {
          title: '售后',
          createdAt: '申请时间：{time}',
          decide: '前往裁定',
          view: '查看售后',
          empty: '暂无售后记录'
        },
        refunds: {
          title: '退款',
          forAfterSale: '售后退款',
          forUnapplied: '未入账收款退回',
          startedAt: '发起时间：{time}',
          finishedAt: '完结时间：{time}',
          failureReason: '原因：{reason}',
          toDesk: '前往退款核对',
          empty: '暂无退款记录'
        }
      }
    },
    comments: {
      title: '评论管理',
      description: '检索并管理全站作品评论与删除记录',
      tabsLabel: '评论状态',
      tabs: { visible: '可见', pending: '待审核', deleted: '已删除' },
      totalCount: '共 {count} 条',
      searchPlaceholder: '搜索评论内容',
      columns: { comment: '评论', author: '作者', article: '所在作品', createdAt: '发表时间', deletion: '删除记录', actions: '操作' },
      filters: {
        label: '筛选条件',
        article: '作品：{name}',
        user: '作者：{name}',
        remove: '移除此筛选条件'
      },
      onlyThisUser: '仅看该作者评论',
      onlyThisArticle: '仅看该作品评论',
      legacyGuest: '老站游客',
      reply: '回复',
      parentFloor: '原楼层',
      parentFallback: '回复评论 #{id}',
      parentDeleted: '原评论已删除',
      replyToUser: '回复 {name}',
      replies: '{count} 条回复',
      likes: '{count} 赞',
      untitled: '（无标题）',
      deletedBy: '{name} 删除于 {time}',
      legacyDeleted: '历史归档删除（无后台操作记录）',
      unknownModerator: '已注销账号',
      approve: '通过',
      approved: '评论已通过审核并公开显示',
      delete: '删除',
      deleted: '已删除 {count} 条评论',
      empty: { visible: '没有符合条件的评论', pending: '暂无待审核评论', deleted: '暂无已删除评论' },
      deleteDialog: {
        title: '删除评论',
        withReplies: '该评论为顶层楼层，删除后其下 {count} 条回复将一并删除。',
        presetsLabel: '常见原因',
        presets: {
          abuse: '人身攻击或辱骂他人',
          advertising: '广告或引流',
          flooding: '刷屏或无意义内容',
          spoiler: '未提示的剧透',
          illegal: '违法违规内容'
        },
        reason: '删除原因',
        reasonHint: '必填，删除原因将通过系统通知发送给评论作者',
        confirm: '删除'
      }
    },
    sanctions: {
      title: '禁言',
      description: '被禁言用户在期限内无法发帖、回复和发表评论，到期自动解除',
      durationLabel: '禁言时长',
      duration: { days: '{count} 天', forever: '永久' },
      reason: '禁言原因',
      reasonHint: '用户尝试发言时将展示此原因',
      mute: '禁言',
      remute: '重新禁言',
      remuteHint: '将覆盖当前生效的禁言记录，时长自当前时间重新计算',
      unmute: '解除禁言',
      muted: '已禁言',
      unmuted: '已解除禁言',
      activeUntil: '禁言中，{time} 解除',
      activeForever: '永久禁言中，需手动解除',
      activeReason: '原因：{reason}',
      notMuted: '当前未禁言',
      protectedAccount: '管理员与审核员账号不可在此禁言',
      self: '不能禁言自己',
      history: '处置记录',
      historyEmpty: '暂无处置记录',
      record: { days: '禁言 {count} 天', forever: '永久禁言' },
      recordMeta: '{time} · 操作人 {operator}',
      noReason: '未填写原因',
      state: { active: '生效中', revoked: '已解除', expired: '已到期' }
    },
    reports: {
      title: '举报中心',
      description: '集中处理针对作品、帖子、回复、评论及用户的违规举报',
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
      notePlaceholder: '处置备注（选填，记入举报单）',
      noteRequired: '处置说明（必填）',
      targetActions: {
        deleteComment: {
          label: '同步删除该评论',
          hint: '若为顶层楼层，其下回复将一并删除；处置说明将通知评论作者。',
          success: '举报已处理，评论已删除'
        },
        deleteReply: {
          label: '同步删除该回复',
          hint: '该回复下的楼中楼将一并删除，处置说明记入论坛管理日志。',
          success: '举报已处理，回复已删除'
        },
        hideTopic: {
          label: '同步隐藏该帖子',
          hint: '帖子将从论坛前台隐藏（可在论坛管理中恢复），处置说明记入管理日志。',
          success: '举报已处理，帖子已隐藏'
        }
      },
      articleHint: '作品下架与删除请前往内容审核台操作',
      openReviewDesk: '打开审核台',
      handledBy: '{name} · {time}',
      resolveSuccess: '举报已处理',
      muteAuthor: '同时禁言 {name}',
      muteDefaultReason: '举报受理后处置',
      muteSuccess: '已禁言该用户',
      alreadyMuted: '该用户已处于禁言中',
      dismissSuccess: '举报已驳回',
      empty: '暂无相关举报记录'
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
      subtitle: '查看全站核心数据、内容审核队列与商城待办事项',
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
        subtitle: '待人工审核的新投稿与修订稿',
        openWorkbench: '进入审核工作台',
        author: '作者 #{id}',
        emptyTitle: '审核队列已清空',
        emptyHint: '当前暂无待审核稿件'
      },
      health: {
        title: '内容状态分布',
        subtitle: '全站各状态作品占比统计',
        attention: '需要关注',
        normal: '运行正常',
        publishedRate: '发布率',
        pendingRate: '待审率',
        rejectedRate: '驳回率',
        inconsistent: '内容状态汇总与总数暂不一致，请刷新或检查历史数据。'
      },
      users: { title: '最新注册用户', subtitle: '最近注册的社区账号', manage: '管理全部用户' },
      quick: {
        title: '快捷管理',
        subtitle: '常用管理模块与待办事项入口',
        review: '内容审核',
        reviewHint: '处理投稿、查看媒体与审核历史',
        users: '用户管理',
        usersHint: '检索账号、调整角色与状态',
        growth: '成长体系',
        growthHint: '配置等级、任务与签到规则',
        storage: '对象存储',
        storageHint: '管理存储位置、凭据与连接测试',
        afterSales: '售后裁定',
        afterSalesHint: '处理申请平台介入的售后纠纷',
        afterSalesPending: '{count} 件售后待平台裁定',
        afterSalesClear: '暂无待裁定的售后',
        refunds: '退款核对',
        refundsHint: '核对结果不明与失败的退款记录',
        refundsPending: '{count} 笔退款结果不明，需前往通道核实',
        refundsClear: '暂无结果不明的退款',
        withdrawals: '提现打款',
        withdrawalsHint: '处理商户提现申请并登记打款流水',
        withdrawalsPending: '{count} 笔提现申请待打款',
        withdrawalsClear: '暂无待打款的提现'
      },
      contentTypes: { video: '视频', music: '音乐', literature: '文学', gallery: '图集', game: '游戏' }
    },
    users: {
      title: '用户管理',
      subtitle: '检索全站账号，管理用户角色、状态及账户资产',
      totalCount: '共 {count} 人',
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
        banned: '封禁',
        system: '系统账号'
      },
      detail: {
        title: '用户详情',
        backToList: '返回列表',
        viewComments: '查看历史评论',
        viewPublicProfile: '公开主页',
        systemAccount: '该账号为系统内置占位账号（用于归档历史游客评论等场景），不对应真实用户，不支持登录或修改资料。',
        sectionProfile: '账号信息',
        sectionWallet: '账户余额与积分覆写',
        sectionWalletHint: '此处填写的数值将直接覆盖用户当前余额与积分；如需按差额增减，请使用右侧「积分与经验增减」。',
        sectionGrowth: '积分与经验增减',
        sectionGrowthHint: '输入正负数值增减积分或经验值，系统将自动重算等级并记录审计流水。'
      },
      confirm: {
        profileTitle: '确认变更账号状态或权限',
        banMessage: '确定要封禁账号「{name}」吗？封禁后该用户将被限制登录与互动。',
        promoteAdminMessage: '确定将「{name}」提升为系统管理员（ADMIN）吗？管理员拥有全站配置与资金处置权限。',
        walletTitle: '确认覆盖账户资产',
        walletMessage: '即将直接覆盖该用户的账户数值：余额 {oldBalance} → {newBalance}，积分 {oldPoints} → {newPoints}。确认继续吗？'
      },
      form: {
        username: '用户名',
        password: '重置密码（留空不修改）',
        role: '角色',
        status: '状态',
        balanceLabel: '余额（直接覆盖）',
        pointsLabel: '积分（直接覆盖）',
        reason: '操作原因',
        reasonPlaceholder: '记入审计流水，请简要说明原因',
        adjustAmount: '调整数量（正负）',
        adjustType: '调整类型',
        adjustTypePoints: '积分',
        adjustTypeExperience: '经验'
      }
    },
    heroPicks: {
      title: '分区精选',
      description: '配置各内容分区顶部推荐位作品、展示顺序与编辑推荐语',
      channelTabsLabel: '选择内容分区',
      addWork: '添加推荐作品',
      slotSummary: '已设 {picked}/{max} 篇 · Hero 首屏 {slots} 席',
      ruleHint: '{channel}分区顶部推荐位优先按顺位展示前 {slots} 篇可见作品；不足 {slots} 篇或作品不可见时，自动由分区热门作品补齐。',
      emptyTitle: '{channel}分区暂未设置编辑精选',
      emptyDescription: '当前顶部推荐位默认按分区热度自动展示前 {slots} 篇作品，点击下方按钮可手动指定推荐作品与推荐语。',
      primarySlot: '首屏 #{position}',
      reserveSlot: '顺位 #{position}',
      moveUp: '上移顺位',
      moveDown: '下移顺位',
      remove: '移出精选',
      authorSummaryPrefix: '作者简介：',
      unavailableBadge: '当前不可见',
      unavailableHint: '该作品已被设为非公开、下架或作者账号受限，前台推荐位将自动跳过此作品。',
      recommendationLabel: '编辑推荐语',
      recommendationPlaceholder: '填写推荐语，将展示在分区顶部推荐卡片上（留空则显示作者原简介）',
      recommendationHint: '独立于作者作品简介，移出精选时自动清除',
      unsavedHint: '当前有未保存的顺位或推荐语修改',
      upToDateHint: '当前配置已保存（版本 v{version}）',
      resetChanges: '放弃修改',
      save: '保存精选配置',
      saving: '正在保存…',
      saved: '分区精选配置已保存',
      loadFailed: '分区精选加载失败',
      saveFailed: '分区精选保存失败',
      searchFailed: '候选作品检索失败',
      conflictHint: '当前分区的精选配置已被其他编辑更新，请重新加载最新版本后再编辑。',
      reloadLatest: '重新加载最新版本',
      picker: {
        title: '挑选{channel}推荐作品',
        description: '仅检索该分区已发布作品，每个分区最多配置 {max} 篇精选顺位。',
        searchPlaceholder: '输入作品标题搜索…',
        searchAction: '搜索',
        fullHint: '当前分区已达 {max} 篇上限，如需加入新作品请先移除现有条目。',
        empty: '没有找到符合条件的已发布作品',
        select: '选入',
        alreadyPicked: '已选入'
      },
      discardDialog: {
        title: '放弃未保存的改动？',
        message: '当前分区还有未保存的精选编排或推荐语修改，继续切换或刷新将丢失这些改动。',
        confirm: '放弃并继续'
      }
    },
    content: {
      title: '内容审核',
      description: '审核新投稿与作品修订稿，管理已发布作品的修订、下架与删除',
      filterLabel: '内容筛选',
      keywordPlaceholder: '按标题搜索…',
      totalCount: { queue: '待审 {count} 篇', works: '共 {count} 篇' },
      views: { queue: '待审队列', all: '全部作品', published: '已发布', rejected: '已驳回' },
      columns: {
        id: 'ID', title: '标题', type: '类型', subject: '送审内容', author: '作者', status: '状态',
        submittedAt: '提交时间', updatedAt: '更新时间', actions: '操作'
      },
      subject: { SUBMISSION: '新投稿', REVISION: '修订稿' },
      revisionStatus: { DRAFT: '有未提交的修订稿', IN_REVIEW: '修订稿待审', REJECTED: '修订稿被驳回' },
      actions: { review: '审核', open: '打开' },
      untitled: '未命名稿件',
      noSummary: '作者未填写简介',
      queueEmpty: '当前暂无待审核稿件',
      loadingDetail: '正在加载审核台…',
      feedback: {
        approved: '《{title}》已通过，作品已公开',
        rejected: '《{title}》已驳回，已通知作者',
        revisionApproved: '《{title}》的修订稿已通过，线上内容已更新',
        revisionRejected: '《{title}》的修订稿已驳回，线上版本保持不变',
        takenDown: '《{title}》已下架并退回作者',
        deleted: '《{title}》已删除',
        revised: '审核员修订已保存，并记入审核历史'
      },
      review: {
        reasonDialog: {
          category: '原因分类',
          reason: '处理说明（通知作者）',
          reasonPlaceholder: '请说明具体问题位置及修改建议',
          flaggedChaptersPrefix: '涉及待修改章节：{chapters}\n具体说明：',
          cancel: '取消',
          reject: { title: '驳回稿件', hint: '驳回《{title}》后稿件将退回作者修改，处理说明将通过通知发送给作者。', confirm: '确认驳回' },
          rejectRevision: { hint: '驳回《{title}》的修订稿后线上版本保持不变，作者可根据说明修改后重新提交审核。' },
          takeDown: { title: '下架退回', hint: '下架《{title}》后作品将立即从前台隐藏并退回作者，作者修改后可重新提交审核。', confirm: '确认下架' },
          delete: { title: '删除作品', hint: '永久删除《{title}》及其修订稿，删除后不可恢复，处理说明将发送给作者。', confirm: '确认删除' },
          codes: {
            CONTENT_QUALITY: '内容质量', COPYRIGHT: '版权 / 搬运', COMMUNITY_RULES: '违反社区规范', MISSING_INFORMATION: '资料不完整',
            MEDIA_QUALITY: '媒体质量', BROKEN_LINK: '资源失效', SPAM: '广告 / 垃圾内容', DUPLICATE: '重复投稿', AUTHOR_REQUEST: '作者申请'
          }
        },
        workbench: {
          rootLabel: '稿件审核台',
          back: '返回列表',
          eyebrow: '内容审核',
          editTitle: '审核员修订',
          version: '版本 {version}',
          queueRemaining: '队列剩余 {count} 篇',
          startEditing: '修订',
          takeDown: '下架退回',
          delete: '删除',
          pending: { SUBMISSION: '新投稿待审', REVISION: '修订稿待审', none: '没有待审内容' },
          versions: { label: '预览版本', proposed: '修订稿（送审）', current: '线上版本' },
          lastRejection: '上次驳回原因：{reason}',
          decision: {
            SUBMISSION: { heading: '审核结论', hint: '通过后作品立即公开；驳回后稿件退回作者并发送通知。' },
            REVISION: { heading: '修订稿审核结论', hint: '通过后修订稿将更新至线上版本；驳回则线上版本保持不变。' },
            reject: '驳回',
            approve: '通过'
          }
        },
        changes: {
          heading: '本次修订变更摘要',
          hint: '以下为相对于线上版本的变更项，可切换版本对比详情。',
          none: '修订稿与线上版本内容一致。',
          separator: '、',
          colon: '：',
          andMore: '{names} 等 {count} 项',
          fromTo: '「{before}」→「{after}」',
          changed: '有改动',
          reordered: '顺序调整',
          added: '新增 {count}',
          removed: '删除 {count}',
          modified: '修改 {count}',
          title: '标题', summary: '简介', body: '正文', cover: '封面', tags: '标签', taxonomy: '分类', downloads: '下载权限',
          rating: '内容分级', visibility: '可见范围', details: '作品信息',
          fields: { albumTitle: '专辑名', albumArtist: '专辑艺人', releaseDate: '发行日期', layoutStyle: '排版方式', developer: '开发者', engine: '引擎' },
          units: { episode: '视频分集', track: '曲目', image: '图集图片', release: '游戏版本', chapter: '章节' }
        },
        preview: {
          coverAlt: '作品封面',
          coverEmpty: '未设置封面',
          body: '正文',
          introduction: '作品介绍',
          bodyEmpty: '暂无正文内容',
          unavailable: '文件不可用',
          unavailableFile: '文件 #{id} 已不可用（处理中、已隔离或已删除）',
          video: { empty: '暂无视频分集' },
          music: { empty: '暂无音频曲目' },
          game: {
            developer: '开发者', engine: '引擎', releaseDate: '发行日期', empty: '暂无发行版本', unnamedRelease: '未标注版本',
            releasesHeading: '版本与下载资源核验',
            releasesSummary: '共 {releases} 个发行版本 · {packages} 个安装包 · {links} 条网盘链接',
            releaseResourceCount: '{packages} 个文件 · {links} 条链接',
            extraDownloads: '其他附加下载资源',
            showcaseHeading: '游戏展示媒体 ({count})',
            download: '下载', extractionCode: '提取码：{code}', noCode: '无提取码', noResources: '该版本未包含下载资源'
          },
          literature: {
            empty: '当前作品暂无章节', toc: '目录', chapterNumber: '第 {number} 章', words: '{count} 字',
            overview: '共 {chapters} 章 · {words} 字',
            changedCount: '变更 {count} 章',
            flaggedCount: '已标问题 {count} 章',
            onlyChanged: '仅看变更 ({count})',
            showToc: '展开目录 ({count})',
            hideToc: '收起目录',
            flagIssue: '标记待改',
            flagged: '已标问题',
            loadMoreChapters: '继续加载后续 {count} 章（剩余 {remaining} 章）',
            modes: { single: '单章审阅', stream: '连续流式审阅' },
            diff: {
              toggle: '对比线上改动',
              removed: '线上原段',
              added: '修订新段',
              expandUnchanged: '展开未改动的 {count} 段正文'
            },
            loading: '正在加载章节正文…', loadFailed: '章节正文加载失败', retry: '重试', emptyBody: '当前章节暂无正文内容',
            previous: '上一章', next: '下一章',
            marks: { added: '新增章节', rewritten: '正文修改', renamed: '标题修改' }
          }
        },
        inspector: {
          work: {
            eyebrow: '作品信息', cover: '作品封面（点击查看原图）', coverEmpty: '未设置封面',
            coverUnavailable: '封面文件 #{id} 已不可用', summaryEmpty: '未填写作品简介'
          },
          specs: {
            unset: '未填写',
            platforms: '支持平台',
            developer: '开发团队',
            engine: '游戏引擎',
            releaseDate: '首发日期',
            releaseCount: '发行版本',
            releaseCountValue: '{count} 个版本',
            versions: '版本号',
            chapters: '章节数量',
            chapterCountValue: '{count} 章',
            wordCount: '全书字数',
            wordCountValue: '{count} 字',
            readingTime: '预计阅读',
            readingMinutesValue: '约 {minutes} 分钟',
            ebookPolicy: '电子书下载',
            albumTitle: '专辑名称',
            albumArtist: '专辑艺人',
            musicReleaseDate: '发行日期',
            tracks: '曲目数量',
            trackCountValue: '{count} 首',
            images: '图片数量',
            imageCountValue: '{count} 张',
            layoutStyle: '排版方式',
            layouts: { MASONRY: '瀑布流', GRID: '网格', SLIDESHOW: '幻灯片' },
            episodes: '视频分集',
            episodeCountValue: '{count} 集'
          },
          author: { eyebrow: '作者', publisherEyebrow: '发布账号', submissions: '名下作品', rejected: '已驳回' },
          basics: {
            eyebrow: '稿件属性', type: '类型', status: '作品状态', visibility: '可见范围', rating: '内容分级',
            createdAt: '创建时间', updatedAt: '更新时间', publishedAt: '发布时间', rejectionReason: '驳回原因：{reason}'
          },
          revision: {
            DRAFT: '作者正在编辑修订稿（未提交）', IN_REVIEW: '修订稿待审核', REJECTED: '修订稿已驳回，待作者修改',
            updatedAt: '修订稿更新于 {date}', submittedAt: '提交于 {date}'
          },
          checks: { eyebrow: '自动检查', okTitle: '基础检查通过', okDescription: '未检测到内容缺失或异常文件，内容质量与合规性请结合人工审阅判断。' },
          risk: {
            EMPTY_SUMMARY: { title: '缺少简介', description: '作品未填写简介，列表与分享卡片将缺少摘要展示，可提醒作者补充。' },
            MISSING_REQUIRED_MEDIA: { title: '缺少主体内容', description: '缺少核心媒体资源（如视频无分集、音乐无曲目、图集无图片或游戏无下载资源）。' },
            MEDIA_NOT_READY: { title: '有文件不可用', description: '部分引用文件仍在处理、处理失败或已被隔离（已在预览中标出），建议暂缓通过。' },
            NO_CHAPTER: { title: '没有章节', description: '文学作品至少需包含一个章节方可发布。' },
            unknownTitle: '需要人工确认',
            unknownDescription: '系统返回检查代码：{code}'
          },
          media: {
            eyebrow: '引用的文件', hint: '当前稿件引用的全部媒体与附件，点击文件名可查看。', empty: '暂无引用文件', fallback: '素材 #{id}',
            allRoles: '全部', expandAll: '展开全部 {count} 个文件', collapse: '收起列表'
          },
          roles: {
            COVER: '封面', GALLERY_IMAGE: '图集图片', GALLERY_THUMBNAIL: '图集缩略图', VIDEO: '视频', POSTER: '海报',
            SUBTITLE: '字幕', AUDIO: '音频', TRACK_COVER: '曲目封面', LYRICS: '歌词文件', GAME_PACKAGE: '游戏文件',
            BODY_IMAGE: '正文插图', ATTACHMENT: '附件', SOURCE: '来源材料', DOWNLOAD: '下载资源', PROMOTION: '宣传材料'
          },
          mediaStatus: { UPLOADING: '上传中', PROCESSING: '处理中', READY: '可用', FAILED: '处理失败', QUARANTINED: '已隔离', DELETED: '已删除' },
          note: { label: '内部审核备注', hint: '随审核结论归档，仅审核团队内部可见' },
          history: {
            eyebrow: '审核历史', empty: '暂无审核记录', reviewerFallback: '审核员 #{id}', internal: '内部：{note}', revision: '修订稿',
            actions: { APPROVE: '通过', REJECT: '驳回', REVISE: '审核员修订', TAKE_DOWN: '下架退回', DELETE: '删除' }
          }
        },
        moderatorEditor: {
          info: {
            eyebrow: '审核员修订', heading: '基本信息', hint: '直接修正线上展示内容（作者与作品类型不可更改），修订操作将记入审核历史。',
            title: '标题', rating: '内容分级', ratingHint: '影响读者浏览与年龄门禁', visibility: '可见范围', summary: '简介', tags: '标签', tagsHint: '用逗号分隔多个标签，最多 30 个', tagsLabel: '作品标签'
          },
          cover: {
            eyebrow: '封面', heading: '选择封面', selectedAlt: '当前选择的封面', empty: '不使用封面', groupLabel: '作品封面',
            none: '不使用封面', imageFallback: '图片 #{id}', noImages: '当前作品暂无可用作封面的图片',
            candidateCount: '可选图片 {count} 张'
          },
          downloads: {
            heading: '资源下载与权限控制',
            hint: '按文件或网盘链接设置下载门槛（允许 / 禁止 / 登录 / 评论 / 通行证），也可补充独立下载附件。'
          },
          media: { eyebrow: '文件', heading: '附件与引用', hint: '补充附加文件，或替换稿件中引用的媒体资源' },
          game: {
            developer: '开发团队',
            engine: '游戏引擎',
            releaseDate: '首发日期 (YYYY-MM-DD)',
            releaseDateInvalid: '请按 YYYY-MM-DD 格式填写日期'
          },
          music: {
            albumTitle: '专辑名称',
            albumArtist: '专辑艺人',
            releaseDate: '发行日期 (YYYY-MM-DD)'
          },
          gallery: {
            layoutStyle: '排版方式'
          },
          chapters: {
            heading: '章节内容修订',
            hint: '按章选择并修正章节标题或错漏字；仅修改过的章节会在保存时更新。',
            selectLabel: '选择要修订的章节',
            chapterTitle: '章节标题',
            loading: '正在加载章节内容…',
            loadFailed: '章节正文加载失败',
            modifiedBadge: '已修改',
            dirtyCount: '已修改 {count} 章'
          },
          body: { eyebrow: '正文', heading: '正文', literatureHeading: '作品介绍' },
          note: '修订说明',
          noteHint: '仅审核团队内部可见，请简要说明修改内容与原因',
          cancel: '取消',
          save: '保存修订'
        },
        downloadEditor: {
          batchLabel: '批量下载条件',
          batchApply: '应用到全部资源',
          ebookHint: '控制读者导出 EPUB / TXT / MOBI 电子书的下载门槛',
          linksHeading: '外部网盘链接权限',
          filesHeading: '站内资源与附加下载文件',
          expandAll: '展开全部 {count} 个下载文件',
          collapse: '收起列表',
          empty: '当前作品暂无可配置下载条件的资源文件，可点击上方按钮添加下载附件。'
        },
        mediaEditor: {
          attachments: {
            heading: '文章附件',
            hint: '添加说明文件、来源材料或下载资源。',
            role: '附件用途',
            add: '新增附件',
            replace: '更换附件',
            remove: '移除 {name}',
            empty: '暂无可编辑附件。原有主媒体不会在这里被删除。',
            expandAll: '展开全部 {count} 个附件',
            collapse: '收起列表'
          },
          references: {
            heading: '媒体引用',
            hint: '更换视频、音频、图片、字幕、歌词或游戏包；新文件必须与原文件类型一致。',
            undo: '撤销',
            replace: '更换文件',
            empty: '该稿件没有可替换的媒体引用。',
            expandAll: '展开全部 {count} 项媒体引用',
            collapse: '收起列表'
          },
          assetFallback: '素材 #{id}',
          willReplace: '将替换为素材 #{id}',
          role: { ATTACHMENT: '普通附件', SOURCE: '来源材料', DOWNLOAD: '下载资源', PROMOTION: '宣传材料' },
          kind: {
            IMAGE: '图片', VIDEO: '视频', AUDIO: '音频',
            SUBTITLE: '字幕', LYRICS: '歌词', ARCHIVE: '压缩包', DOCUMENT: '文档'
          },
          upload: {
            uploading: '正在上传 {name}…',
            done: '{name} 已上传，保存修订后生效',
            missingAsset: '上传完成但未返回素材 ID',
            failed: '文件上传失败',
            unsupported: '无法上传附件「{name}」：当前上传设置不允许该文件格式'
          }
        }
      }
    },
    recommendationMetrics: {
      scopeLabel: '展示范围', scopes: { ALL: '全部实际曝光', HOME: '首页', VIDEO: '视频', MUSIC: '音乐', GALLERY: '图集', LITERATURE: '文学', GAME: '游戏', LEGACY: '旧版统计' },
      title: '推荐效果',
      description: '查看首页及各分区个性化推荐的曝光、点击与点击率统计',
      rangeLabel: '统计时段',
      range: '近 {days} 天',
      period: '{from} ~ {to}',
      note: '统计口径：卡片至少 50% 区域可见满 1 秒或被点击记为一次曝光；按账号、自然日、分区与作品去重，点击归因至当日首次曝光理由。仅统计开启个性化推荐的登录用户，旧版统计单独保留。',
      impressions: '曝光',
      clicks: '点击',
      clickRate: '点击率',
      byReason: '按推荐理由',
      daily: '每日明细',
      empty: '所选时段暂无统计数据',
      columns: {
        date: '日期',
        reason: '推荐理由',
        impressions: '曝光',
        clicks: '点击',
        clickRate: '点击率'
      },
      reasons: {
        FOLLOWING: '关注的创作者',
        INTEREST: '兴趣标签',
        SIMILAR: '看过的人也在看',
        TITLE: '同一系列（标题相近）',
        TRENDING: '近期热门',
        FRESH: '新发布',
        DISCOVERY: '目录探索'
      }
    },
    contentTags: {
      title: '标签管理',
      description: '管理全站作品标签、同义词合并及新用户兴趣引导词条',
      searchPlaceholder: '搜索标签名',
      total: '共 {count} 个标签',
      empty: '没有符合条件的标签',
      usage: '{count} 部作品',
      aliasOf: '同义词 → {name}',
      aliasCount: '{count} 个同义词',
      aliasSeparator: '、',
      noAliases: '无同义词',
      inOnboarding: '引导选项',
      mergeInto: '设为同义词…',
      removeAlias: '取消同义词',
      aliasRemoved: '已解除「{name}」的同义词映射，已合并的历史作品标签保持不变',
      columns: {
        name: '标签',
        usage: '作品数',
        status: '同义词',
        actions: '操作'
      },
      merge: {
        title: '将「{name}」设为同义词',
        hint: '搜索并选择目标规范标签（仅支持合并至规范标签，不可选择已是同义词的标签）。',
        searchPlaceholder: '输入规范标签名称，按回车搜索',
        noCandidates: '没有可选的规范标签',
        consequence: '合并后，当前带有「{alias}」的 {count} 部作品将立即替换为「{canonical}」，后续新增的「{alias}」也将自动归一为「{canonical}」。解除同义词不会回退已替换的作品。',
        confirm: '合并',
        done: '已将「{alias}」合并至「{canonical}」，共更新 {count} 部作品'
      },
      options: {
        title: '兴趣引导选项',
        hint: '新用户首次访问首页时展示的兴趣选择词条，按下方排列顺序展示；列表为空时不展示引导弹窗。',
        count: '{count} / {max}',
        empty: '暂未配置引导词条，首页将跳过新用户兴趣引导。',
        full: '兴趣引导选项最多 {max} 个',
        join: '加入引导',
        leave: '移出引导',
        moveEarlier: '前移「{name}」',
        moveLater: '后移「{name}」',
        remove: '移除引导词条「{name}」'
      }
    },
    taxonomy: {
      title: '内容分类',
      description: '维护各内容分区的分类维度与子分类目录',
      typeFilter: '内容分区',
      allTypes: '全部分区',
      catalogHint: '停用分类仅隐藏前台筛选项，不影响历史作品的已有分类关联。',
      toolbarSummary: '{dimensions} 个维度 · {terms} 个子分类',
      dimensionTermCount: '{count} 个子分类',
      dimensionPosition: '排序 {position}',
      selectTypeFirst: '请先选择一个内容分区',
      loadFailed: '分类目录加载失败',
      saveFailed: '分类目录保存失败',
      newDimension: '新增分类维度',
      newDimensionHint: '维度用于表达一个独立的分类角度，例如题材、形式或长度。',
      editDimension: '编辑分类维度',
      editDimensionAction: '编辑维度',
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
      noTerms: '当前维度暂无子分类，点击右上角「新增子分类」添加。',
      parent: '父分类',
      root: '顶级分类',
      childTerm: '子分类',
      empty: '当前分区暂未配置分类维度',
      emptyHint: '每个分类维度代表一种筛选角度（如题材、形式、篇幅），可点击右上角「新增分类维度」开始建立目录。',
      columns: { name: '子分类名称', key: '标识 Key', parent: '上级分类', position: '排序', status: '状态', actions: '操作' },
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
        replaceHint: '保存时将整套覆盖当前签到周期的全部奖励配置。'
      },
      deleteTitle: '删除规则',
      deleteConfirm: '已保存的规则会立即从系统中删除，此操作无法撤销。'
    },
    system: {
      title: '系统设置',
      subtitle: '集中管理站点信息、功能模块、用户与内容策略等全局配置',
      allSettings: '全部设置',
      reset: '重置',
      entries: {
        'user-policy': { title: '用户策略', desc: '注册、验证与默认账号规则' },
        'content-policy': { title: '内容策略', desc: '发布审核、评论与弹幕开关' },
        'download-policy': { title: '下载策略', desc: '下载登录要求与分档限流（标准用户 / 通行证）' },
        'upload-policy': { title: '上传设置', desc: '全局后缀白名单、黑名单与各类文件大小' },
        'community-policy': { title: '社区策略', desc: '社区发帖、审核与浏览权限' },
        'mall-policy': { title: '商城策略', desc: '商城总开关、上架审核、积分支付与最低提现额' },
        'mall-payment': { title: '商城支付', desc: '充值面额、付款提醒与易支付渠道' },
        'site-basics': { title: '站点基础', desc: '站点名称、品牌、备案与版权信息' },
        'site-quotes': { title: '底栏一言', desc: '维护站内句库，在页脚展示句子与可选出处；空句库自动隐藏' },
        'feature-modules': { title: '功能模块', desc: '控制公开站点的内容模块入口' },
        storage: { title: '存储', desc: '上传、CDN 与对象存储配置' },
        mail: { title: '邮件', desc: '验证码与通知的 SMTP 服务配置' },
        'third-party-login': { title: '第三方登录', desc: '配置 QQ OAuth 登录与已有账号绑定' },
        announcement: { title: '公告', desc: '配置面向全站用户的公告内容' },
        maintenance: { title: '维护', desc: '配置维护模式与维护提示' }
      },
      quotes: {
        add: '添加句子', count: '{count} / {max} 条', text: '第 {number} 句', source: '出处（选填）',
        remove: '删除第 {number} 句', empty: '暂无页脚一言，点击上方按钮添加。',
        invalid: '请填写不重复的句子，每句最多 200 字，出处最多 80 字，句库最多 200 条。'
      },
      sensitivePlaceholder: '出于安全已隐藏；留空表示不修改',
      mailTest: {
        title: '发送测试邮件',
        description: '使用当前已保存的 SMTP 配置发送一封测试邮件，建议填写发件邮箱自身以验证连通性。',
        recipient: '收件地址',
        send: '发送测试邮件',
        sending: '发送中…',
        saveFirst: '当前存在未保存的修改，测试发信使用的是已保存配置，请先保存后再测试。',
        delivered: '测试邮件已发出，请前往 {recipient} 查收（含垃圾邮件文件夹）。',
        detail: '服务器返回：{detail}',
        failure: {
          NOT_CONFIGURED: '尚未开启邮件发送，或必填配置项未填写完整',
          CONNECTION: '无法连接邮件服务器，请检查服务器地址、端口及宿主机外网连通性',
          TLS: 'TLS/SSL 握手失败，请检查加密方式与端口是否匹配（SSL 常用 465，STARTTLS 常用 587）',
          AUTHENTICATION: 'SMTP 认证失败，请检查用户名与密码（部分邮箱服务商需填写客户端授权码）',
          RECIPIENT_REJECTED: '邮件服务器拒收了该收件地址',
          OTHER: '测试邮件发送失败'
        }
      },
      upload: {
        intro: '后缀名单全局生效，大小按媒体类别设置。头像与 Banner 共用图片大小限制。名单仅包含平台支持的格式，未知格式不能上传；已登记的文件不受影响。',
        loading: '正在加载上传设置…', loadFailed: '上传设置加载失败', retry: '重试', saved: '上传设置已保存',
        formats: '允许的格式', maxSize: '单个文件上限', ceiling: '最多可设 {size}', equals: '即 {size}',
        globalFormats: '全局文件后缀规则', mode: '格式名单模式', allowlist: '白名单', blocklist: '黑名单', blockedFormats: '禁止的格式',
        allowlistHelp: '仅允许选中的格式。切换模式会保留当前允许范围。',
        blocklistHelp: '禁止选中的格式，其余受支持格式允许上传。未选中任何格式时不额外禁用。',
        effectiveFormats: '实际允许：{formats}', allFormatsBlocked: '所有受支持格式都已禁用：全站将不能上传新文件。',
        noFormats: '白名单为空：全站将不能上传新文件。', sizeInvalid: '请填写 1 到 {max} 之间的整数',
        imageNote: '头像、Banner 和店铺头像裁剪后按 jpg 上传，请在全局规则中允许 jpg。站内图片还会检查像素尺寸。',
        resetCategory: '恢复默认', resetAll: '全部恢复默认',
        categories: {
          image: { title: '图片', desc: '作品图片、头像、Banner、帖子与评论配图、店铺图片和主题背景' },
          video: { title: '视频', desc: '视频作品的分集' },
          audio: { title: '音频', desc: '音乐作品的曲目' },
          subtitle: { title: '字幕', desc: '视频分集的字幕文件。播放器预览最多读取 10 MiB，提高上传上限不会提高预览上限。' },
          lyrics: { title: '歌词', desc: '音乐曲目的歌词文件。播放器预览最多读取 256 KiB，提高上传上限不会提高预览上限。' },
          archive: { title: '游戏资源', desc: '游戏作品的资源文件' },
          document: { title: '文档附件', desc: '审核台为稿件补充上传的说明文档或附件' }
        }
      },
      status: { active: '已生效', presentation: '仅展示', planned: '规划中', restartRequired: '需重启' },
      statusHelp: { active: '保存后运行时生效。', presentation: '此项仅供展示，无法保存。', planned: '该功能尚未实现，当前只读。', restartRequired: '支持保存，但需要重启服务后生效。' },
      sections: {
        site_basic: { title: '站点基础', desc: '站点名称、Logo、备案与版权等基础信息' },
        feature_modules: { title: '功能模块', desc: '开关各内容模块，关闭后将从前台导航隐藏' },
        user_policy: { title: '用户与注册', desc: '注册开关、验证方式与默认账号策略' },
        content_policy: { title: '内容与审核', desc: '发布审核、评论与弹幕开关' },
        download_policy: { title: '下载策略', desc: '下载登录要求、标准用户与通行证用户的限流阈值' },
        community_policy: { title: '社区论坛', desc: '发帖、审核与浏览权限' },
        mall_policy: { title: '社区商城', desc: '商城总开关、上架审核、积分支付与最低提现额' },
        mall_payment: { title: '商城支付', desc: '易支付（现金）通道配置' },
        storage_config: { title: '上传与存储', desc: '存储方式、CDN 与对象存储凭证' },
        mail_config: { title: '邮件服务', desc: 'SMTP 发信配置（用于验证码 / 通知）' },
        announcement: { title: '公告与维护', desc: '全站公告与维护模式' }
      },
      fields: {
        site_quotes: { enabled: '启用底栏一言', entries: '句库' },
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
          sensitiveWords: '敏感词'
        },
        download_policy: {
          requireLogin: '下载需登录',
          userPerMinute: '标准用户·每分钟',
          userPerHour: '标准用户·每小时',
          passPerMinute: '通行证用户·每分钟',
          passPerHour: '通行证用户·每小时',
          ipPerHour: '单 IP·每小时',
          linkHosts: '游戏网盘链接允许的域名'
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
          requireProductReview: '商品上架需审核',
          allowPointsPayment: '允许积分支付',
          minWithdrawAmount: '最低提现额（元）'
        },
        mall_payment: {
          epayEnabled: '启用现金支付（易支付）',
          epayAlipayEnabled: '启用支付宝', epayWechatEnabled: '启用微信支付',
          rechargePresetAmounts: '预设充值金额（元）', rechargeNotice: '充值提醒',
          epayGateway: '易支付网关地址',
          epayPid: '商户号（PID）',
          epayMerchantPrivateKey: '商户 RSA 私钥',
          epayPlatformPublicKey: '平台 RSA 公钥',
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
          mailEnabled: '开启邮件发送',
          smtpHost: 'SMTP 服务器地址',
          smtpPort: 'SMTP 端口',
          smtpSecurity: '加密方式',
          smtpAuth: 'SMTP 认证（SMTPAuth）',
          smtpUsername: 'SMTP 用户名',
          smtpPassword: 'SMTP 密码',
          fromAddress: '发件人邮箱',
          fromName: '发件人名称',
          subjectPrefix: '标题前缀',
          footerText: '邮件底部附加内容'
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
          sensitiveWords: '命中词条时拒绝提交，覆盖稿件、评论、论坛、弹幕、商品评价与账号名称；支持换行、逗号或分号分隔'
        },
        download_policy: {
          requireLogin: '关闭后未登录访客亦可下载资源（不建议关闭）',
          ipPerHour: '单 IP 每小时跨账号总下载次数上限，用于防范批量抓取',
          linkHosts: '每行一个域名，自动放行其子域名；清空则恢复内置常用网盘列表。仅在作者保存游戏时校验，已发布链接不受影响。'
        },
        community_policy: { dailyPostLimit: '0 表示不限制' },
        mall_policy: {
          requireProductReview: '开启时商户提交的商品先进入待审队列，关闭则直接上架；管理员始终可修改、驳回、强制下架或删除商品。',
          minWithdrawAmount: '商户单笔提现最低金额（最多两位小数，上限 100000 元）。'
        },
        mall_payment: {
          epayAlipayEnabled: '仅开启商户平台已开通的渠道；用户会在本站选择后进入对应付款页面。', epayWechatEnabled: '仅开启商户平台已开通的渠道；用户会在本站选择后进入对应付款页面。',
          rechargePresetAmounts: '按展示顺序填写，用逗号分隔。最多 12 项，金额须在 0.01 至 50000 元之间，最多两位小数且不能重复。留空仅显示自定义金额。', rechargeNotice: '支持多行纯文本，最多 500 字；留空隐藏提醒。',
          epayGateway: '易支付兼容接口的网关地址（不含末尾斜杠），同步回跳与异步通知地址由后端自动拼接。',
          epayMerchantPrivateKey: '用于 SHA256WithRSA 请求签名，支持 PEM 或 Base64，至少 2048 位。加密保存，留空保留原值。',
          epayPlatformPublicKey: '填写支付平台公钥，用于验证支付通知和接口响应；不是商户公钥。',
        },
        storage_config: {
          mediaUploadProvider: '切换后仅影响新建上传会话；已有会话继续使用创建时绑定的存储服务。凭据通过服务端环境变量配置。',
          mediaDeliveryMode: 'S3 预签名与 Worker 网关均为短期授权；Worker 模式需先部署品牌域名网关。',
          s3Endpoint: 'Cloudflare R2、MinIO、OSS/COS S3 兼容接口均可使用。',
          workerGatewayBaseUrl: '例如 https://bucket.eqmemory.cn，不包含对象路径。'
        },
        announcement: { maintenanceMode: '开启后仅管理员可正常访问，未登录访客与普通成员将看到维护公告页' },
        user_policy: {
          requireEmailVerification: '开启后新用户注册须完成邮箱验证码校验。启用前请先在「邮件」设置中开启 SMTP 发信并通过连接测试，否则将无法完成注册。'
        },
        mail_config: {
          mailEnabled: '关闭时系统不发送任何邮件，找回密码与更换邮箱功能将提示暂不可用。',
          smtpPort: '常见组合：SSL 用 465，STARTTLS 用 587。',
          smtpAuth: '发信前使用下方账号密码进行 SMTP 登录认证；公网邮箱服务通常必须开启，仅受信内网中继可关闭。',
          smtpPassword: '部分邮箱服务商（如 QQ 邮箱、网易邮箱）需填写客户端授权码而非登录密码。',
          subjectPrefix: '自动添加在邮件标题前，如 [EquestriaMemory]。',
          footerText: '自动附加在邮件正文末尾，如「本邮件由系统自动发出，请勿直接回复」。'
        }
      },
      opt: {
        role: { USER: '普通用户', EDITOR: '审核员', MERCHANT: '商户', VIP: '会员', ADMIN: '管理员' },
        storage: { local: '本地', oss: '阿里云 OSS', s3: 'S3 兼容存储' },
        delivery: { local: '后端受控读取', s3Presign: 'S3 预签名地址', workerGateway: 'Cloudflare Worker 网关' },
        level: { info: '信息', warning: '警告', critical: '严重' },
        smtpSecurity: { SSL: 'SSL/TLS（常用 465 端口）', STARTTLS: 'STARTTLS（常用 587 端口）', NONE: '不加密（仅限内网）' }
      }
    }
  }
}
