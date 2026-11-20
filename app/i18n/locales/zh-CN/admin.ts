/**
 * 管理后台各业务域的简体中文文案，与 en-US 保持相同键结构。
 */
export default {
  admin: {
    brand: '管理中心',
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
        priceHint: '积分价和余额价至少填一个；两个都填，买家可以任选一种付。',
        permanent: '永久',
        durationDays: '时长（天）',
        listed: '上架',
        sortOrder: '排序（小的在前）'
      },
      errors: {
        name: '请填写名称，最多 {max} 个字',
        pricePoints: '积分价是 1 到 {max} 的整数',
        priceAmount: '余额价要大于 0、最多两位小数、不超过 100000 元',
        duration: '时长是 1 到 {max} 天',
        sortOrder: '排序是 0 到 9999 的整数'
      }
    },
    contentPassPlans: {
      title: '通行证套餐',
      description: '管理高级通行证的30天和15天套餐及价格。两种套餐权限相同；已售记录保留原成交信息。',
      create: '新建套餐',
      createTitle: '新建套餐',
      editTitle: '编辑套餐',
      created: '已新建',
      updated: '已保存',
      deleted: '已删除「{name}」',
      edit: '编辑',
      delete: '删除',
      deleteTitle: '删除套餐',
      deleteConfirm: '确定删除「{name}」？删除后不能恢复。',
      deleteBlocked: {
        sold: '已经卖出过，只能下架',
        listed: '先下架再删除'
      },
      empty: '还没有套餐',
      columns: {
        name: '套餐',
        rating: '分级',
        price: '价格',
        status: '状态',
        purchases: '卖出次数'
      },
      status: {
        listed: '在售',
        unlisted: '未上架'
      },
      form: {
        rating: '分级',
        adultHint: '高级通行证仅向已满18周岁的用户开放。'
      }
    },
    decorations: {
      title: '装扮商城',
      description: '平台自营的头像框与头衔：上架、定价、上下架。用户用钱包里的积分或余额购买，钱不经过任何店铺。',
      create: '新建装扮',
      createTitle: '新建装扮',
      editTitle: '编辑装扮',
      created: '已新建',
      updated: '已保存',
      deleted: '已删除「{name}」',
      edit: '编辑',
      delete: '删除',
      deleteTitle: '删除装扮',
      deleteConfirm: '确定删除「{name}」？删除后不能恢复。',
      deleteBlocked: {
        owned: '已经有人买过，只能下架',
        listed: '先下架再删除'
      },
      allKinds: '全部',
      empty: '还没有装扮',
      columns: {
        preview: '样子',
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
        kind: '种类',
        kindFixed: '种类：{kind}（建好后不能改）',
        image: '头像框图片',
        imageHint: '正方形透明图（PNG 或 WebP），头像占中间约 74%，挂件画在外圈。',
        uploadImage: '上传图片',
        changeImage: '换一张',
        uploading: '上传中…',
        uploadFailed: '图片上传失败',
        titleText: '头衔文字',
        titleColor: '头衔颜色',
        preview: '预览'
      },
      errors: {
        title: '请填写头衔，最多 {max} 个字',
        color: '颜色要写成 #rrggbb',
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
    merchantApplications: {
      title: '商户入驻审核',
      description: '审核入驻申请；通过后会开出商户并把申请人登记为店主。',
      empty: '当前队列没有申请',
      approve: '通过',
      reject: '驳回',
      approved: '已通过「{shop}」的入驻申请',
      rejected: '已驳回「{shop}」的入驻申请',
      rejectTitle: '驳回入驻申请',
      rejectHint: '请写明缺什么或哪里不符合要求，申请人会看到这段说明并据此修改。',
      rejectReason: '驳回理由',
      reviewedBy: '审核人 UID {uid}',
      columns: {
        shopName: '店铺名称',
        intendedProducts: '希望销售的商品',
        applicant: '申请人',
        review: '审核记录',
        actions: '操作'
      },
      status: { pending: '待审核', approved: '已通过', rejected: '已驳回', withdrawn: '已撤回' }
    },
    products: {
      title: '商品处置',
      // 说明里点明「与开关无关」：运营关掉审核后仍会来这里找下架入口
      description: '审核待上架商品，并在任何时候修改、强制下架或删除已上架商品。关闭上架审核不会影响这些能力。',
      empty: '当前队列没有商品',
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
      reinstated: '已恢复「{title}」，商品退回商户草稿',
      edited: '已保存「{title}」的修改',
      deleted: '已删除「{title}」',
      rejectTitle: '驳回商品',
      rejectHint: '请写明哪里不符合要求，商户会看到这段说明并据此修改。',
      suspendTitle: '强制下架商品',
      suspendHint: '强制下架后商户不能自行恢复，必须由管理员解除。请写明原因。',
      reason: '处置理由',
      editTitle: '修改商品',
      editHint: '管理员修改是权威操作：不会改变商品状态，也不会退回审核队列。',
      deleteTitle: '删除商品',
      deleteHint: '将永久删除「{title}」及其全部规格，此操作不可撤销。',
      reviewedBy: '处置人 UID {uid}',
      merchantId: '商户 {id}',
      noSku: '无规格',
      skuSummary: '{total} 条规格 · {active} 条在售',
      view: '查看「{title}」的详情',
      imageCount: '{count} 张图',
      // 审核员在弹层里看到的就是买家将要看到的：图册、规格、参数、详情
      detail: {
        open: '详情',
        close: '关闭',
        mainImage: '主图',
        openImage: '在新标签页打开第 {index} 张原图',
        noImage: '没有商品图',
        reviewNote: '处置理由：{note}',
        skus: '规格（{count}）',
        skuImage: '图',
        skuName: '规格名',
        price: '售价',
        originalPrice: '划线价',
        stock: '库存',
        unlimited: '不限量',
        state: '状态',
        active: '在售',
        inactive: '已停用',
        listedAt: '上架于 {time}',
        reviewedAt: '处置于 {time}',
        noDescription: '商户没有填写商品详情'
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
      // 修改是整体替换：分类必须预填、原样提交，否则每改一次都会把分类清空
      category: {
        none: '不分类',
        path: '{parent} / {name}',
        loading: '正在加载分类…',
        loadFailed: '分类加载失败：这次保存会保留商品原来的分类。',
        retired: '当前分类「{name}」已不在前台展示（它或它的上级分类已停用），已预选「不分类」；保存后商品不再归入它。',
        missing: '当前分类已被删除，已预选「不分类」。'
      }
    },
    evaluations: {
      title: '评价处置',
      // 说清只有屏蔽权：运营来找"删除"按钮时知道为什么没有
      description: '查看全站商品评价，屏蔽违规评价。平台只能屏蔽，不能删除或修改买家的评价。',
      empty: '没有符合条件的评价',
      visibility: { all: '全部', visible: '公开中', hidden: '已屏蔽' },
      columns: { evaluation: '评价', product: '商品', status: '状态', actions: '操作' },
      authorUnknown: '（账号已注销）',
      anonymous: '匿名',
      imported: '旧站导入',
      systemDefault: '系统默认',
      productId: '商品 {id}',
      hiddenBy: '处置人 UID {uid} · {date}',
      hide: '屏蔽',
      unhide: '解除屏蔽',
      hideTitle: '屏蔽评价',
      hideHint: '屏蔽后评价不再出现在商品页，也不计入评分汇总。作者会在自己的订单里看到这段理由，请写清楚。',
      reason: '屏蔽理由',
      hidden: '评价已屏蔽',
      unhidden: '已解除屏蔽，评价恢复公开'
    },
    categories: {
      title: '商品分类',
      // 说清"停用不删数据"：运营知道已有商品关联会保留，才敢放心停用
      description: '维护商城的两级分类目录。停用的分类不再出现在前台，但已有商品的关联保留。',
      create: '新建分类',
      empty: '还没有商品分类',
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
      deleteHint: '将删除分类「{name}」：其下商品会落回未分类，不会被连带删除，但此操作不可撤销。若它还有子分类，需先移走或删除子分类。',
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
        slugHint: '小写字母 / 数字 / 连字符，会出现在 URL 里，建好后尽量少改',
        slugInvalid: '标识需以小写字母或数字开头，只能含小写字母、数字和连字符',
        displayName: '名称',
        description: '描述',
        parent: '父分类',
        root: '作为顶层分类',
        position: '排序值（小的在前）'
      }
    },
    // 商城后台几页共用：状态、付款方式、谁做的、金额写法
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
      refundStatus: { PROCESSING: '处理中', SUCCEEDED: '已退回', FAILED: '没退成', UNKNOWN: '结果不明' },
      paymentStatus: { CREATED: '待付款', PAID: '已收款', CLOSED: '已关闭', UNAPPLIED: '待退回', RETURNED: '已退回' },
      paymentStatusHint: {
        CREATED: '支付链接已开出，还没有收到钱。',
        PAID: '收到了钱，结清了这张订单。',
        CLOSED: '没有收到钱，链接已关闭，不再核对。',
        UNAPPLIED: '钱到了，但订单那时已经不能再付（已取消，或已用别的方式付清），必须原路退回买家。',
        RETURNED: '没能入账的钱已原路退回买家。'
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
        refundProgress: { RETRIED: '平台重新发起退款', FAILED: '退款没有成功', UNKNOWN: '退款结果不明' },
        empty: '还没有记录'
      }
    },
    afterSales: {
      title: '售后裁定',
      description: '买家不同意店主的拒绝、申请了平台介入的售后在这里裁定；退款没退成的在这里重新发起。',
      filterLabel: '售后状态筛选',
      filters: { all: '全部' },
      totalCount: '共 {count} 件',
      empty: '没有符合条件的售后',
      emptyEscalated: '没有等待平台裁定的售后',
      decide: '裁定',
      view: '详情',
      back: '返回',
      close: '关闭',
      timeline: '售后经过',
      columns: {
        order: '订单号',
        merchant: '店铺',
        type: '类型',
        status: '状态',
        value: '要退的',
        createdAt: '申请时间',
        dueAt: '期限',
        actions: '操作'
      },
      detail: {
        title: '售后 · 订单 {orderNo}',
        loadingTitle: '售后详情',
        loadFailed: '售后详情加载失败，请关闭后重试',
        escalatedHint: '买家不同意店主的拒绝，申请了平台介入。看完买家的申请原因和店主的拒绝理由再裁定：支持买家与店主同意是同一条路，驳回则售后关闭。'
      },
      fields: {
        order: '订单',
        buyer: '买家',
        merchant: '店铺',
        value: '要退的',
        refundTo: '原路退回（{method}）',
        createdAt: '申请时间',
        dueAt: '当前期限',
        closedAt: '办结时间',
        reason: '买家的申请原因',
        rejection: '店主的拒绝理由',
        denial: '平台的驳回理由',
        closing: '关闭说明',
        lastFailure: '上次没退成的原因'
      },
      return: {
        title: '退货',
        receiver: '寄给',
        address: '寄到',
        tracking: '物流',
        shippedAt: '寄出于 {time}',
        notShipped: '买家还没有寄出'
      },
      refunds: {
        title: '退款记录',
        empty: '还没有发起过退款',
        unknownHint: '有一笔退款结果不明：不知道通道退没退。不能直接重退——同一笔钱请求两次，通道未必拦得住。请先到退款核对台，按通道流水号到支付通道后台核对。',
        openDesk: '去退款核对台',
        processingHint: '有一笔退款正在处理，等通道的答复。',
        failedHint: '之前发起的退款都没有退成，钱没有动。修好原因后可以重新发起。',
        failureReason: '原因：{reason}',
        startedAt: '发起于 {time}',
        finishedAt: '有结论于 {time}'
      },
      uphold: {
        action: '支持买家',
        confirm: '确认支持买家',
        refundOnly: '仅退款：确认后立即原路退回 {value}（{method}）。现金要调支付通道，退没退成会记在这张售后的退款记录里。',
        returnAndRefund: '退货退款：买家会收到店铺的退货地址，寄回、店主确认收到（逾期视为收到）后再原路退回 {value}。店铺没有设置退货地址的，不必寄回，直接退款。',
        note: '裁定说明（选填）',
        noteHint: '会记在售后经过里，买家和店主都看得到'
      },
      deny: {
        action: '驳回',
        confirm: '确认驳回',
        hint: '驳回后这张售后关闭，买家会看到你写的理由。',
        note: '驳回理由（必填）',
        noteHint: '写给买家：为什么不支持这次退款'
      },
      retry: {
        action: '重新发起退款',
        confirm: '确认重新发起',
        hint: '之前发起的退款都没有退成，钱没有动。先把原因修好（例如支付通道没配置、通道拒绝的原因），再重新发起；原因没修好会再失败一次。'
      },
      upheld: {
        refunded: '已支持买家，钱已原路退回',
        awaitingReturn: '已支持买家，等买家把货寄回店铺',
        refunding: '已支持买家，退款已发起，结果看退款记录'
      },
      denied: '已驳回，售后已关闭',
      retried: {
        refunded: '已重新发起，钱已原路退回',
        pending: '已重新发起退款，结果看退款记录'
      }
    },
    refunds: {
      title: '退款核对',
      description: '处理结果不明、没退成的退款，以及收到了却没能入账、要退回买家的现金。',
      tabsLabel: '退款栏目',
      tabs: { unknown: '结果不明', failed: '没退成', due: '待退回的款项' },
      totalCount: '共 {count} 笔',
      banner: {
        unknown: {
          title: '结果不明的退款绝不能直接重退',
          body: '退款请求发出去了，但不知道通道退没退。易支付的退款接口不认我们的退款单号，同一笔钱再请求一次，通道未必拦得住——重退可能让买家收到两份钱。请先到支付通道后台按「通道流水号」查这笔收款有没有退款记录，再在这里记下核对结论。'
        },
        failed: {
          title: '没退成：钱没有动',
          body: '通道明确拒绝了退款，或支付通道没有配置。修好原因后：售后退款到售后详情里重新发起，没能入账的现金到「待退回的款项」里重新退回。如果已经在通道后台手工退掉了，在这里记为「已在通道后台手工退掉」。'
        },
        due: {
          title: '收到了钱，却没能入账',
          body: '这些钱到账时订单已经不能再付（已取消，或已用别的方式付清），必须原路退回买家。系统每 5 分钟会自动退回从没退过的款项；这里的「退回」只在自动退回失败、并且已经核对清楚之后使用。'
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
      empty: { unknown: '没有结果不明的退款', failed: '没有没退成的退款', due: '没有待退回的款项' },
      afterSaleLink: '查看售后',
      unappliedSource: '退回没能入账的现金',
      retryInAfterSale: '去售后重新发起',
      retryInDue: '去待退回的款项',
      resolve: {
        action: '记下核对结论',
        title: '记下核对结论',
        warningTitle: '先到支付通道后台核对，再记结论',
        warning: '按下面的通道流水号，在通道后台查这笔收款有没有退款记录。记为「已退回」后售后与订单随之办结，不能撤销；不要凭猜测记结论。',
        refundNo: '退款单号',
        order: '订单号',
        value: '金额',
        reason: '原因',
        conclusion: '核对结论',
        options: {
          refunded: '已退回：通道后台查得到这笔退款',
          refundedManually: '已在通道后台手工退掉',
          notRefunded: '没有退：通道后台查不到这笔退款，钱还在'
        },
        consequence: {
          refunded: {
            afterSale: '记下后售后办结、订单变为「已退款」，买家会收到退款通知。这一步不能撤销。',
            unapplied: '记下后这笔没能入账的款项记为已退回，买家会收到退回通知。这一步不能撤销。'
          },
          notRefunded: {
            afterSale: '记下后可以到售后详情里重新发起退款。',
            unapplied: '记下后可以在「待退回的款项」里重新退回。'
          }
        },
        note: '核对依据（必填）',
        noteHint: '写明在通道后台看到了什么，例如有没有退款记录、时间与金额（最多 {max} 字）',
        confirm: '记下结论',
        done: {
          refunded: {
            afterSale: '已记为已退回：{refundNo} 的售后与订单已办结',
            unapplied: '已记为已退回：{refundNo} 退回的款项已办结'
          },
          notRefunded: {
            afterSale: '已记为没退：可以到售后里重新发起退款',
            unapplied: '已记为没退：可以在「待退回的款项」里重新退回'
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
        returnTitle: '手动退回这笔款项',
        returnWarning: '系统每 5 分钟会自动退回这类款项。只有自动退回失败、并且已经到通道后台核对清楚（这笔钱确实还没退）时才手动退回；如果它已有一笔结果不明的退款，先到「结果不明」里核对，否则会被拒绝。',
        returnConfirm: '确认退回',
        returned: {
          succeeded: '已原路退回 {amount}',
          failed: '通道没有退成：{reason}。钱没有动，修好原因后可以再退。',
          unknown: '退款结果不明，已转到「结果不明」：请到通道后台核对后记下结论。',
          processing: '退款已发起，正在等通道的答复。'
        }
      }
    },
    merchants: {
      title: '店铺管理',
      description: '查看全站店铺，暂停、恢复、关店与调整抽成分级。每次处置都留下记录，暂停与关店的原因店主看得到。',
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
      reasonHint: '记在处置记录里，店主看得到',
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
          hint: '暂停后：店铺的商品撤下货架、不再接新单，店主不能改商品；已经付了款的订单仍要发货，售后仍要答复。可以随时恢复。',
          confirm: '确认暂停',
          done: '已暂停「{name}」'
        },
        REACTIVATE: {
          action: '恢复',
          title: '恢复「{name}」的经营',
          hint: '恢复后店铺的在售商品回到货架，可以接新单、改商品。',
          confirm: '确认恢复',
          done: '「{name}」已恢复经营'
        },
        CLOSE: {
          action: '关店',
          title: '关闭「{name}」',
          warningTitle: '关店是终态，关了就不能恢复',
          hint: '关店后一切经营都停止：商品下架、不接新单，店主也不能再发货、答复售后；没办完的售后到期按规则推进，没完成的订单由平台处理。',
          acknowledge: '我已了解：关闭「{name}」后不能恢复',
          confirm: '确认关店',
          done: '已关闭「{name}」'
        }
      },
      tier: {
        action: '调整分级',
        title: '调整「{name}」的抽成分级',
        current: '当前：{tier}，{commission}',
        hint: '抽成只对现金成交收取，积分付款不抽成。',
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
        title: '资金',
        openDesk: '去提现打款台',
        available: '可提现',
        withdrawing: '提现中',
        withdrawn: '已提现',
        settledNet: '累计结算所得',
        settledOrders: '共 {count} 单',
        commission: '累计抽成',
        pending: '待结算',
        settledPoints: '累计记给店主的积分',
        loadFailed: '资金加载失败，请稍后重试',
        hint: '可提现 = 累计结算所得 − 提现中 − 已提现。待结算是已付款、还没结算的：还在路上的、售后中的、收货不满 7 天的。积分付的单不抽成，结算时全额记给店主。'
      },
      history: {
        title: '处置记录',
        empty: '还没有处置记录',
        loadFailed: '处置记录加载失败，请稍后重试'
      }
    },
    withdrawals: {
      title: '提现打款',
      description: '店铺申请的提现由平台在系统外人工转账：认领并取出收款账户，转完登记流水号；不能打款的驳回，钱回到店铺的可提现。',
      tabsLabel: '提现状态筛选',
      totalCount: '共 {count} 笔',
      empty: {
        REQUESTED: '没有排队等打款的提现',
        PROCESSING: '没有正在打款的提现',
        PAID: '还没有打过款的提现',
        REJECTED: '没有驳回过的提现',
        CANCELLED: '没有店主撤回的提现'
      },
      columns: {
        withdrawalNo: '单号',
        merchant: '店铺',
        amount: '金额',
        account: '收款账户',
        requestedAt: '申请时间',
        progress: '开始打款 / 办结',
        handler: '经办人',
        reference: '打款流水号',
        rejectReason: '驳回原因',
        actions: '操作'
      },
      progress: {
        processing: '开始打款 {time}',
        PAID: '打款 {time}',
        REJECTED: '驳回 {time}',
        CANCELLED: '撤回 {time}'
      },
      handlerSelf: 'UID {id}（你）',
      takenByOther: '管理员 #{id} 正在打款（开始于 {time}）',
      start: '开始打款',
      continue: '继续打款',
      reject: {
        action: '驳回',
        title: '驳回提现 {withdrawalNo}',
        consequence: '驳回后这笔提现办结，钱回到店铺的可提现，店主可以重新申请。原因会给店主看。',
        reason: '驳回原因（必填）',
        reasonHint: '写给店主：为什么不能打款，例如收款账户的户名与实名不符（最多 {max} 字）',
        confirm: '确认驳回',
        done: '已驳回 {withdrawalNo}，钱已回到店铺的可提现'
      },
      payout: {
        title: '打款 · {withdrawalNo}',
        warningTitle: '取出完整账号后，这笔提现由你负责到底',
        warning: '确认后这笔提现进入「打款中」：店主不能再撤回，只有你能登记打款或驳回——钱转没转只有你知道。中途关掉窗口不要紧，之后可以在「打款中」里继续打款。',
        claim: '取出账号，开始打款',
        loading: '正在取收款账户',
        claimedHint: '你正在为这笔提现打款：店主不能撤回，只有你能登记打款或驳回。关掉窗口不会改变状态，之后可以在「打款中」里继续。',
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
          loading: '正在取店铺资金',
          failed: '店铺资金没取到。不影响打款，可以稍后到店铺管理里核对。',
          match: '提现中的正是这一笔。',
          mismatch: '提现中（{withdrawing}）与这笔提现的金额（{amount}）对不上。一家店同时只能有一笔提现在办，请先到店铺管理核对再打款。'
        },
        close: '关闭',
        back: '返回',
        toPaid: '已转账，登记流水号',
        toReject: '驳回',
        paid: {
          consequence: '登记后这笔提现办结为「已打款」，店主会收到通知、看得到流水号。这一步不能撤销——请确认钱已经转出。',
          reference: '打款流水号或备注（必填）',
          referenceHint: '支付宝或网银的转账流水号；店主看得到，核账也凭它（最多 {max} 字）',
          confirm: '确认登记',
          done: '已登记打款：{withdrawalNo}'
        },
        rejectWarning: '只有确认钱没有转出去才能驳回；已经转出的，请登记流水号。'
      }
    },
    orders: {
      title: '订单总览',
      description: '全站订单，新的在前。可以按状态筛选、按店铺查看，或用订单号精确查找。',
      filterLabel: '订单状态筛选',
      filters: { all: '全部' },
      totalCount: '共 {count} 张',
      empty: '没有符合条件的订单',
      notFound: '没有订单号为 {orderNo} 的订单',
      searchPlaceholder: '订单号（精确查找）',
      filtersLabel: '筛选条件',
      merchantFilter: '店铺：{name}',
      removeFilter: '移除这个条件',
      view: '详情',
      unpaid: '未付款',
      itemsOne: '{title} · 共 {count} 件',
      itemsMore: '{title} 等 · 共 {count} 件',
      refundsDue: '待退回的款项',
      refundsDueCount: '待退回的款项（{count}）',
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
        back: '返回订单列表',
        missing: '找不到这张订单',
        orderNo: '订单号',
        merchant: '店铺',
        buyer: '买家',
        total: '合计',
        paymentMethod: '付款方式',
        createdAt: '下单时间',
        paidAt: '付款时间',
        cancelled: '取消',
        lines: '商品明细（共 {count} 件）',
        lineSku: '规格：{sku}',
        timeline: '订单经过',
        shipment: {
          title: '收货与物流',
          receiver: '收货人',
          address: '地址',
          tracking: '物流',
          shippedAt: '发货于 {time}',
          notShipped: '还没有发货',
          note: '发货备注',
          confirmedAt: '确认收货',
          none: '这张单没有收货信息（收货功能上线之前的老单）'
        },
        payments: {
          title: '现金收款',
          paidAt: '到账于 {time}',
          toDue: '去待退回的款项',
          empty: '这张单没有开过现金支付'
        },
        afterSales: {
          title: '售后',
          createdAt: '申请于 {time}',
          decide: '去裁定',
          view: '查看售后',
          empty: '这张单没有售后'
        },
        refunds: {
          title: '退款',
          forAfterSale: '售后退款',
          forUnapplied: '退回没能入账的现金',
          startedAt: '发起于 {time}',
          finishedAt: '有结论于 {time}',
          failureReason: '原因：{reason}',
          toDesk: '去退款核对台',
          empty: '这张单没有退款'
        }
      }
    },
    comments: {
      title: '评论管理',
      description: '全站作品下的评论，最新的在前。删除要写原因，评论作者会在通知里看到。',
      tabsLabel: '评论状态',
      tabs: { visible: '可见', deleted: '已删除' },
      totalCount: '共 {count} 条',
      searchPlaceholder: '搜索评论内容',
      columns: { comment: '评论', article: '所在作品', deletion: '删除记录', actions: '操作' },
      filters: {
        label: '筛选条件',
        article: '作品：{name}',
        user: '作者：{name}',
        remove: '移除这个条件'
      },
      onlyThisUser: '只看 TA 的评论',
      onlyThisArticle: '只看这部作品下的评论',
      legacyGuest: '老站游客',
      reply: '回复',
      replies: '{count} 条回复',
      likes: '{count} 赞',
      untitled: '（无标题）',
      deletedBy: '{name} 删除于 {time}',
      unknownModerator: '已注销的账号',
      delete: '删除',
      deleted: '已删除 {count} 条评论',
      empty: { visible: '没有符合条件的评论', deleted: '没有删除过的评论' },
      deleteDialog: {
        title: '删除评论',
        withReplies: '这是一条楼层评论，下面的 {count} 条回复会一起删除。',
        presetsLabel: '常见原因',
        presets: {
          abuse: '人身攻击或辱骂他人',
          advertising: '广告或引流',
          flooding: '刷屏或无意义内容',
          spoiler: '未提示的剧透',
          illegal: '违法违规内容'
        },
        reason: '删除原因',
        reasonHint: '评论作者会在通知里看到这段话',
        confirm: '删除'
      }
    },
    sanctions: {
      title: '禁言',
      description: '禁言期间不能发帖、回复和评论，到期自动解除。',
      durationLabel: '禁言时长',
      duration: { days: '{count} 天', forever: '永久' },
      reason: '禁言原因',
      reasonHint: '对方发言时会看到这段话',
      mute: '禁言',
      remute: '重新禁言',
      remuteHint: '会替换当前这次禁言，时长从现在算起',
      unmute: '解除禁言',
      muted: '已禁言',
      unmuted: '已解除禁言',
      activeUntil: '禁言中，{time} 解除',
      activeForever: '禁言中，需要手动解除',
      activeReason: '原因：{reason}',
      notMuted: '当前没有禁言',
      protectedAccount: '管理账号不能在这里禁言',
      self: '不能禁言自己',
      history: '处置记录',
      historyEmpty: '还没有处置记录',
      record: { days: '禁言 {count} 天', forever: '永久禁言' },
      recordMeta: '{time} · 操作人 {operator}',
      noReason: '未填写原因',
      state: { active: '生效中', revoked: '已解除', expired: '已到期' }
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
      noteRequired: '处置说明（必填）',
      targetActions: {
        deleteComment: {
          label: '删除这条评论',
          hint: '楼层评论下的回复会一起删除；评论作者会在通知里看到处置说明。',
          success: '举报已处理，评论已删除'
        },
        deleteReply: {
          label: '删除这条回复',
          hint: '回复下的楼中楼会一起删除；处置说明记入论坛操作记录。',
          success: '举报已处理，回复已删除'
        },
        hideTopic: {
          label: '隐藏这个帖子',
          hint: '帖子从论坛隐藏，可以在论坛管理里恢复；处置说明记入论坛操作记录。',
          success: '举报已处理，帖子已隐藏'
        }
      },
      articleHint: '作品的下架与删除在审核台处理',
      openReviewDesk: '打开审核台',
      handledBy: '{name} · {time}',
      resolveSuccess: '举报已处理',
      muteAuthor: '同时禁言 {name}',
      muteDefaultReason: '举报受理后处置',
      muteSuccess: '已禁言该用户',
      alreadyMuted: '该用户已处于禁言中',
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
        storageHint: '管理存储位置、凭据与连接测试',
        afterSales: '售后裁定',
        afterSalesHint: '裁定买家申请平台介入的售后',
        afterSalesPending: '{count} 件售后等平台裁定',
        afterSalesClear: '没有等平台裁定的售后',
        refunds: '退款核对',
        refundsHint: '核对结果不明、没退成的退款',
        refundsPending: '{count} 笔退款结果不明，要到通道后台核对',
        refundsClear: '没有结果不明的退款',
        withdrawals: '提现打款',
        withdrawalsHint: '给店铺人工打款，登记流水号或驳回',
        withdrawalsPending: '{count} 笔提现排队等打款',
        withdrawalsClear: '没有排队等打款的提现'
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
        banned: '封禁',
        system: '系统账号'
      },
      detail: {
        title: '用户详情',
        backToList: '返回列表',
        viewComments: '查看 TA 的评论',
        systemAccount: '这是系统占位账号（比如承接老站游客评论的「历史访客」），不对应真人，不能登录，也不能修改。',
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
      description: '处理新投稿与已发布作品的修订稿，按读者将来看到的样子预览；也可以下架退回或删除作品。每个结论都会通知作者。',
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
      editorRecommendation: {
        title: '编辑推荐语', label: '推荐语',
        hint: '显示在分区顶部的推荐封面上。清空后隐藏，不影响作者填写的作品简介。',
        saved: '编辑推荐语已保存', loadFailed: '推荐语加载失败', saveFailed: '推荐语保存失败',
        reload: '重新加载最新版本'
      },
      queueEmpty: '待审队列已清空，没有等待审核的稿件。',
      loadingDetail: '正在加载审核台…',
      feedback: {
        approved: '《{title}》已通过，作品已公开',
        rejected: '《{title}》已驳回，原因已发给作者',
        revisionApproved: '《{title}》的修订稿已通过，线上内容已更新',
        revisionRejected: '《{title}》的修订稿已驳回，线上版本保持不变',
        takenDown: '《{title}》已下架并退回作者',
        deleted: '《{title}》已删除',
        revised: '审核员修订已保存，并记入审核历史'
      },
      review: {
        // 驳回、下架退回、删除共用的原因弹窗
        reasonDialog: {
          category: '原因分类',
          reason: '给作者的原因',
          reasonPlaceholder: '指出具体问题、出现的位置，以及怎样修改',
          cancel: '取消',
          reject: { title: '驳回稿件', hint: '驳回《{title}》：作品回到作者手里修改，原因会在通知里发给作者。', confirm: '确认驳回' },
          rejectRevision: { hint: '驳回《{title}》的修订稿：线上版本保持不变，原因会在通知里发给作者，作者可以改好再送审。' },
          takeDown: { title: '下架退回', hint: '下架《{title}》：读者立刻看不到它，作品退回作者修改后可以重新送审。原因会在通知里发给作者。', confirm: '确认下架' },
          delete: { title: '删除作品', hint: '删除《{title}》：作品连同修订稿一并删除，不能恢复。原因会在通知里发给作者。', confirm: '确认删除' },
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
          versions: { label: '对照的版本', proposed: '修订稿（送审）', current: '线上版本' },
          lastRejection: '这篇稿件被驳回过，上次的原因：{reason}',
          decision: {
            SUBMISSION: { heading: '审核结论', hint: '通过后作品立即公开；驳回会把原因发给作者。' },
            REVISION: { heading: '修订稿审核结论', hint: '通过后修订稿替换线上内容；驳回则线上版本保持不变。' },
            reject: '驳回',
            approve: '通过'
          }
        },
        // 修订稿相对线上版本的改动清单
        changes: {
          heading: '这次修订改了什么',
          hint: '与线上版本逐项对比；切换下方的版本可以细看。',
          none: '修订稿与线上版本内容一致。',
          separator: '、',
          colon: '：',
          andMore: '{names} 等 {count} 项',
          fromTo: '「{before}」→「{after}」',
          changed: '有改动',
          reordered: '调整了顺序',
          added: '新增 {count}',
          removed: '删除 {count}',
          modified: '修改 {count}',
          title: '标题', summary: '简介', body: '正文', cover: '封面', tags: '标签', taxonomy: '分类',
          rating: '内容分级', visibility: '可见范围', details: '作品信息',
          fields: { albumTitle: '专辑名', albumArtist: '专辑艺人', releaseDate: '发行日期', layoutStyle: '排版方式', developer: '开发者', engine: '引擎' },
          units: { episode: '视频分集', track: '曲目', image: '图集图片', release: '游戏版本', chapter: '章节' }
        },
        // 按读者将来看到的样子预览
        preview: {
          coverAlt: '作品封面',
          coverEmpty: '作者没有设置封面',
          body: '正文',
          introduction: '作品介绍',
          bodyEmpty: '没有正文。',
          unavailable: '文件不可用',
          unavailableFile: '文件 #{id} 已不可用（被隔离、删除或还没处理完）',
          video: { empty: '没有视频分集。' },
          music: { empty: '没有曲目。' },
          game: {
            developer: '开发者', engine: '引擎', releaseDate: '发行日期', empty: '没有版本。', unnamedRelease: '未标注版本',
            download: '下载', extractionCode: '提取码：{code}', noCode: '无提取码', noResources: '这个版本没有资源。'
          },
          literature: {
            empty: '这部小说还没有章节。', toc: '目录', chapterNumber: '第 {number} 章', words: '{count} 字',
            loading: '正在加载这一章…', loadFailed: '章节正文加载失败', retry: '重试', emptyBody: '这一章没有正文。',
            previous: '上一章', next: '下一章',
            marks: { added: '新章节', rewritten: '改了正文', renamed: '改了标题' }
          }
        },
        inspector: {
          work: {
            eyebrow: '作品信息', cover: '封面，点开看原图', coverEmpty: '作者没有设置封面',
            coverUnavailable: '封面文件 #{id} 已不可用', summaryEmpty: '作者没有填写简介'
          },
          author: { eyebrow: '作者', submissions: '名下作品', rejected: '处于驳回' },
          basics: {
            eyebrow: '稿件属性', type: '类型', status: '作品状态', visibility: '可见范围', rating: '内容分级',
            createdAt: '创建时间', updatedAt: '更新时间', publishedAt: '发布时间', rejectionReason: '驳回原因：{reason}'
          },
          revision: {
            DRAFT: '作者正在改修订稿（未提交）', IN_REVIEW: '修订稿等待审核', REJECTED: '修订稿被驳回，等待作者修改',
            updatedAt: '修订稿更新于 {date}', submittedAt: '提交于 {date}'
          },
          checks: { eyebrow: '自动检查', okTitle: '基础检查通过', okDescription: '没有发现缺失的内容或不可用的文件；内容质量与合规仍需人工判断。' },
          risk: {
            EMPTY_SUMMARY: { title: '缺少简介', description: '列表与分享卡片上没有内容概述，可以请作者补充。' },
            MISSING_REQUIRED_MEDIA: { title: '缺少主体内容', description: '视频没有分集、音乐没有曲目、图集没有图片，或游戏既没有文件也没有网盘链接。' },
            MEDIA_NOT_READY: { title: '有文件不可用', description: '引用的文件里有还没处理完、处理失败或已被隔离的，预览里已标出，暂不建议通过。' },
            NO_CHAPTER: { title: '没有章节', description: '小说至少要有一章才能通过。' },
            unknownTitle: '需要人工确认',
            unknownDescription: '系统返回检查代码：{code}'
          },
          media: { eyebrow: '引用的文件', hint: '作品当前引用的全部文件（含正文插图与附件），点名称打开。', empty: '没有引用文件。', fallback: '素材 #{id}' },
          roles: {
            COVER: '封面', GALLERY_IMAGE: '图集图片', GALLERY_THUMBNAIL: '图集缩略图', VIDEO: '视频', POSTER: '海报',
            SUBTITLE: '字幕', AUDIO: '音频', TRACK_COVER: '曲目封面', LYRICS: '歌词文件', GAME_PACKAGE: '游戏文件',
            BODY_IMAGE: '正文插图', ATTACHMENT: '附件', SOURCE: '来源材料', DOWNLOAD: '下载资源', PROMOTION: '宣传材料'
          },
          mediaStatus: { UPLOADING: '上传中', PROCESSING: '处理中', READY: '可用', FAILED: '处理失败', QUARANTINED: '已隔离', DELETED: '已删除' },
          note: { label: '内部审核备注', hint: '随结论记进审核历史，只有审核团队看得到' },
          history: {
            eyebrow: '审核历史', empty: '还没有审核记录。', reviewerFallback: '审核员 #{id}', internal: '内部：{note}', revision: '修订稿',
            actions: { APPROVE: '通过', REJECT: '驳回', REVISE: '审核员修订', TAKE_DOWN: '下架退回', DELETE: '删除' }
          }
        },
        // 审核员修订：直接修正线上内容
        moderatorEditor: {
          info: {
            eyebrow: '审核员修订', heading: '基本信息', hint: '修正的是线上内容，作者与投稿类型不能改；每次修订都记进审核历史。',
            title: '标题', summary: '简介', tags: '标签', tagsHint: '用逗号分隔多个标签，最多 30 个', tagsLabel: '作品标签'
          },
          cover: {
            eyebrow: '封面', heading: '选择封面', selectedAlt: '当前选择的封面', empty: '不使用封面', groupLabel: '作品封面',
            none: '不使用封面', imageFallback: '图片 #{id}', noImages: '这部作品没有可以做封面的图片。'
          },
          media: { eyebrow: '文件', heading: '附件与引用', hint: '补充附件，或把引用的文件换成新上传的' },
          body: { eyebrow: '正文', heading: '正文' },
          note: '修订说明',
          noteHint: '只有审核团队看得到：写清改了什么、为什么改',
          cancel: '取消',
          save: '保存修订'
        },
        // 审核员修订里的附件与媒体替换
        mediaEditor: {
          attachments: {
            heading: '文章附件',
            hint: '添加说明文件、来源材料或下载资源。',
            role: '附件用途',
            add: '新增附件',
            replace: '更换附件',
            remove: '移除 {name}',
            empty: '暂无可编辑附件。原有主媒体不会在这里被删除。'
          },
          references: {
            heading: '媒体引用',
            hint: '更换视频、音频、图片、字幕、歌词或游戏包；新文件必须与原文件类型一致。',
            undo: '撤销',
            replace: '更换文件',
            empty: '该稿件没有可替换的媒体引用。'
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
            unsupported: '不能把「{name}」作为附件上传：格式不在上传设置允许的范围内'
          }
        }
      }
    },
    recommendationMetrics: {
      scopeLabel: '展示范围', scopes: { ALL: '全部实际曝光', HOME: '首页', VIDEO: '视频', MUSIC: '音乐', GALLERY: '图集', LITERATURE: '文学', GAME: '游戏', LEGACY: '旧版统计' },
      title: '推荐效果',
      description: '汇总首页和分区个性化推荐中各推荐理由的曝光、点击与点击率，用于评估推荐效果与调整排序权重。',
      rangeLabel: '统计时段',
      range: '近 {days} 天',
      period: '{from} ~ {to}',
      note: '卡片至少一半可见并停留 1 秒，或被用户打开，才计入曝光。按账号、业务日期、分区和作品去重，点击归因于当天该分区首次曝光的推荐理由。仅统计开启个性化的登录用户，旧版统计单独保留。',
      impressions: '曝光',
      clicks: '点击',
      clickRate: '点击率',
      byReason: '按推荐理由',
      daily: '每日明细',
      empty: '这段时间还没有数据',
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
      description: '按用量查看标签，把同一事物的不同写法并成同义词；维护新用户首页兴趣引导的选项。',
      searchPlaceholder: '搜索标签名',
      total: '共 {count} 个标签',
      empty: '没有符合条件的标签',
      usage: '{count} 部作品',
      aliasOf: '同义词 → {name}',
      aliasCount: '{count} 个同义词',
      aliasSeparator: '、',
      noAliases: '没有同义词',
      inOnboarding: '引导选项',
      mergeInto: '设为同义词…',
      removeAlias: '取消同义词',
      aliasRemoved: '已取消「{name}」的同义词；已经改挂的作品保持不变',
      columns: {
        name: '标签',
        usage: '作品数',
        status: '同义词',
        actions: '操作'
      },
      merge: {
        title: '把「{name}」设为同义词',
        hint: '搜索并选择规范标签（同一事物最常用、最准确的写法）。只能并到规范标签上，本身是同义词的不能选。',
        searchPlaceholder: '输入规范标签的名字，回车搜索',
        noCandidates: '没有可选的规范标签',
        consequence: '挂着「{alias}」的 {count} 部作品会立即改挂「{canonical}」，以后填写「{alias}」也会自动换成「{canonical}」。取消同义词不会把作品改回去。',
        confirm: '合并',
        done: '已把「{alias}」并入「{canonical}」，{count} 部作品改挂完成'
      },
      options: {
        title: '兴趣引导选项',
        hint: '新用户第一次进首页时，可以从这些兴趣里挑几个；顺序即展示顺序。没有选项时不显示引导。在下方表格里加入或移出。',
        count: '{count} / {max}',
        empty: '还没有选项，首页不会显示兴趣引导。',
        full: '兴趣引导选项最多 {max} 个',
        join: '加入引导',
        leave: '移出引导',
        moveEarlier: '把「{name}」往前挪',
        moveLater: '把「{name}」往后挪',
        remove: '从引导中移除「{name}」'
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
        'content-policy': { title: '内容策略', desc: '发布审核、评论、弹幕与内容分级' },
        'download-policy': { title: '下载策略', desc: '下载登录要求与分档限流（标准用户 / 通行证）' },
        'upload-policy': { title: '上传设置', desc: '全局后缀白名单、黑名单与各类文件大小' },
        'community-policy': { title: '社区策略', desc: '社区发帖、审核与浏览权限' },
        'mall-policy': { title: '商城策略', desc: '货币、积分兑换与交易规则' },
        'mall-payment': { title: '商城支付', desc: '易支付现金通道的网关与商户凭据' },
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
        remove: '删除第 {number} 句', empty: '句库还空着，添加一句喜欢的话吧。',
        invalid: '请填写不重复的句子，每句最多 200 字，出处最多 80 字，句库最多 200 条。'
      },
      sensitivePlaceholder: '出于安全已隐藏；留空表示不修改',
      mailTest: {
        title: '发送测试邮件',
        description: '用已保存的设置真的发一封信。建议发给发件邮箱自己，收到就说明设置可用。',
        recipient: '收件地址',
        send: '发送测试邮件',
        sending: '发送中…',
        saveFirst: '有未保存的修改：测试用的是已保存的设置，请先保存再测。',
        delivered: '已经发出，请到 {recipient} 查收（也看看垃圾邮件箱）。',
        detail: '服务器返回：{detail}',
        failure: {
          NOT_CONFIGURED: '邮件发送还没开启，或必填项没填齐',
          CONNECTION: '连不上邮件服务器：请检查服务器地址与端口，以及服务器所在网络能否访问外网',
          TLS: '加密握手失败：请检查加密方式与端口是否对应（SSL 常用 465，STARTTLS 常用 587）',
          AUTHENTICATION: 'SMTP 认证失败：请检查用户名与密码，部分邮箱要填客户端授权码',
          RECIPIENT_REJECTED: '邮件服务器拒收了这个收件地址',
          OTHER: '邮件没能发出'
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
          document: { title: '文档附件', desc: '审核台给稿件补的文档附件' }
        }
      },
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
          epayGateway: '易支付网关地址',
          epayPid: '商户号（PID）',
          epayKey: '商户密钥（KEY）'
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
          sensitiveWords: '命中词将被拦截 / 替换；多个用英文逗号分隔'
        },
        download_policy: {
          requireLogin: '关闭后游客也可下载（不建议）；限流是防盗链与批量抓取的核心闸门',
          ipPerHour: '跨账号维度：同一 IP 每小时下载总数上限，拦截多账号轮换抓取',
          linkHosts: '每行一个域名，自动放行其子域名；清空则恢复内置的常用网盘列表。只在作者保存游戏时校验，已发布的链接不受影响。'
        },
        community_policy: { dailyPostLimit: '0 表示不限制' },
        mall_policy: {
          // 点明它不影响管理员权限，否则运营会担心「关了审核就管不了商品」而不敢关
          requireProductReview: '开启时商户提交的商品先进待审队列，关闭则直接上架。无论开关如何，管理员始终可以修改、驳回、强制下架与删除商品。',
          minWithdrawAmount: '店铺单笔申请提现不能少于这个金额，可以有两位小数，最高 100000 元。'
        },
        mall_payment: {
          epayGateway: '易支付兼容接口的网关地址，不要带末尾斜杠；回跳与异步通知由后端按它拼接。',
          epayKey: 'MD5 密钥，用于签名与验签；泄露等于别人能伪造支付回调。'
        },
        storage_config: {
          mediaUploadProvider: '切换后只影响新建上传会话；已有会话继续使用创建时绑定的存储服务。凭据通过服务端环境变量配置。',
          mediaDeliveryMode: 'S3 预签名与 Worker 网关均为短期授权；Worker 模式需先部署品牌域名网关。',
          s3Endpoint: 'Cloudflare R2、MinIO、OSS/COS S3 兼容接口均可使用。',
          workerGatewayBaseUrl: '例如 https://bucket.eqmemory.cn，不包含对象路径。'
        },
        announcement: { maintenanceMode: '开启后仅管理员可访问（需后端配合拦截）' },
        user_policy: {
          requireEmailVerification: '新用户注册前要先收邮件验证码。需要先在「邮件」里开启发信并测试通过；开着的时候邮件发不出去，就没法注册。'
        },
        mail_config: {
          mailEnabled: '关着时不发任何邮件：找回密码、更换邮箱会提示暂不可用。',
          smtpPort: '常见组合：SSL 用 465，STARTTLS 用 587。',
          smtpAuth: '发信前用下面的用户名和密码登录邮件服务器。公网邮箱服务都要求开着，只有按来源地址放行的内网中继才关掉。',
          smtpPassword: '部分邮箱（如 QQ、网易）这里要填客户端授权码而不是登录密码。',
          subjectPrefix: '加在每封信的标题前，例如 [EquestriaMemory]。',
          footerText: '附在每封信的末尾，例如「此信为系统邮件，请不要直接回复」。'
        }
      },
      opt: {
        role: { USER: '普通用户', EDITOR: '审核员', MERCHANT: '商户', VIP: '会员', ADMIN: '管理员' },
        storage: { local: '本地', '123pan': '123 云盘', oss: '阿里云 OSS', s3: 'S3 兼容存储' },
        delivery: { local: '后端受控读取', s3Presign: 'S3 预签名地址', workerGateway: 'Cloudflare Worker 网关' },
        level: { info: '信息', warning: '警告', critical: '严重' },
        smtpSecurity: { SSL: 'SSL/TLS（常用 465 端口）', STARTTLS: 'STARTTLS（常用 587 端口）', NONE: '不加密（仅限内网）' }
      }
    }
  }
}
