/**
 * 内容页文案：首页 hero、各类频道页（视频/音乐/图库等）、视频详情页。
 *
 * 这一类是真正"业务页面"的文案，跟前端各 page 一一对应，体量最大。
 */
export default {
  contentAccess: { membersOnly: '这部作品仅向已登录用户开放，请登录后阅读。', login: '登录后阅读' },
  galleryCarousel: { select: '切换到 {title}', previous: '上一个图集', next: '下一个图集' },
  videoCarousel: { likes: '喜欢 {count}', label: '精选视频', carousel: '轮播', watch: '观看视频', selectLabel: '选择精选视频', select: '切换到 {title}', previous: '上一个精选视频', next: '下一个精选视频' },
  contentDiscovery: {
    allCategories: '全部分类', browseCatalogue: '浏览完整目录',
    recommendationEnd: '已经没有余粮啦，看看其他内容吧~',
    emptyRecommendations: '暂时没有匹配的推荐，试试切换其他分类或排序吧~',
    shuffle: '换一换', refresh: '刷新',
    recommended: '推荐', loadFailed: '内容加载失败，请重试', empty: '暂无可展示的作品',
    all: '全部', latest: '最新', trending: '热门', ordering: '内容排序', categories: '选择子分类',
    titles: { VIDEO: '探索视频', MUSIC: '探索音乐', LITERATURE: '探索文学', GAME: '探索游戏', GALLERY: '探索图集' },
    descriptions: { VIDEO: '浏览创作者发布的视频与影像作品', MUSIC: '发现喜欢的音乐与专辑', LITERATURE: '发现故事与长短篇作品', GAME: '寻找下一款想玩的游戏', GALLERY: '浏览创作者发布的全部画集与视觉作品' }
  },
  musicCarousel: { listen: '聆听音乐', label: '热门音乐推荐', carousel: '轮播', previous: '上一项音乐推荐', next: '下一项音乐推荐', select: '切换到 {title}' },
  home: {
    heroTitle: 'EUFRAME NEXT',
    heroSubtitle: 'CONNECT TO THE WORLD OF LOVE',
    recommended: '推荐',
    latest: '最新',
    refresh: '换一换',
    manageRecommendations: '推荐设置',
    following: '关注',
    loadFailed: '内容加载失败，请稍后重试',
    loadMoreFailed: '加载更多失败',
    retry: '重试',
    filters: {
      video: '视频',
      music: '音乐',
      games: '游戏',
      gallery: '图集'
    },
    types: {
      video: '视频',
      music: '音乐',
      gallery: '图集',
      game: '游戏资源',
      literature: '文学'
    },
    inserts: {
      todayMusic: '今日音乐',
      musicTrackOne: '夏日的风',
      musicTrackTwo: '星河漫游',
      trending: '综合热榜',
      trendingOne: '今天热度最高的视频',
      trendingTwo: '新歌飙升榜'
    },
    cardTitle: '内容卡片',
    cardMeta: 'User_1 · 3 天前'
  },
  // 首页「关注」频道：B 站动态式的时间线（作品 + 社区帖子）
  feed: {
    following: {
      railStartLabel: '我的关注',
      sidebarLabel: '推荐创作者',
      filter: { label: '动态类型', ALL: '全部', CONTENT: '作品', FORUM_TOPIC: '帖子' },
      action: {
        VIDEO: '投稿了视频',
        MUSIC: '发布了音乐',
        LITERATURE: '发布了文章',
        GALLERY: '发布了图集',
        GAME: '发布了游戏',
        FORUM_TOPIC: '发布了帖子'
      },
      footer: {
        share: '分享',
        comment: '评论',
        like: '点赞',
        favorite: '收藏',
        shareCopied: '链接已复制'
      },
      menu: { label: '更多操作', unfollow: '取消关注', copyLink: '复制链接' },
      unfollowed: '已取消关注 {name}',
      // 列表不做逐人的阅读权限判断，受限帖子的正文一律不下发；这里只说清楚怎么看得到
      restricted: {
        REPLY: '正文回复后可见',
        VIP: '正文仅通行证持有者可见',
        other: '正文请进入帖子查看'
      },
      signIn: {
        message: '登录后就能在这里看到你关注的人的新作品和新帖子',
        action: '去登录'
      },
      empty: {
        none: '你还没有关注任何人',
        quiet: '关注的人最近没有更新',
        filtered: '这一类动态暂时没有',
        author: '{name} 暂时没有动态'
      },
      suggest: {
        title: '推荐关注',
        subtitle: '最近活跃的创作者',
        creatorStats: '{works} 个作品 · {likes} 获赞',
        follow: '关注',
        followAria: '关注 {name}',
        none: '暂时没有可推荐的创作者'
      },
      authors: {
        title: '我的关注',
        count: '共 {count} 人',
        all: '全部动态',
        only: '只看 {name} 的动态',
        loadMore: '加载更多'
      },
      scope: {
        title: '只看 {name}',
        profile: '进入主页',
        clear: '看全部'
      },
      viewer: {
        following: '关注',
        followers: '粉丝',
        works: '作品'
      }
    }
  },
  pages: {
    paymentChannel: { choosePerOrder: '下单后，请在订单中心为每张订单选择支付渠道。', label: '在线支付渠道', loading: '正在加载可用渠道…', unavailable: '暂时没有可用的在线支付渠道', alipay: '支付宝', wechat: '微信支付', continue: '前往支付' },
    common: {
      empty: '暂无可展示的内容'
    },
    video:      { title: '视频',     description: '海量影像内容，发现你想看的世界', sections: { featured: '精选推荐', subtext: '编辑精选 · 每日更新' } },
    gallery:    { title: '图库',     description: '一图胜千言，记录与分享精彩瞬间', shelves: { popular: { title: '精选画廊', subtitle: '社区热度与高赞视觉艺术精选', viewWork: '欣赏图集', previous: '上一组图集', next: '下一组图集', empty: '暂无精选图集' }, trending: { title: '热门画集', subtitle: '发现近期最受欢迎的插画与图集作品' } }, sections: { allGenres: '全部', explore: '探索图集', exploreSubtext: '浏览创作者发布的全部画集与视觉作品' } },
    music:      { title: '音乐', description: '跨越流派的声音，唤起每一次共鸣', emptyAll: '暂时还没有发布音乐', fallback: { artist: '未知音乐人', single: '单曲', untitled: '未命名曲目' }, collections: { back: '返回音乐首页', navigation: '音乐列表分类', loadFailed: '音乐列表加载失败，请稍后重试', loadMoreFailed: '加载更多音乐失败', retry: '重试', popular: { tab: '热门', title: '热门音乐', description: '社区近期最受关注的音乐', empty: '暂无热门音乐' }, latest: { tab: '最新', title: '最新音乐', description: '刚刚发布的新曲与新作', empty: '暂无最新音乐' } } },
    games:      { title: '游戏',     description: '发现好玩的游戏，分享你的战绩', shelves: { popular: { title: '热玩精选', subtitle: '近期社区热度较高的游戏作品', ranking: '热门排行', featuredLabel: '编辑精选', viewsLabel: '浏览', likesLabel: '喜欢', publisherLabel: '发布者', engineLabel: '引擎', carousel: '轮播', viewGame: '探索游戏', otherSelections: '其他精选游戏', previous: '上一款游戏', next: '下一款游戏', selectGame: '切换到 {title}', empty: '暂无热门游戏', error: '热门游戏加载失败' } }, sections: { latest: '最新上架', latestSubtext: '最近发布和收录的游戏资源', loadFailed: '游戏列表加载失败，请稍后重试', retry: '重试', empty: '暂无游戏内容' } },
    literature: { title: '文学',     description: '从短篇到长卷，享受沉浸式阅读', readingMinutes: '{count} 分钟', readingHours: '{count} 小时', metrics: { words: '篇幅', readingTime: '阅读时间', views: '阅读', likes: '喜欢' }, shelves: { popular: { title: '热门阅读', subtitle: '从封面、摘要与读者热度中挑选下一篇作品', ranking: '读者热榜', covers: '作品封面', carousel: '轮播', viewWork: '阅读作品', previous: '上一篇作品', next: '下一篇作品', selectBook: '切换到 {title}', empty: '暂无热门文学', error: '热门文学加载失败' } }, sections: { latest: '最新作品', latestSubtext: '刚刚发布的故事与长短篇作品', loadFailed: '文学列表加载失败，请稍后重试', retry: '重试', empty: '暂无文学作品' } },
    community:  { title: '社区讨论', description: '在这里说出你的想法' },
    market: {
      home: {
        discovery: '商城导购', arrivals: '最近上架',
        viewProduct: '看看这件', previous: '上一件上新商品', next: '下一件上新商品',
        promotions: '正在优惠', promotionHint: '喜欢的周边，趁优惠带回家', promotionsFailed: '活动商品暂时无法加载', originalPrice: '活动前价格',
        shortcuts: '商城快捷入口', orders: '我的订单', cart: '购物车', browse: '逛逛好物', categories: '商品分类', sort: '排序'
      },
      shop: {
        notFound: '店铺不存在或暂未营业', draftTooLong: '草稿过长，请缩短内容后再插入商品信息',
        title: '店铺', contact: '客服', visit: '进店', search: '搜索店内商品', searchButton: '搜索',
        loadFailed: '店铺资料加载失败，店铺可能已暂停营业', contactFailed: '暂时无法联系店铺客服，请稍后重试',
        serviceTitle: '{name} · 店铺客服', receivedBy: '由 {name} 接待', insertProduct: '插入商品信息',
        inquiry: '你好，我想咨询商品「{title}」：{url}'
      },
      title: '周边商城', description: '精选周边好物，喜欢就带回家',
      empty: '这个分类下还没有在售商品',
      filters: {
        all: '全部',
        // 子分类行的「全部」语义是「该根分类下全部」，与根行的全站「全部」不是一回事
        allChildren: '全部',
        currencyLabel: '币种筛选',
        currencyAll: '全部',
        currencyCash: '现金',
        currencyPoints: '积分',
        inStockOnly: '仅看有货',
        priceRangeLabel: '价格区间',
        minPrice: '最低价',
        maxPrice: '最高价',
        priceApply: '确定',
        cashUnit: '¥',
        pointsUnit: '积分',
        clear: '清空筛选',
        empty: '没有符合当前筛选条件的商品',
        priceError: {
          invalid: '请输入有效的价格数字',
          negative: '价格不能为负数',
          inverted: '最低价不能高于最高价'
        }
      },
      sort: { latest: '最新', sales: '销量最高', rating: '评分最高', price: '价格' },
      // 搜索入口在顶栏，这里只剩'搜完之后'的提示与出口
      search: {
        resultsFor: '“{keyword}” 的搜索结果',
        clear: '清除',
        empty: '没有找到与“{keyword}”相关的商品'
      },
      resultCount: '共 {count} 件',
      card: {
        money: '¥{amount}',
        points: '{points} 积分',
        // 现金价与积分价同时存在时是「二选一」，不是加总
        priceSeparator: ' 或 ',
        from: '起',
        noPrice: '暂无报价',
        soldOut: '已售罄',
        unknownSeller: '未知卖家',
        discount: '{tenths} 折',
        skuCount: '{count} 种规格'
      },
      detail: {
        totalPrice: '{count} 件商品合计 {price}，不含运费与结算优惠',
        gallery: '商品媒体与图册',
        videoTab: '视频',
        photosTab: '图册',
        galleryVideo: '商品介绍视频',
        mediaModeSwitch: '切换商品视频与图册',
        previewImage: '查看大图',
        noImage: '暂无商品图片',
        imageLoadFailed: '商品图片加载失败',
        imagePosition: '{index} / {total} 张商品图',
        skus: '选择规格',
        galleryImage: '商品图 {index}',
        attributes: '商品参数',
        viewGrid: '图片',
        viewList: '列表',
        skuView: '规格展示方式',
        stock: '库存 {count}',
        unlimitedStock: '现货充足',
        quantity: '数量',
        addToCart: '加入购物车',
        buyNow: '立即购买',
        favorite: '收藏',
        unfavorite: '已收藏',
        addedToCart: '已加入购物车',
        description: '商品详情'
      },
      pricing: {
        title: '价格与优惠',
        activityPrice: '活动价',
        goodsPrice: '商品合计',
        applied: '已享',
        available: '可享',
        save: '省',
        saved: '已省',
        quantityTotal: '{count} 件合计',
        details: '优惠明细',
        beforeDiscount: '活动前商品合计',
        productDiscount: '商品折扣',
        appliedRule: '全部规格适用，已计入价格，无需领取。',
        shopDiscount: '店铺满减',
        shopDiscountRule: '同店商品合并结算，按折后金额选择满足条件的最高一档，仅限现金支付。',
        checkoutNote: '商品金额按当前规格和数量计算，运费及可用优惠在结算时确认。',
        offersFailed: '运费与店铺优惠暂时无法加载'
      },
      // 商品折扣展示。
      productDiscount: {
        badge: '限时 {tenths} 折',
        ongoingBadge: '{tenths} 折',
        ongoing: '长期有效',
        endsIn: '距结束 {time}',
        endsAt: '{time} 结束',
        ended: '限时折扣已结束，刷新查看最新价格',
        refresh: '刷新',
        days: '{count} 天'
      },
      // 店铺优惠：只是展示，一张单实际收多少由结算时算
      offers: {
        title: '店铺优惠',
        shipping: '运费',
        spendDiscount: '满减',
        shippingFee: '运费 {fee}',
        freeShipping: '包邮',
        freeOverAmount: '满 ¥{amount} 包邮',
        freeOverPoints: '满 {points} 积分包邮',
        separator: '，',
        tier: '满 {threshold} 减 {discount}',
        cashOnly: '现金支付可享',
        until: '{time} 截止'
      },
      evaluations: {
        title: '买家评价',
        summaryLink: '{count} 条评价',
        positiveRate: '好评率 {rate}%',
        // 分档由后端按星数算好：4–5 星好评、3 星中评、1–2 星差评
        filters: { all: '全部', with_images: '有图', positive: '好评', neutral: '中评', negative: '差评' },
        empty: '还没有人评价这件商品',
        emptyFiltered: '这个筛选下还没有评价',
        loadMore: '查看更多评价',
        // 匿名评价与账号已注销的作者都显示成这一句：服务端不下发，前端也无从区分
        anonymous: '匿名买家',
        sku: '规格：{name}',
        noText: '该买家只打了分，没有写评价',
        // 买家逾期未评时由系统记下；不露作者，也不当作买家的话呈现
        systemDefault: '系统默认好评',
        systemDefaultText: '买家未在评价期内作出评价，系统默认给出好评。',
        systemDefaultsIncluded: '含 {count} 条系统默认好评',
        reply: '商家回复：',
        scoreLabel: '评分',
        scoreOption: '{score} 星，{name}',
        scoreNames: { 1: '非常差', 2: '差', 3: '一般', 4: '满意', 5: '非常满意' },
        photoOf: '晒图 {index} / {total}',
        previousPhoto: '上一张',
        nextPhoto: '下一张'
      }
    },
    cart: {
      title: '购物车',
      description: '勾选要买的商品，按商户分组结算',
      empty: '购物车还是空的，去逛逛吧',
      browseMarket: '去逛商城',
      loadFailed: '购物车加载失败，请稍后重试',
      retry: '重试',
      unknownSeller: '未知卖家',
      unavailableGroup: '失效商品',
      clearUnavailable: '清理失效商品',
      selectItem: '选择该商品',
      selectAll: '全选',
      selectedCount: '已选 {count} 件',
      // 购物车只按单价加总；运费与满减按店算，结算时由服务端给出
      total: '商品合计：',
      totalHint: '不含运费与满减，结算时计算',
      remove: '删除',
      checkout: '去结算'
    },
    checkout: {
      title: '确认订单',
      paymentRegion: '支付方式与说明',
      // 金额来自后端报价（与下单同一段定价）；下单时再核对一次，变了会请买家重新确认
      previewHint: '运费、满减与限时折扣由平台计算；提交时价格若有变动，会请你确认新的金额。',
      calculating: '计算中…',
      priceChanged: '价格有变动，已按最新价格重新计算，请确认后再提交',
      summary: {
        goods: '商品金额',
        discount: '满减',
        shipping: '运费',
        freeShipping: '包邮',
        freeShippingGap: '再买 {amount} 即可包邮',
        subtotal: '小计'
      },
      address: {
        title: '收货地址',
        empty: '还没有收货地址，添加一个才能下单。',
        add: '新增地址',
        manage: '管理收货地址',
        change: '更换',
        collapse: '收起',
        defaultTag: '默认',
        saveAndUse: '保存并使用',
        returnsToCheckout: '保存后返回确认订单',
        backToCheckout: '返回确认订单'
      },
      sku: '规格',
      unitPrice: '单价 {price}',
      payment: '支付方式',
      methods: {
        balance: { label: '余额支付', available: '可用余额 ¥{amount}', insufficient: '余额不足，可用 ¥{amount}' },
        cash: { label: '在线支付', available: '支付宝 / 微信扫码，跳转易支付付款' },
        points: { label: '积分支付', available: '可用 {points} 积分', insufficient: '积分不足，可用 {points} 积分' },
        // 不可用也照样列出来并写明原因，而不是悄悄藏掉
        unsupported: '所选商品不支持这种方式'
      },
      // 现金类付法里夹着只收积分的商品：那几张单下单后自动用积分付
      pointsAlso: '另有 {points} 积分的商品用积分支付',
      itemCount: '共 {count} 件',
      payable: '实付',
      blockers: {
        empty: '所选规格已下架，请重新选择',
        soldOut: '所选规格已售罄',
        address: '请先添加收货地址',
        unpayable: '「{merchant}」的商品里同时有只能现金和只能积分购买的，请分开结算',
        noMethod: '余额与积分都不够支付这笔订单'
      },
      submit: '立即支付',
      submitCombined: '合并支付',
      submitting: '提交中…',
      submitted: '支付成功',
      combinedPaymentHint: '将合并发起 {count} 笔订单的在线支付，付款后各店铺分别发货。',
      previousCheckout: '这次结算已有订单，确认金额发生了变化，请先核对原订单。',
      submittedSplit: '下单成功：已按商户拆成多张订单，请在订单中心逐单完成支付',
      submittedUnpaid: '订单已提交，部分订单未能完成支付，可在订单中心继续支付'
    },
    orders: {
      passExpiry: '该笔订单兑换后的有效期：{expiry}',
      passExpiryUnknown: '该笔订单未记录当时的到期时间，当前权益请查看内容权限。',
      paymentGroupSynced: '合并支付已确认，{count} 笔订单状态已更新',
      title: '我的订单',
      detailTitle: '订单详情',
      orderInfo: '订单信息',
      orderAmount: '订单金额',
      paidAmount: '实付款',
      payableAmount: '应付款',
      priceBreakdown: '价格明细',
      // 合计怎么来的：买家、店主、平台的订单详情共用
      charges: {
        goods: '商品金额',
        discount: '满减',
        discountCashOnly: '满减（现金支付时）',
        shipping: '运费',
        freeShipping: '包邮'
      },
      numberLabel: '订单编号',
      copyNumber: '复制订单编号',
      copied: '订单编号已复制',
      copyFailed: '复制失败，请手动选择订单编号',
      createdAt: '下单时间',
      paidAt: '付款时间',
      paymentMethod: '支付方式',
      paymentMethodValue: { points: '积分', balance: '余额', cash: '在线支付' },
      cancelledAt: '取消时间',
      itemCount: '共 {count} 件商品',
      placed: '订单已提交',
      paymentConfirmed: '付款已确认',
      shipped: '商家已发货',
      completed: '订单完成',
      // 售后退款后进度条的终点（取代「订单完成」）
      refundCompleted: '退款完成',
      progress: '订单进度',
      eventDetails: '查看记录详情',
      loadFailed: '订单信息加载失败，请重试',
      priceOptionsHint: '此订单支持现金或积分计价，以上为下单时的可选价格。',
      statusHint: {
        pending_payment: '订单已提交，请选择支付方式完成付款。若已付款，可刷新支付状态。',
        paid: '已确认收到付款，订单等待商家发货。',
        shipped: '商家已发货，收到货后请确认收货；超过确认期限系统会自动确认。',
        fulfilled: '本次订单已完成，感谢你的支持。',
        cancelled: '订单已关闭，无需继续付款。',
        refunded: '售后退款已原路退回，这张订单已经结束。'
      },
      empty: '还没有订单',
      emptyFiltered: '没有找到匹配的订单',
      resetFilters: '重置筛选',
      searchLabel: '搜索订单',
      searchPlaceholder: '搜索订单号、商品名称、规格或店铺名',
      filterAll: '全部',
      status: {
        pending_payment: '待支付',
        paid: '待发货',
        shipped: '已发货',
        fulfilled: '已完成',
        cancelled: '已取消',
        refunded: '已退款'
      },
      afterSale: {
        title: '售后',
        apply: '申请售后',
        view: '查看售后',
        applyHint: '商品有问题或不想要了，可以申请退款或退货退款。',
        limitReached: '这张订单已经申请过 {max} 次售后，不能再申请了。如有问题请联系平台。'
      },
      confirmReceipt: '确认收货',
      receiptConfirmed: '已确认收货',
      shipment: {
        title: '收货与物流',
        receiver: '收货人',
        address: '收货地址',
        tracking: '物流单号',
        trackQuery: '查询物流：{trackingNo}',
        note: '商家留言',
        notShipped: '商家还没有发货，请耐心等待。'
      },
      orderNoLabel: '订单号',
      orderNo: '订单号 {no}',
      merchant: '商户 {id}',
      linesSummary: '{names} 等 · 共 {count} 件',
      detail: '查看详情',
      buyAgain: '再次购买',
      buyingAgain: '加购中…',
      buyAgainAddedAll: '已将 {added} 件商品加入购物车',
      buyAgainPartial: '已加入 {added} 件商品，{skipped} 件已失效或不可购买已跳过',
      buyAgainNoneAdded: '订单中的商品均已下架或暂不可购买',
      goToCart: '去购物车',
      back: '返回订单列表',
      payWithPoints: '积分支付',
      payWithBalance: '余额支付',
      balanceInsufficient: '余额不足（当前 ¥{amount}）',
      payWithCash: '现金支付',
      mixedPayment: '订单同时含现金与积分商品行，暂不支持合并支付',
      sync: '刷新支付状态',
      syncing: '刷新中…',
      synced: '已刷新支付状态',
      cancel: '取消订单',
      cancelTitle: '取消订单',
      cancelHint: '将取消订单 {no}：库存会回补，此操作不可撤销。',
      cancelReason: '取消原因：{reason}',
      paid: '已支付订单 {no}',
      cancelled: '已取消订单 {no}',
      operationFailed: '操作失败',
      events: '订单动态',
      noEvents: '暂无动态',
      eventTransition: '{from} → {to}',
      actor: { buyer: '买家', merchant: '商户', admin: '平台', system: '系统' },
      lineProduct: '商品',
      lineSku: '规格',
      lineUnitPrice: '单价',
      lineQuantity: '数量',
      lineTotal: '小计',
      evaluation: {
        title: '评价商品',
        evaluate: '评价',
        evaluated: '已评价',
        score: '评分',
        scoreRequired: '点星星打分',
        content: '评价内容（选填）',
        contentPlaceholder: '说说商品怎么样，给其他买家做个参考',
        photos: '晒图（选填）',
        addPhoto: '添加图片',
        removePhoto: '移除第 {index} 张图片',
        photoLimit: '最多 {max} 张图片，多选的几张没有上传',
        anonymous: '匿名评价',
        anonymousHint: '商品页和卖家那里都不显示你的昵称与头像',
        finalHint: '提交后不能修改',
        submit: '提交评价',
        submitting: '提交中…',
        submitted: '评价已提交，感谢你的反馈',
        hidden: '这条评价已被平台屏蔽，不再公开展示。',
        hiddenReason: '理由：{reason}'
      }
    },
    // 买家的售后（退款、退货）；售后详情里的时间线、退款记录两侧共用这里的文案
    afterSales: {
      title: '退款售后',
      description: '你申请过的退款和退货都在这里：查看进度、寄回商品，对店主的处理有异议时申请平台介入。',
      detailTitle: '售后详情',
      back: '返回售后列表',
      empty: '还没有售后记录。需要退款时，在订单详情里点「申请售后」。',
      loadFailed: '售后信息加载失败，请重试',
      orderNoLabel: '订单号',
      orderNo: '订单号 {no}',
      detail: '查看详情',
      viewOrder: '查看订单',
      unknownShop: '未知店铺',
      type: { refund_only: '仅退款', return_and_refund: '退货退款' },
      typeHint: {
        refund_only: '不用寄回商品，店主同意后直接退款。适合还没发货、没收到货，或收到了但不需要退回的情况。',
        return_and_refund: '先把商品寄回给店主，店主确认收到后再退款。'
      },
      status: {
        requested: '等待店主处理',
        rejected: '店主已拒绝',
        escalated: '平台介入中',
        awaiting_return: '待寄回商品',
        return_shipped: '等待店主确认收货',
        refunding: '退款中',
        refunded: '已退款',
        withdrawn: '已撤回',
        closed: '已关闭'
      },
      statusHint: {
        requested: '你的申请已经提交，正在等店主处理。',
        rejected: '店主拒绝了你的申请。',
        escalated: '你已申请平台介入，平台会查看订单记录和双方的说明后给出处理结果。',
        awaiting_return: '店主同意了退货，请把商品寄回下面的地址，寄出后填写运单号。',
        return_shipped: '你已寄回商品，正在等店主确认收货。',
        refunding: '正在原路退款，请留意到账情况。',
        refunded: '退款已原路退回，这次售后已经完成。',
        withdrawn: '你已撤回这次售后申请。',
        closed: '这次售后已经关闭。'
      },
      deadline: {
        requested: '店主需在 {due} 前处理，逾期未处理将视为同意。',
        rejected: '如果不认可店主的处理，可以在 {due} 前申请平台介入，逾期售后将关闭。',
        awaiting_return: '请在 {due} 前寄回，逾期售后将关闭。',
        return_shipped: '店主在 {due} 前没有确认收货的，将视为已经收到并退款。'
      },
      escalationExpired: '申请平台介入的期限已过，这次售后即将关闭。',
      refund: {
        title: '退款',
        explain: {
          points: '退回 {points} 积分到你的积分账户',
          balance: '退回 ¥{amount} 到你的余额',
          cash: '原路退回 ¥{amount} 到你付款时用的账户，到账时间以支付渠道为准'
        },
        route: {
          points: '退回到你的积分账户',
          balance: '退回到你的余额',
          cash: '原路退回到你付款时用的账户'
        }
      },
      refunds: {
        title: '退款记录',
        refundNo: '退款单号',
        method: '退回方式',
        value: '退款',
        createdAt: '发起时间',
        finishedAt: '完成时间',
        status: { processing: '处理中', succeeded: '已退回', failed: '没退成', unknown: '核对中' },
        problem: '这笔退款遇到了问题，平台正在处理，钱不会丢。'
      },
      timeline: {
        title: '售后进度',
        requested: '提交了售后申请',
        transition: '{from} → {to}',
        refundUpdate: '退款进展有更新',
        refundProgress: {
          RETRIED: '平台重新发起了退款',
          FAILED: '这次退款没有成功，钱没有动，平台会继续处理',
          UNKNOWN: '退款结果待核实，平台正在向支付通道核对'
        },
        empty: '暂无记录'
      },
      actor: { buyer: '买家', merchant: '店主', admin: '平台', system: '系统' },
      info: {
        title: '申请信息',
        type: '售后类型',
        reason: '申请原因',
        createdAt: '申请时间',
        order: '订单',
        shop: '店铺'
      },
      resolution: { merchant: '店主的答复', admin: '平台的答复', system: '系统说明', fallback: '处理说明' },
      returnAddress: {
        title: '退货寄到这里',
        hint: '这是店主同意退货时给出的地址，请按它寄回。',
        receiver: '收件人',
        phone: '电话',
        address: '地址',
        copy: '复制收件信息',
        copied: '收件信息已复制',
        copyFailed: '复制失败，请手动选择地址'
      },
      shipReturn: {
        title: '填写寄回信息',
        hint: '商品寄出后，填写承运商和运单号，店主才能查到物流。',
        carrier: '承运商',
        trackingNo: '运单号',
        submit: '提交寄回信息',
        done: '寄回信息已提交'
      },
      returnShipment: { title: '你寄回的物流', tracking: '物流', shippedAt: '寄出时间' },
      withdraw: {
        action: '撤回申请',
        title: '撤回售后申请',
        hint: '撤回后这次售后就结束了。撤回的申请也计入次数，每张订单最多申请 {max} 次。',
        confirm: '确认撤回',
        done: '已撤回售后申请'
      },
      escalate: {
        action: '申请平台介入',
        title: '申请平台介入',
        hint: '平台会查看订单记录和双方的说明后作出裁定：支持你，就按原申请退款；不支持，这次售后关闭。',
        noteLabel: '补充申诉说明（选填）',
        notePlaceholder: '补充说明你的理由或对店主答复的异议，方便平台核实',
        evidenceLabel: '补充凭证图片（选填）',
        evidenceHint: '最多上传 {max} 张私有图片（JPEG / PNG / WebP，单张不超过 {maxMb} MB），仅买卖双方与平台可见。',
        confirm: '确认申请',
        done: '已申请平台介入，请等待平台处理'
      },
      evidence: {
        label: '凭证图片（选填）',
        hint: '最多上传 {max} 张私有图片（JPEG / PNG / WebP，单张不超过 {maxMb} MB），仅买卖双方与平台可见。',
        add: '添加图片',
        remove: '移除图片',
        previewImage: '查看大图（第 {index} 张）',
        imageAlt: '售后凭证图片 {index}',
        lightboxTitle: '售后凭证图片',
        invalidType: '仅支持上传 JPEG、PNG 或 WebP 格式的图片',
        fileTooLarge: '单张图片大小不能超过 {maxMb} MB',
        tooMany: '单次最多上传 {max} 张凭证图片',
        uploadFailed: '凭证图片上传失败，请重试'
      },
      request: {
        title: '申请售后',
        typeLabel: '你想怎么处理',
        reason: '申请原因',
        reasonPlaceholder: '说说遇到了什么问题，方便店主尽快处理',
        reasonCount: '{count}/{max}',
        refundTitle: '钱怎么退',
        wholeOrder: '售后按整单办理，退回这张订单的全部实付，并且原路退回。',
        remaining: '每张订单最多申请 {max} 次售后（撤回的也算），这张订单还能申请 {count} 次。',
        submit: '提交申请',
        submitting: '提交中…',
        submitted: '售后申请已提交'
      }
    },
    payResult: {
      title: '支付结果',
      description: '易支付回跳确认',
      success: '支付成功',
      successHint: '订单已支付，商家会尽快处理。',
      groupSuccessHint: '已合并支付 {count} 笔订单，各商家会尽快处理。',
      pending: '支付确认中',
      pendingHint: '支付结果回调可能有延迟；若已完成付款，可稍等片刻后刷新状态。',
      refresh: '刷新状态',
      refreshing: '刷新中…',
      failed: '支付未完成',
      failedHint: '订单未支付或已取消。如有疑问请联系客服。',
      viewOrder: '查看订单',
      viewOrders: '查看订单列表',
      backToOrders: '返回订单中心',
      syncFailed: '暂时无法确认支付状态',
      syncFailedHint: '支付状态查询失败，请刷新状态重试。若已付款，请勿重复付款。'
    }
  },
  recommendations: { title: '更多内容', subtitle: '继续探索社区里的热门作品' },
  detailError: { timeout: '加载超时，请检查网络后重试' },
  contentMeta: { introduction: '简介', tagged: '标签：{tag}', browseTag: '浏览标签「{tag}」', moreTags: '查看其余 {count} 个标签', collapseTags: '收起', allTags: '全部标签', clearTag: '清除标签筛选', expandTitle: '展开完整标题', collapseTitle: '收起标题', actionsRegion: '互动操作', sidebarRegion: '相关信息与推荐' },
  download: {
    settings: {
      title: '资源下载设置', description: '按文件设置下载条件，额外附件也在这里添加。在线播放和阅读遵循各自权限。',
      extraTitle: '附加下载文件（选填）', extraDescription: '用于挂载攻略手册、设定集、工程源码等独立附件；上方主媒体的下载条件请直接在对应卡片中设置。',
      count: '{count} 项资源', permissionFor: '{name}的下载条件',
      permission: '下载条件', attachment: '附件', attachments: '其他资源', add: '添加下载附件', remove: '移除附件', fileType: '文件类型', unnamed: '资源 #{id}',
      policies: { ALLOW: '允许下载', DISABLED: '禁止下载', SIGNIN: '登录后下载', REPLY: '评论后下载', PASS: '有效通行证可下载' }
    },
    dialog: {
      title: '下载资源', empty: '暂无可下载的资源。',
      selectAll: '全选', selectNone: '全不选', selectedCount: '已选 {count} 项',
      cancel: '取消', close: '关闭', confirm: '下载所选', downloading: '下载中…',
      notes: '版本说明', notice: '下载前请核对平台与系统架构，并仅运行来自可信发布者的文件。'
    },
    links: { reveal: '获取链接', revealNamed: '获取「{name}」的链接', open: '打开链接', extractionCode: '提取码', copyCode: '复制提取码' },
    feedback: { started: '已开始下载所选资源' },
    groups: { video: '视频文件', audio: '音频文件', image: '图片', cover: '封面', poster: '海报', subtitle: '字幕', lyrics: '歌词', archive: '游戏资源包', ebook: '小说电子书' },
    ebook: { EPUB: 'EPUB · 支持章节目录', TXT: 'TXT · UTF-8 纯文本', notice: '导出当前已发布的全部章节。EPUB 包含完整章节目录；正文插图以文字说明保留。请选择适合阅读器的格式。', failed: '电子书下载失败，请稍后重试' },
    resource: { video: '视频文件', audio: '音频文件', image: '图片', cover: '封面', poster: '海报', subtitle: '字幕', lyrics: '歌词', archive: '压缩包', document: '文档附件' }
  },
  taxonomy: {
    allCategories: '全部',
    emptyInCategory: '该分类下暂无内容',
    breadcrumbLabel: '面包屑导航',
    seoTitle: '{name} · {section}',
    popularInCategory: '本分类热门',
    latestInCategory: '最新发布'
  },
  ratingGate: {
    title: '该内容受内容分级限制',
    guestHint: '这部作品属于 ADULT 分级。请先登录，再确认是否持有有效高级通行证。',
    memberHint: '这部作品属于 ADULT 分级，需要有效高级通行证。可在内容权限中查看或兑换。',
    getPass: '查看内容权限',
    login: '登录后查看'
  },
  uploader: {
    status: { idle: '等待上传', initializing: '正在准备', uploading: '正在上传', paused: '已暂停', completing: '正在处理', completed: '上传完成', canceling: '正在取消', canceled: '已取消', failed: '上传失败' },
    actions: { pause: '暂停', resume: '继续', retry: '重试', cancel: '取消', remove: '移除', selectFile: '选择文件' },
    recovery: { title: '未完成的上传', selectSameFile: '请重新选择同一文件以继续上传', fileMismatch: '所选文件与未完成的上传不匹配', expired: '上传会话已过期' },
    errors: { create: '无法创建上传会话', part: '分片上传失败', complete: '无法完成上传', cancel: '无法取消上传', timeout: '等待媒体处理超时' }
  },
  user: {
    fallbackName: '用户 {id}',
    emptyBio: '这位用户还没有填写个人简介'
  },
  literature: {
    detail: {
      words: '{count} 字', minutes: '约 {count} 分钟',
      readingGuide: '阅读导读', collapseToc: '收起目录',
      notFound: '文学作品不存在', loadFailed: '文学作品加载失败', retry: '重新加载', emptyBody: '作者暂未发布正文内容。',
      intro: '作品介绍', toc: '目录', chapterCount: '共 {count} 章', posterChapterCount: '{count} 章', chapterWords: '{count} 字',
      startReading: '开始阅读', continueReading: '继续阅读 · 第 {chapter} 章',
      latestChapter: '最近更新 {date}', updated: '最近更新', updatedTo: '更新至', latest: '最新章节', noChapters: '暂无在线章节。',
      author: { followed: '已关注', follow: '关注', directMessage: '私信', userCenter: '用户中心', composeArticle: '发布文章', stats: { contents: '作品', following: '关注', followers: '粉丝' } },
      comments: { closed: '评论发布功能当前已关闭', title: '评论', sortHot: '最热', sortLatest: '最新', placeholder: '一吐为快…', placeholderGuest: '请先登录后发表评论', submit: '发布', submitting: '发布中…', empty: '还没有评论，来抢沙发吧～', like: '点赞', reply: '回复', cancelReply: '取消', replyingTo: '回复', replyPlaceholder: '回复 {user}：', loadMore: '加载更多评论' },
      actions: { like: '点赞', favorite: '收藏', comment: '评论', share: '分享' },
      commentItem: { levelBadge: 'LV1' }
    },
    reader: {
      backToWork: '返回作品', toc: '目录', closeToc: '关闭目录', sortAsc: '正序', sortDesc: '倒序', previous: '上一章', next: '下一章',
      position: '第 {current} / {total} 章', words: '本章 {count} 字', publishedAt: '发布于 {date}',
      end: '已经是最新一章',
      notFound: '章节不存在或已下架', loadFailed: '章节加载失败',
      retry: '重试', pager: '章节翻页', toolbarLabel: '阅读器工具栏',
      expandComments: '展开评论', collapseComments: '收起评论',
      settings: {
        trigger: '阅读设置', title: '阅读排版', reset: '恢复默认',
        fontFamily: '字体',
        fonts: { sans: '黑体', serif: '宋体' },
        fontSize: '字号',
        sizes: { sm: '小', md: '标准', lg: '偏大', xl: '大号' },
        lineSpacing: '行距',
        spacings: { compact: '紧凑', normal: '适中', relaxed: '舒展' },
        pageWidth: '版心宽度',
        widths: { compact: '窄版', standard: '标准', wide: '宽屏' },
        theme: '主题',
        themes: { default: '默认', sepia: '羊皮纸', warm: '暖纸', dark: '夜间' }
      }
    }
  },
  game: {
    detail: {
      type: '游戏资源', developer: '开发者', engine: '游戏引擎', views: '浏览', likes: '喜欢', unknown: '暂未提供',
      notFound: '游戏资源不存在', loadFailed: '游戏详情加载失败', retry: '重新加载', emptyBody: '发布者暂未补充游戏介绍。',
      descriptionTitle: '游戏介绍', infoTitle: '游戏信息', releaseDate: '发行日期', platformsLabel: '支持平台', versionsLabel: '版本', updatedAt: '最后更新于 {date}',
      cover: { title: '游戏封面与资料', viewer: '查看 {title} 的封面', expand: '查看完整封面', loadFailed: '游戏封面加载失败，请重试' },
      showcase: {
        title: '游戏预览与资料',
        viewer: '查看 {title} 的第 {index} 项展示内容',
        expand: '放大查看当前截图',
        previous: '上一项预览',
        next: '下一项预览',
        filmstrip: '宣传视频与实机截图列表',
        videoThumb: '宣传视频 {index}',
        imageThumb: '实机截图 {index}',
        playVideo: '播放视频',
        pauseVideo: '暂停视频',
        muteVideo: '静音',
        unmuteVideo: '开启声音',
        fullscreenVideo: '全屏播放',
        seekVideo: '播放进度',
        retryVideo: '重新加载',
        videoLoadFailed: '宣传视频暂时无法加载，请切换查看其他内容或稍后重试'
      },
      packages: { codeCopied: '提取码已复制', copyFailed: '复制失败，请手动复制提取码' },
      platforms: { WINDOWS: 'Windows', MACOS: 'macOS', LINUX: 'Linux', ANDROID: 'Android', IOS: 'iOS', WEB: 'Web', OTHER: '其他平台' },
      author: { followed: '已关注', follow: '关注', directMessage: '私信', userCenter: '用户中心', composeArticle: '发布文章', stats: { contents: '作品', following: '关注', followers: '粉丝' } },
      comments: { closed: '评论发布功能当前已关闭', title: '评论', sortHot: '最热', sortLatest: '最新', placeholder: '一吐为快…', placeholderGuest: '请先登录后发表评论', submit: '发布', submitting: '发布中…', empty: '还没有评论，来抢沙发吧～', like: '点赞', reply: '回复', cancelReply: '取消', replyingTo: '回复', replyPlaceholder: '回复 {user}：', loadMore: '加载更多评论' },
      actions: { like: '点赞', favorite: '收藏', comment: '评论', download: '下载', share: '分享' },
      commentItem: { levelBadge: 'LV1' }
    }
  },
  imageViewer: {
    zoomIn: '放大图片',
    zoomOut: '缩小图片',
    resetZoom: '还原缩放',
    panControls: '平移已放大的图片',
    panUp: '向上平移',
    panDown: '向下平移',
    panLeft: '向左平移',
    panRight: '向右平移',
    zoomStatus: '当前缩放 {percent}%',
    zoomResetStatus: '缩放已还原为 100%',
    download: '保存图片',
    downloading: '正在保存图片…',
    choose: '选择图片',
    preview: '查看图片'
  },
  gallery: {
    detail: {
      type: '图集作品', images: '图片', views: '浏览', likes: '喜欢',
      notFound: '图集作品不存在', loadFailed: '图集详情加载失败', retry: '重新加载',
      emptyImagesTitle: '暂无图片', emptyImages: '此图集暂时没有可浏览的图片。', emptyBody: '发布者暂未补充作品说明。', descriptionTitle: '作品说明',
      openImage: '查看第 {number} 张图片', previous: '上一张', next: '下一张', close: '关闭', loadMoreImages: '继续浏览剩余 {remaining} 张',
      imageLoading: '正在加载第 {number} 张图片', imageLoadFailed: '图片加载失败', viewAllImages: '查看全部 {count} 张图片',
      author: { followed: '已关注', follow: '关注', directMessage: '私信', userCenter: '用户中心', composeArticle: '发布文章', stats: { contents: '作品', following: '关注', followers: '粉丝' } },
      comments: { closed: '评论发布功能当前已关闭', title: '评论', sortHot: '最热', sortLatest: '最新', placeholder: '一吐为快…', placeholderGuest: '请先登录后发表评论', submit: '发布', submitting: '发布中…', empty: '还没有评论，来抢沙发吧～', like: '点赞', reply: '回复', cancelReply: '取消', replyingTo: '回复', replyPlaceholder: '回复 {user}：', loadMore: '加载更多评论' },
      actions: { like: '点赞', favorite: '收藏', comment: '评论', share: '分享' },
      commentItem: { levelBadge: 'LV1' }
    }
  },
  music: {
    metadata: { views: '浏览', likes: '点赞' },
    player: { region: '播放器', previous: '上一首', next: '下一首', play: '播放', pause: '暂停', seek: '播放进度', volume: '音量', repeat: '循环模式：{mode}', shuffleOn: '随机播放：开启', shuffleOff: '随机播放：关闭', mute: '静音', unmute: '取消静音', queue: '播放列表', expandQueue: '展开播放列表', collapseQueue: '收起播放列表', trackPosition: '第 {current} / {total} 首', releasedOn: '发行于 {date}', openFull: '全屏播放', error: '音频播放失败，请尝试其他曲目', repeatModes: { off: '不循环', all: '列表循环', one: '单曲循环' } },
    source: { none: '这个作品暂时没有可播放的音频来源。' },
    lyrics: { instrumental: '纯音乐，请欣赏', loading: '歌词加载中…', loadFailed: '歌词加载失败', tooLarge: '歌词超过 256 KiB，无法在播放器中预览。请使用较小的歌词文件。', retry: '重试', backToCurrent: '回到当前歌词' },
    detail: {
      notFound: '音乐作品不存在',
      posterTrackCount: '{count} 首',
      loadFailed: '音乐详情加载失败', retry: '重新加载', emptyDescription: '暂无简介',
      author: { followed: '已关注', follow: '关注', directMessage: '私信', userCenter: '用户中心', composeArticle: '发布文章', stats: { contents: '作品', following: '关注', followers: '粉丝' } },
      comments: { closed: '评论发布功能当前已关闭', title: '评论', sortHot: '最热', sortLatest: '最新', placeholder: '一吐为快…', placeholderGuest: '请先登录后发表评论', submit: '发布', submitting: '发布中…', empty: '还没有评论，来抢沙发吧～', like: '点赞', reply: '回复', cancelReply: '取消', replyingTo: '回复', replyPlaceholder: '回复 {user}：', loadMore: '加载更多评论' },
      recommendations: { title: '更多音乐', subtitle: '在移动端继续发现好音乐' }, actions: { like: '点赞', favorite: '收藏', comment: '评论', download: '下载', share: '分享' }, commentItem: { levelBadge: 'LV1' }
    }
  },
  video: {
    detail: {
      notFound: '视频作品不存在',
      // 加载状态
      loadFailed: '加载失败，请稍后重试',
      retry: '重新加载',
      // 描述与简介
      emptyDescription: '暂无简介', emptySourceTitle: '暂无视频', emptySource: '此作品暂时没有可播放的视频来源。',
      // 播放器设置里的字幕项
      subtitles: { label: '字幕', off: '关闭', tooLarge: '字幕超过 10 MiB，无法在播放器中预览。视频仍可播放，请使用较小的字幕文件。', loadFailed: '字幕加载失败，可在字幕设置中重新选择以重试。' },
      // 弹幕输入栏
      watchingUnavailable: '在看人数暂不可用',
      watchingSuffix: '人在看',
      danmakuCountPrefix: '弹幕',
      danmakuPlaceholder: '发个友善的弹幕见证当下',
      danmakuPlaceholderOff: '已关闭弹幕',
      danmakuPlaceholderGuestPrefix: '请先',
      danmakuPlaceholderGuestSuffix: '或',
      loginLink: '登录',
      registerLink: '注册',
      send: '发射',
      sendGuest: '发送',
      sendGuestNotice: '请先登录或注册',
      // 弹幕样式面板
      stylePanelTitle: '弹幕样式',
      styleModeLabel: '模式',
      styleColorLabel: '颜色',
      styleToggleTitle: '弹幕样式（{mode}）',
      styleToggleTitleOff: '已关闭弹幕',
      modes: {
        scroll: '滚动',
        top: '顶部',
        bottom: '底部'
      },
      // 右键菜单
      menu: {
        videoStats: '视频统计信息'
      },
      // 选集
      episodes: {
        title: '视频选集',
        seeAll: '全部',
        toGrid: '切换到网格模式',
        toList: '切换到列表模式',
        autoplayNext: '自动连播'
      },
      autoplay: {
        countdownNotice: '{seconds} 秒后自动播放下一集「{title}」',
        playNow: '立即播放',
        cancel: '取消'
      },
      resume: {
        notice: '已为您定位至 {time}',
        restart: '从头播放',
        dismiss: '关闭提示'
      },
      danmakuList: {
        title: '弹幕列表',
        loading: '正在加载弹幕…',
        empty: '当前分集还没有弹幕',
        loadFailed: '弹幕列表加载失败，请重试',
        loadMoreFailed: '加载更多弹幕失败',
        loadMore: '加载更多',
        timeColumn: '时间',
        contentColumn: '弹幕内容',
        seekAria: '跳转到 {time}：{text}'
      },
      danmakuSettings: {
        title: '弹幕设置',
        reset: '恢复默认',
        shieldModes: '显示模式',
        keywordsLabel: '屏蔽关键词',
        keywordsPlaceholder: '输入要屏蔽的关键词',
        regexLabel: '正则屏蔽规则',
        regexPlaceholder: '输入正则表达式',
        add: '添加',
        removeRule: '移除规则 {rule}',
        displayLabel: '显示效果',
        opacity: '不透明度',
        speed: '滚动时长',
        fontSize: '字体大小',
        displayArea: '显示区域',
        errors: {
          empty: '请输入内容',
          duplicate: '该规则已存在',
          limit: '规则数量已达上限',
          too_long: '正则表达式过长（最多 80 个字符）',
          unsafe: '正则表达式过于复杂，可能导致画面卡顿',
          invalid: '正则表达式语法无效'
        }
      },
      // 作者卡片
      author: {
        followed: '已关注',
        follow: '关注',
        directMessage: '私信',
        userCenter: '用户中心',
        composeArticle: '发布文章',
        stats: {
          videos: '视频',
          contents: '作品',
          following: '关注',
          followers: '粉丝'
        }
      },
      // 评论
      comments: {
        closed: '评论发布功能当前已关闭',
        title: '评论',
        sortHot: '最热',
        sortLatest: '最新',
        placeholder: '一吐为快…',
        placeholderGuest: '请先登录后发表评论',
        submit: '发布',
        submitting: '发布中…',
        empty: '还没有评论，来抢沙发吧～',
        like: '点赞',
        reply: '回复',
        cancelReply: '取消',
        replyingTo: '回复',
        replyPlaceholder: '回复 {user}：',
        loadMore: '加载更多评论'
      },
      // 推荐位
      recommendations: {
        title: '猜你喜欢'
      },
      // 操作栏（点赞/收藏/评论/下载/分享）
      actions: {
        like: '点赞',
        favorite: '收藏',
        comment: '评论',
        download: '下载',
        share: '分享'
      },
      // 评论项
      commentItem: {
        levelBadge: 'LV1'
      }
    }
  },
  creator: {
    brand: '创作中心',
    nav: {
      mobileLabel: '创作中心页面',
      groups: { workspace: '创作工作台', site: '站点' },
      items: { home: '创作首页', content: '我的作品', topics: '我的帖子', media: '我的文件', data: '数据概览', new: '新建作品', returnHome: '返回主站' }
    },
    mediaLibrary: {
      title: '我的文件', description: '查看和管理你上传的图片、视频、音频及其他文件。',
      type: '文件类型', allTypes: '全部类型', status: '状态', refresh: '刷新', loadMore: '加载更多',
      searchPlaceholder: '按文件名搜索…',
      empty: '暂无符合条件的文件', loadFailed: '文件列表加载失败，请重试',
      rename: '重命名', delete: '删除', filename: '文件名', extensionHint: '请保留原文件扩展名。重命名不会改变文件地址。',
      protectedHint: '正在被作品、修订稿、头像或其他站内内容使用的文件，需要先解除引用再删除。', inUse: '使用中',
      deleteConfirm: '确定删除「{name}」？删除后无法恢复，文件将从我的文件中移除并清理。',
      renameFailed: '重命名失败，请重试', deleteFailed: '删除失败，请重试',
      batchDeleteFailed: '批量删除文件失败，请重试',
      bulk: {
        selectAllUnused: '全选未使用文件',
        deselectAllUnused: '取消全选',
        selectItem: '选择文件「{name}」',
        selectedCount: '已选 {count} 项',
        limitHint: '单次最多选择 {max} 项',
        deleteSelected: '批量删除',
        clearSelection: '取消选择',
        dialogTitle: '批量删除文件',
        dialogMessage: '确定删除已选的 {count} 个未使用文件？删除后无法恢复，这些文件将从我的文件中移除并清理。',
        dialogConfirm: '删除 {count} 个文件',
        allSucceeded: '已删除 {succeeded} 个文件',
        partialSuccessTitle: '已删除 {succeeded} 个文件，{failed} 个失败',
        allFailedTitle: '{failed} 个选中文件删除失败',
        failureReasonItem: '#{id}：{reason}'
      },
      statuses: { READY: '可用', UPLOADING: '上传中', PROCESSING: '处理中', FAILED: '失败', QUARANTINED: '已隔离' }
    },
    common: { notAvailable: '暂无' },
    publish: { VIDEO: '发布视频', MUSIC: '发布音乐', LITERATURE: '发布小说', GALLERY: '发布图集', GAME: '发布游戏', FORUM: '发布帖子' },
    metrics: { views: '访问', likes: '点赞', comments: '评论', favorites: '收藏' },
    dashboard: {
      seoTitle: '创作首页', seoDescription: '查看作品状态、累计数据和待处理事项。', title: '创作首页', updatedAt: '数据更新于 {date}', publishVideo: '发布视频', publishMusic: '发布音乐', loadFailed: '创作数据加载失败，请稍后重试', viewAll: '查看全部', workCount: '共管理 {count} 个作品',
      summary: { published: '已发布', inReview: '审核中', toImprove: '待完善', views: '累计作品访问', likes: '累计点赞' },
      onboarding: { title: '开始发布第一份作品', description: '选择视频或音乐，完成基本信息与媒体内容后提交审核。', action: '创建作品' },
      recent: { title: '近期作品', empty: '暂无近期作品' },
      top: { title: '作品表现 Top 5', empty: '发布作品后将在这里显示排行' },
      pending: { title: '待处理', empty: '当前没有需要处理的作品' },
      quick: { title: '快捷操作' }
    },
    works: {
      seoTitle: '我的作品', title: '我的作品', description: '按类型、状态和互动表现查看与管理你发布的全部作品', loadFailed: '作品列表加载失败，请稍后重试', emptyTitle: '没有匹配的作品', emptyDescription: '调整筛选条件，或创建一份新作品。',
      filters: { searchPlaceholder: '搜索作品标题或简介…', type: '作品类型', status: '作品状态', sort: '排序方式', allTypes: '全部类型', allStatuses: '全部状态' },
      sort: { UPDATED: '最近更新', VIEWS: '访问最多', LIKES: '点赞最多' },
      columns: { work: '作品', status: '状态', updated: '更新时间', action: '操作' },
      actions: { edit: '编辑', view: '查看', viewUnavailable: '仅已发布作品可查看公开页', delete: '删除' },
      deleteDialog: {
        title: '删除作品', message: '删除「{title}」后，它会从作品页、搜索和你的作品列表里消失，且无法恢复。确定删除吗？',
        confirm: '删除', cancel: '取消', deleted: '已删除「{title}」'
      },
      bulk: {
        selectAllPage: '全选当前页',
        selectItem: '选择作品「{title}」',
        selectedCount: '已选 {count} 项',
        limitHint: '单次最多选择 {max} 项',
        archive: '批量归档',
        moveToDraft: '转为草稿',
        delete: '批量删除',
        clearSelection: '取消选择',
        dialog: {
          deleteTitle: '批量删除作品',
          deleteMessage: '确定删除已选的 {count} 个作品？删除后它们会从作品页、搜索和你的作品列表中消失，且无法恢复。',
          deleteConfirm: '删除 {count} 个作品',
          archiveTitle: '批量归档作品',
          archiveMessage: '确定归档已选的 {count} 个作品？已发布、草稿或已驳回的作品将被归档，不符合状态条件的作品将跳过。',
          archiveConfirm: '确认归档',
          draftTitle: '批量转为草稿',
          draftMessage: '确定将已选的 {count} 个作品转为草稿？已归档、审核中或已驳回的作品将转为草稿，不符合状态条件的作品将跳过。',
          draftConfirm: '转为草稿'
        },
        result: {
          deleteSucceeded: '已删除 {succeeded} 个作品',
          archiveSucceeded: '已归档 {succeeded} 个作品',
          draftSucceeded: '已将 {succeeded} 个作品转为草稿',
          partialTitle: '已完成 {succeeded} 个作品，{failed} 个失败',
          allFailedTitle: '{failed} 个选中作品操作失败',
          failureReasonItem: '#{id}：{reason}'
        }
      }
    },
    data: {
      charts: { statusTitle: '作品发布状态', allWorks: '全部作品', interactions: '互动构成', cumulative: '累计点赞、评论和收藏' },
      seoTitle: '数据概览', title: '数据概览', description: '作品累计指标、发布状态与已发布作品排行', loadFailed: '数据概览加载失败，请稍后重试',
      types: { title: '已发布作品类型', publishedTotal: '共 {count} 个已发布作品' },
      top: { title: 'Top 作品', description: '按累计作品访问排序', empty: '暂无可排行的作品' },
      methodology: { title: '统计说明', description: '本页汇总你名下未删除作品（不含社区帖子）的实时累计数据。其中，访问按作品详情页打开计次，同一访客单日重复打开仅计 1 次（不代表音视频完播）；点赞、可见评论与收藏在取消或删除后会同步扣减。' }
    },
    list: {
      seoTitle: '创作中心', seoDescription: '管理你的视频与音乐作品。', title: '创作中心', description: '管理已发布作品，并创建视频或音乐内容', filters: '作品类型筛选',
      filter: { ALL: '全部', VIDEO: '视频', MUSIC: '音乐' }, loadFailed: '作品列表加载失败，请稍后重试', noSummary: '暂无简介', emptyTitle: '还没有作品', emptyDescription: '选择作品类型，创建你的第一份作品。'
    },
    new: { seoTitle: '新建作品', seoDescription: '创建作品草稿。', title: '选择作品类型', description: '作品类型创建后不可更改，请选择本次要编辑的内容结构。' },
    edit: { seoTitle: '编辑作品', seoDescription: '编辑作品草稿。', loadFailed: '无法加载可编辑内容' },
    actions: { new: '新建作品', edit: '编辑', retry: '重试', back: '返回创作中心', changeType: '重新选择作品类型', preview: '预览', save: '保存草稿', saving: '保存中', submit: '提交审核', publish: '发布', submitRevision: '提交修订', applyRevision: '更新作品', submitting: '提交中', reload: '载入最新版本' },
    revisionStatus: { DRAFT: '修订稿未提交', IN_REVIEW: '修订审核中', REJECTED: '修订被退回' },
    status: { DRAFT: '草稿', IN_REVIEW: '审核中', REJECTED: '已驳回', PUBLISHED: '已发布', ARCHIVED: '已归档' },
    types: {
      VIDEO: { label: '视频', description: '按顺序组织视频分集、封面与预览内容' },
      MUSIC: { label: '音乐', description: '编辑专辑信息，并按碟号和曲号组织音轨' },
      GALLERY: { label: '图集', description: '上传一组图片，排好顺序并为每张写说明' },
      LITERATURE: { label: '文学', description: '按章节连载小说，或发表单篇作品' },
      GAME: { label: '游戏', description: '介绍游戏，并按版本提供各平台的下载资源' },
      FORUM: { label: '帖子', description: '在社区讨论发布话题帖或提问帖' }
    },
    visibility: { PUBLIC: '公开', MEMBERS_ONLY: '仅成员', PRIVATE: '私密', UNLISTED: '不公开列出' },
    rating: { GENERAL: '全年龄', TEEN: '青少年', ADULT: '仅限成人' },
    editor: {
      secondaryFieldsLabel: '封面与分类设置',
      savedNeedsReload: '作品已保存，但编辑数据尚未同步。请先复制需要保留的本地更改，再重新载入后继续编辑。',
      autosave: {
        saving: '正在保存…',
        lastSavedAt: '已保存于 {time}',
        failed: '自动保存失败 · 有未保存更改'
      },
      recovery: {
        message: '检测到 {time} 的本地草稿备份，你可以恢复它或将其丢弃。',
        messageFallback: '检测到未保存的本地草稿备份，你可以恢复它或将其丢弃。',
        restore: '恢复草稿',
        discard: '丢弃'
      },
      preview: {
        dialogTitle: '草稿预览',
        close: '关闭预览',
        untitled: '未命名草稿',
        untitledItem: '未命名',
        emptyBody: '暂未填写正文内容。',
        emptyChapters: '暂未添加章节。',
        emptyChapterBody: '本章节暂未填写正文。',
        chapterUnloaded: '该章节正文尚未载入，请在编辑器中打开该章节以载入正文后预览。',
        emptyEpisodes: '暂未添加视频分集。',
        subtitleCount: '{count} 条字幕',
        emptyTracks: '暂未添加曲目。',
        emptyImages: '暂未添加图集图片。',
        imageCount: '{count} 张图片',
        noCaption: '无说明',
        mediaCount: '{count} 项宣传素材',
        emptyReleases: '暂未添加版本。',
        releaseResources: '{packages} 个文件 · {links} 个链接'
      },
      notice: {
        inReview: '作品正在审核中。保存草稿会撤回审核；改好后再次提交，会以新内容重新排队。',
        rejected: '作品被退回：{reason}\n修改后重新提交即可。',
        publishedReview: '作品已发布。你的修改会存为修订稿，提交并审核通过后才替换读者看到的版本。',
        publishedDirect: '作品已发布。保存草稿不影响线上版本，提交后修改立即生效。',
        revisionDraft: '你有一份还没提交的修订稿，读者看到的仍是线上版本。',
        revisionInReview: '修订稿正在审核中，读者看到的仍是线上版本。现在修改会更新待审的内容。',
        revisionRejected: '修订稿被退回：{reason}\n可以接着修改后重新提交，或放弃这份修订稿。',
        discardRevision: '放弃修订稿', discarding: '正在放弃…',
        confirmDiscardTitle: '放弃修订稿', confirmDiscard: '修订稿里的改动都会丢失，编辑器回到线上版本。确定放弃吗？', confirmDiscardAction: '放弃', cancel: '取消'
      },
      newTitle: '新建作品', editTitle: '编辑作品', commonSection: '基本信息', requiredHint: '标题与主要媒体文件为必填项。草稿也会执行基础格式校验。', title: '标题', titlePlaceholder: '输入作品标题', summary: '简介', summaryPlaceholder: '简要介绍作品内容', body: '正文', bodyPlaceholder: '开始撰写正文…', coverAsset: '作品封面', attachUpload: '上传媒体', visibility: '可见范围', rating: '内容分级', category: '分类', categoryLoading: '正在加载分类…', categoryLoadFailed: '分类加载失败', categoryRetry: '重试', categoryEmpty: '当前类型暂无可选分类', tags: '标签', tagsPlaceholder: '输入标签后按回车', addTag: '添加标签', removeTag: '移除标签 {tag}', moveUp: '上移', moveDown: '下移', unsaved: '有未保存更改', saved: '所有更改已保存', conflict: '此作品已在其他位置更新。为避免覆盖，请载入服务端最新版本。',
      richText: {
        collapse: '折叠内容', collapseTitle: '折叠标题', collapseDefault: '点击展开', spoiler: '防剧透遮罩',
        quoteColor: '引用颜色', hiddenContent: '隐藏内容', removeHidden: '移除隐藏限制',
        quoteTones: { default: '默认', red: '红色', blue: '蓝色', green: '绿色', purple: '紫色', teal: '青色', yellow: '黄色', pink: '粉色' },
        hiddenRules: { signin: '登录后可见', reply: '评论后可见', pass: '有效通行证可见' },
        locked: { signin: '此处内容登录后可见。', reply: '此处内容在本作品下发表评论后可见。', pass: '此处内容需要有效通行证。', restricted: '此处内容暂不可查看。' },
        toolbar: '正文格式工具栏', editableLabel: '正文编辑区', loading: '正在加载富文本编辑器', paragraph: '正文段落', heading1: '一级标题', heading2: '二级标题', heading3: '三级标题', bold: '粗体', italic: '斜体', underline: '下划线', strike: '删除线', bulletList: '无序列表', orderedList: '有序列表', blockquote: '引用', code: '行内代码', link: '链接', undo: '撤销', redo: '重做', linkPanel: '链接设置', linkUrl: '链接地址', linkPlaceholder: 'https://example.com', applyLink: '应用链接', removeLink: '移除链接', closeLink: '关闭链接设置', characterCount: '{count} / {max} 字符', limitReached: '正文不能超过 {max} 个字符，本次输入未应用。', mention: '提及用户', mentionSearch: '搜索用户昵称', mentionSearching: '搜索中…', mentionEmpty: '没有找到匹配的用户', mentionPrompt: '输入昵称或用户名查找', image: '插入图片', imageUpload: '上传本地图片', imageLibrary: '从资源库选择', imageUploading: '正在上传 {name}（{percent}%）', imageFailed: '{name} 上传失败', imageRetry: '重新上传', imageDismiss: '移除', imageUnsupported: '没有上传 {names}（{rules}）'
      }
    },
    mediaAsset: {
      openPreview: '预览媒体',
      subtitlePreviewHint: '播放器预览字幕最多支持 10 MiB；较大的文件可保存，但不能在播放器中预览。',
      lyricsPreviewHint: '播放器预览歌词最多支持 256 KiB；较大的文件可保存，但不能在播放器中预览。',
      upload: '上传', chooseLibrary: '从资源库选择', replaceUpload: '上传替换', replaceLibrary: '从资源库替换', remove: '移除', restoring: '正在恢复媒体信息', restoreFailed: '无法恢复该媒体，请重新选择或上传', previewLoading: '正在加载预览', previewFailed: '预览不可用',
      library: {
        title: { select: '我的文件', insert: '从我的文件插入', add: '从我的文件添加' },
        hint: { select: '可多选', insert: '可多选，按点选的顺序插入', add: '可多选，按点选的顺序添加' },
        confirm: { select: '选择', insert: '插入', add: '添加' },
        confirmCount: { select: '选择（{count}）', insert: '插入（{count}）', add: '添加（{count}）' },
        picked: '已选 {count} 项', pickedOf: '已选 {count} / {max} 项', clear: '清空', full: '已选满，取消一项才能换选', used: '已添加',
        inCurrentWork: '本稿已引用',
        scopeLabel: '素材范围',
        allKinds: '全部类型',
        searchPlaceholder: '搜索文件名（如 EP01、.ass、cover）…',
        clearSearch: '清除搜索关键词',
        emptySearch: '未找到匹配该文件名的素材',
        loading: '正在加载', failed: '媒体库加载失败', empty: '暂无可用文件', retry: '重试', loadMore: '加载更多'
      },
      kind: { IMAGE: '图片', VIDEO: '视频', AUDIO: '音频', SUBTITLE: '字幕', LYRICS: '歌词', ARCHIVE: '压缩包', DOCUMENT: '文档', OTHER: '文件' }
    },
    video: {
      section: '视频分集', description: '按播放顺序维护分集，至少一集才能提交审核。', addEpisode: '添加分集', episodeNumber: '第 {number} 集', episodeTitle: '分集标题', videoAsset: '视频文件', posterAsset: '分集海报', removeEpisode: '删除分集', empty: '添加第一个视频分集',
      subtitles: {
        title: '字幕（可选）',
        hint: '支持 VTT、SRT、ASS、SSA 多语字幕直传，播放器内可切换语种或关闭。',
        add: '添加字幕',
        file: '字幕文件',
        language: '字幕语种',
        label: '显示名称',
        labelPlaceholder: '如：简体中文、English',
        bilingualZhEn: '中英双语',
        default: '默认开启',
        remove: '删除字幕',
        languages: {
          'zh-CN': '简体中文',
          'zh-TW': '繁體中文',
          en: 'English',
          ja: '日本語',
          ko: '한국어',
          ru: 'Русский',
          es: 'Español',
          fr: 'Français',
          de: 'Deutsch',
          und: '其他语言'
        },
        issues: {
          fileRequired: '请上传或选择字幕文件，或删除此字幕项。',
          duplicate: '同一分集下不能重复添加相同语种与文件的字幕，且同一语种只能设一条默认字幕。'
        }
      }
    },
    music: {
      section: '专辑与曲目', description: '维护专辑元数据及曲目顺序，至少一首曲目才能提交审核。', addTrack: '添加曲目', albumTitle: '专辑名称', albumArtist: '专辑艺人', releaseDate: '发行日期', trackNumberLabel: '曲目 {number}', trackTitle: '曲目标题', artist: '艺人', discNumber: '碟号', trackNumber: '曲号', audioAsset: '音频文件', coverAsset: '曲目封面', lyricsOptional: '歌词（可选）', removeTrack: '删除曲目', empty: '添加第一首音乐曲目',
      lyricsSection: {
        file: '歌词文件',
        format: '歌词解析模式',
        formats: { LRC: 'LRC 时间轴滚动歌词', PLAIN: 'TXT 纯文本歌词' },
        offsetMs: '时间轴偏移（毫秒）',
        offsetHint: '正数延后显示、负数提前显示（如 +200 或 -300），仅对 LRC 时间轴歌词生效。',
        emptyHint: '支持直传 .lrc 时间轴歌词或 .txt 纯文本歌词文件，自动识别格式并支持毫秒级时间轴校准。',
        legacyBadge: '内嵌歌词',
        legacyInlineNotice: '当前曲目包含历史迁移的内嵌文本歌词；上传新的 .lrc 或 .txt 文件即可直接替换。',
        clearLegacy: '清除歌词'
      }
    },
    gallery: {
      section: '图集图片', description: '拖动图片或用箭头调整顺序；没有指定封面时，列表里用第一张作封面。', add: '添加图片', fromLibrary: '从资源库选择',
      layout: '展示布局', layouts: { MASONRY: '瀑布流', GRID: '网格', SLIDESHOW: '幻灯片' }, count: '{count} / {max} 张',
      batchDownloadLabel: '原图下载', mixedDownloadPolicy: '各图独立设置',
      empty: '还没有图片', dropHint: '把图片拖到这里，或点击选择（{rules}）',
      imageNumber: '第 {number} 张', editDetails: '编辑第 {number} 张的说明', hasDetails: '已填写说明', details: '第 {number} 张的说明',
      imageTitle: '图片标题', caption: '说明', altText: '替代文字', altTextHelp: '给读屏软件的简短描述',
      moveBefore: '前移', moveAfter: '后移', setCover: '设为封面', cover: '封面', remove: '移除图片',
      uploadStatus: { queued: '排队中', uploading: '上传中 {percent}%', waiting: '已上传，等待前面的图片', failed: '上传失败' },
      retry: '重新上传', cancelUpload: '取消', dismiss: '关闭提示',
      unsupported: '没有添加 {names}（{rules}）。', overflow: '一个图集最多 {max} 张，有 {count} 张没有添加。',
      alreadyAdded: '已跳过图集里已有的图片。', movedFromDescription: '已把 {count} 张图片添加到图集区——图集的图片放在这里，作品说明里不能插图。',
      issues: { required: '提交审核前至少添加一张图片。', too_many: '一个图集最多 {max} 张图片。' }
    },
    game: {
      infoSection: '游戏信息', infoDescription: '选填，填了的会显示在游戏页的信息栏里。',
      developer: '开发者', engine: '游戏引擎', enginePlaceholder: '如 Unity、RPG Maker', releaseDate: '首发日期',
      showcase: {
        section: '宣传视频与实机截图',
        description: '选填。支持添加实机试玩视频与游戏截图组成详情页首屏轮播；展示时视频排在最前，随后衔接作品封面与其余截图。',
        count: '{count} / {max} 项（视频 {videos} / {maxVideos}）',
        upload: '上传视频 / 截图',
        libraryImages: '从资源库选图',
        libraryVideos: '从资源库选视频',
        empty: '拖入或点击添加试玩视频与实机截图（选填）',
        dropHint: '{rules}',
        itemNumber: '宣传素材 {number}',
        previewItem: '预览第 {number} 项宣传素材',
        videoBadge: '视频',
        coverBadge: '封面',
        moveBefore: '前移',
        moveAfter: '后移',
        setCover: '设为作品封面',
        remove: '移除此项',
        captionLabel: '第 {number} 项说明',
        captionPlaceholder: '选填简短说明，如：实机战斗演示',
        dismiss: '关闭提示',
        unsupported: '未能添加 {names}（{rules}）。',
        overflow: '最多添加 {max} 项宣传素材，有 {count} 项未添加。',
        videoOverflow: '最多添加 {max} 个宣传视频，有 {count} 个视频未添加。',
        alreadyAdded: '已跳过列表中已有的素材。',
        issues: {
          too_many: '宣传素材最多添加 {max} 项。',
          too_many_videos: '宣传视频最多添加 {maxVideos} 个。'
        }
      },
      releasesSection: '版本与下载', releasesDescription: '每个版本下可以放站内资源文件或网盘链接，提交审核前至少要有一个下载资源；游戏页按这里的顺序展示版本。',
      supportedHosts: '支持的网盘：{names}',
      addRelease: '添加版本', addFirstRelease: '添加第一个版本', emptyReleases: '在版本下放资源文件或网盘链接',
      releaseNumber: '版本 {number}', unnamedRelease: '未标注版本',
      versionName: '版本号', versionPlaceholder: '如 1.0.2，可不填', releaseDateLabel: '发行日期',
      notes: '版本说明', notesPlaceholder: '更新内容、安装方法等（可选）',
      moveReleaseUp: '上移版本', moveReleaseDown: '下移版本', removeRelease: '删除版本',
      packagesSection: '资源文件', packagesHint: '选好文件后按文件名预填平台与架构。',
      addPackage: '添加文件', packageFile: '文件', packageLabel: '名称', packageLabelPlaceholder: '如 本体、中文补丁（可选）',
      platform: '平台', architecture: '架构', removePackage: '删除文件',
      linksSection: '网盘链接', linkPrivacy: '链接地址和提取码只给登录的读者看，不会出现在公开页面里。',
      addLink: '添加链接', linkLabel: '名称', linkLabelPlaceholder: '如 百度网盘', linkUrl: '链接地址',
      extractionCode: '提取码', extractionCodePlaceholder: '没有可不填', removeLink: '删除链接',
      platforms: { WINDOWS: 'Windows', MACOS: 'macOS', LINUX: 'Linux', ANDROID: 'Android', IOS: 'iOS', WEB: 'Web', OTHER: '不限 / 其他' },
      architectures: { ANY: '不区分', X86: 'x86（32 位）', X64: 'x64（64 位）', ARM: 'ARM（32 位）', ARM64: 'ARM64' },
      issues: { required: '提交审核前至少添加一个下载资源（资源文件或网盘链接）。', too_many: '最多 {releases} 个版本、共 {packages} 个资源文件。' },
      fieldIssues: {
        duplicateVersion: '版本号重复了（不区分大小写，未填版本号的也只能有一个）。', fileRequired: '请选择或上传文件，或删除这一行。',
        duplicateFile: '这个文件已经在别处添加过了。', invalidUrl: '请填写以 https:// 开头的完整链接。',
        hostNotAllowed: '暂不支持这个网站的链接，请换成支持的网盘。', invalidCode: '提取码不能包含空格。'
      }
    },
    literature: {
      intro: '作品介绍', introPlaceholder: '介绍这部小说：故事梗概、背景、更新计划……（正文写在下面的章节里）',
      chapters: {
        section: '章节', summary: '共 {count} 章 · {words} 字', toc: '目录',
        add: '添加章节', empty: '还没有章节，写下第一章吧', defaultTitle: '第 {number} 章', untitled: '未命名章节',
        title: '第 {number} 章的标题', titlePlaceholder: '如：第一章 初见', body: '正文', bodyPlaceholder: '开始写这一章…',
        words: '{count} 字', unpublished: '未发布', hasIssue: '这一章有要修改的地方',
        loading: '正在载入正文', loadFailed: '这一章的正文载入失败',
        remove: '删除章节', confirmRemoveTitle: '删除章节', confirmRemove: '删除「{title}」？保存作品后生效，删掉的内容无法恢复。', confirm: '删除', cancel: '取消',
        issues: { required: '提交前至少写好一章。', too_many: '一部作品最多 2000 章。' }
      }
    },
    validation: { formInvalid: '请检查必填项、媒体文件和排序编号后重试。', required: '请填写必填项。', invalid: '输入格式不正确。', too_long: '内容超过允许长度。', too_many: '条目数量超过上限。', too_many_videos: '视频数量超过上限。', duplicate: '存在重复条目。', image_not_allowed: '作品说明里不能插入图片，请把图片放到图集区。', host_not_allowed: '暂不支持这个网站的链接。' }
  },
  collections: {
    allFavorites: '全部收藏',
    defaultBadge: '默认',
    itemCount: '{count} 个作品',
    visibility: {
      PUBLIC: '公开',
      PRIVATE: '私密'
    },
    picker: {
      title: '收藏到收藏夹',
      subtitle: '选择一个或多个收藏夹保存「{title}」',
      subtitleFallback: '选择一个或多个收藏夹保存此作品',
      loadFailed: '收藏夹加载失败，请重试',
      empty: '暂无可用收藏夹，创建一个开始整理吧',
      done: '完成',
      createToggle: '新建收藏夹',
      createCancel: '取消新建',
      createSubmit: '创建并收藏',
      creating: '创建中…',
      addedFeedback: '已加入「{name}」',
      removedFeedback: '已移出「{name}」',
      createdAndAddedFeedback: '已创建「{name}」并收藏此作品'
    },
    form: {
      createTitle: '新建收藏夹',
      editTitle: '编辑收藏夹',
      nameLabel: '收藏夹名称',
      namePlaceholder: '如：同人音乐精选、设定参考…',
      descriptionLabel: '简介（可选）',
      descriptionPlaceholder: '简要说明这个收藏夹收录的内容',
      visibilityLabel: '可见范围',
      visibilityPublicHint: '访客可在你的个人主页看到此收藏夹与其中的作品',
      visibilityPrivateHint: '仅自己可见，不会出现在公开主页',
      nameRequired: '请输入收藏夹名称',
      nameTooLong: '收藏夹名称不能超过 100 个字符',
      descriptionTooLong: '简介不能超过 500 个字符',
      submitCreate: '创建',
      submitSave: '保存',
      saving: '保存中…'
    },
    manage: {
      newFolder: '新建收藏夹',
      editFolder: '编辑',
      deleteFolder: '删除',
      makePublic: '设为公开',
      makePrivate: '设为私密',
      deleteConfirmTitle: '删除收藏夹',
      deleteConfirmMessage: '确定删除收藏夹「{name}」？此操作会移除该收藏夹及其收录关系，且无法恢复。',
      deleteConfirmAction: '删除',
      defaultDeleteDisabled: '默认收藏夹不可删除',
      createdFeedback: '已创建收藏夹「{name}」',
      updatedFeedback: '已保存收藏夹设置',
      deletedFeedback: '已删除收藏夹「{name}」',
      visibilityUpdatedPublic: '已将「{name}」设为公开',
      visibilityUpdatedPrivate: '已将「{name}」设为私密',
      emptyFolder: '这个收藏夹里还没有作品',
      noDescription: '暂无简介',
      loadFailed: '收藏夹加载失败'
    },
    filters: {
      typeLabel: '按内容类型筛选收藏',
      searchLabel: '搜索收藏作品',
      searchPlaceholder: '搜索标题或标签',
      emptyFiltered: '没有找到匹配的收藏作品',
      resetFilters: '清除筛选',
      types: {
        ALL: '全部',
        VIDEO: '视频',
        MUSIC: '音乐',
        GALLERY: '图集',
        GAME: '游戏',
        LITERATURE: '文学'
      }
    },
    cardActions: {
      menuLabel: '作品收藏操作',
      menuLabelWithTitle: '「{title}」的收藏操作',
      removeFromFolder: '移出收藏夹',
      removeFromAll: '取消收藏',
      moveToFolder: '移动到其他收藏夹',
      removedFromFolder: '已从「{name}」移出',
      removedFromAll: '已取消收藏该作品',
      removeFailed: '移出收藏失败，请稍后重试',
      movedToFolder: '已移动到「{name}」',
      moveFailed: '移动作品失败，请稍后重试',
      moveDialogTitle: '移动到收藏夹',
      moveDialogSubtitle: '将「{title}」移动到以下收藏夹',
      moveDialogSubtitleFallback: '选择要移动到的目标收藏夹',
      moveDialogEmpty: '暂无其他收藏夹，先新建一个收藏夹吧',
      moveDialogCreateFolder: '新建收藏夹',
      moving: '移动中…'
    }
  }
}
