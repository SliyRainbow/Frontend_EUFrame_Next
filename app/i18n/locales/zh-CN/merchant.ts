/**
 * 商户平台（/merchant/**）的全部文案。
 *
 * 独立成一个 namespace 而不是挂在 account 下：它是与管理后台同级的平台，
 * 有自己的 layout、导航与守卫。商品页的文案原先在 `account.shop.*`，
 * 随页面一起迁到这里的 `merchant.products.*`——页面搬了家，文案键还留在
 * 旧命名空间，下一个人就会去 account 里找一个根本不在那儿的页面。
 */
export default {
  merchant: {
    brand: '商户中心',
    common: {
      refresh: '刷新',
      totalCount: '共 {count} 条'
    },
    // 暂停 = 不能经营，但已付款的单照样要发、售后照样要答复；关闭 = 全部只读
    suspended: '店铺已被平台暂停：暂时不能上新、修改商品、回复评价或修改店铺资料。买家已付款的订单仍要按时发货，售后申请也要照常答复。如有疑问请联系平台。',
    closed: '店铺已关闭，后台只能查看，不能再发货或处理售后。还没处理完的售后到期后会由系统按规则自动处理。如有疑问请联系平台。',
    nav: {
      breadcrumbLabel: '商户后台路径导航',
      groups: {
        overview: '概览',
        operations: '日常经营',
        shop: '店铺'
      },
      items: {
        dashboard: '工作台',
        orders: '订单',
        afterSales: '售后',
        products: '商品',
        promotions: '促销',
        evaluations: '评价',
        finance: '资金',
        settings: '店铺设置',
        returnHome: '返回站点'
      }
    },
    dashboard: {
      title: '商户工作台',
      description: '实时掌握订单履约进度、售后待办与店铺结算资金概况。',
      todo: {
        paid: '待发货',
        shipped: '运送中',
        pending_payment: '待买家付款',
        after_sales: '待处理售后'
      },
      available: '可提现',
      visitShop: '查看店铺页',
      quickActionsTitle: '常用经营入口',
      charts: {
        orderStatusTitle: '订单状态分布',
        orderStatusTotal: '全部订单',
        fundsTitle: '店铺资金构成',
        fundsSubtitle: '实时结算与提现账本金额分布（元）',
        fundsUnavailable: '资金概况暂未加载，可前往资金页查看明细。',
        settledSummary: '已结算 {orders} 单 · 累计入账 {points} 积分',
        fundsItems: {
          available: '可提现',
          pending: '待结算',
          withdrawing: '提现中',
          withdrawn: '已提现',
          commission: '累计抽成'
        }
      }
    },
    finance: {
      title: '资金',
      description: '结算到手的钱在这里申请提现，由平台人工打款到你的收款账户。',
      // 店铺被暂停或关闭不影响结算与提现：通用的停用提示说「只能查看」，摆在这一页会误导
      shopNotice: {
        suspended: '店铺已被平台暂停，但不影响资金：完成的订单照常结算，结算到手的钱照常可以申请提现。',
        closed: '店铺已关闭，但不影响资金：完成的订单照常结算，结算到手的钱照常可以申请提现。'
      },
      rule: '订单在买家确认收货 7 天后、且没有进行中的售后时结算给店铺：余额和在线支付的订单扣除抽成后计入可提现；积分付款的订单不抽成，积分已直接记入你的钱包，不计入可提现。',
      money: '¥{amount}',
      points: '{points} 积分',
      method: { alipay: '支付宝', bank_card: '银行卡' },
      accountLine: '{method} {mask}',
      accountLineWithBank: '{method} · {bank} {mask}',
      loadFailed: '资金信息加载失败',
      retry: '重试',
      overview: {
        title: '资金概况',
        available: '可提现',
        withdrawing: '提现中',
        withdrawn: '已提现',
        pending: '待结算',
        pendingPoints: '另有 {points} 积分',
        settledNet: '累计结算所得',
        settledCommission: '累计抽成',
        settledPoints: '累计记给你的积分',
        settledOrders: '已结算订单',
        settledOrdersValue: '{count} 单'
      },
      apply: '申请提现',
      // 「申请提现」置灰时的说明，与 model 的 withdrawalBlocker 一一对应
      blocker: {
        accountMissing: '还没有设置收款账户，平台不知道把钱打到哪里。',
        pendingExists: '已有一笔提现在等平台处理，办结后才能再申请。',
        belowMinimum: '可提现金额还不到单笔下限 {min}。'
      },
      goToAccount: '去设置',
      account: {
        title: '收款账户',
        hint: '平台按这个账户人工打款。',
        empty: '还没设置收款账户。',
        set: '设置',
        edit: '修改',
        method: '收款方式',
        holderName: '户名',
        accountNo: '账号',
        bankName: '开户行'
      },
      accountForm: {
        createTitle: '设置收款账户',
        editTitle: '修改收款账户',
        method: '收款方式',
        methodHint: {
          alipay: '填写支付宝实名认证的姓名和支付宝账号（手机号或邮箱）。',
          bank_card: '填写持卡人姓名、银行卡号和开户行。'
        },
        holderName: { alipay: '支付宝实名', bank_card: '持卡人姓名' },
        accountNo: { alipay: '支付宝账号（手机号或邮箱）', bank_card: '银行卡号' },
        bankName: '开户行（如：招商银行杭州分行）',
        bankRequired: '银行卡需要填写开户行。',
        currentPassword: '当前登录密码',
        currentPasswordPlaceholder: '输入当前账号登录密码以确认身份',
        reenter: '出于安全考虑，修改时要重新填写完整的户名和账号。',
        notice: '保存后不再显示完整账号；修改不影响已经申请的提现，它们仍打到申请时的账户。',
        save: '保存',
        saving: '保存中…',
        saved: '收款账户已保存'
      },
      withdraw: {
        title: '申请提现',
        to: '打到',
        holder: '户名 {name}',
        available: '可提现',
        minimum: '单笔下限',
        amount: '提现金额',
        all: '全部提现',
        // 与 model 的 withdrawalAmountProblem 一一对应
        problem: {
          invalid: '请输入大于 0、最多两位小数的金额。',
          belowMinimum: '单笔提现不能少于 {min}。',
          exceedsAvailable: '不能超过可提现金额 {available}。'
        },
        hint: '提交后由平台人工打款到上面的账户；平台开始打款之前，你可以撤回这笔提现。',
        submit: '确认申请',
        submitting: '提交中…',
        submitted: '提现申请已提交，等平台打款'
      },
      records: {
        label: '资金记录',
        withdrawals: '提现记录',
        settlements: '结算记录',
        loadFailed: '记录加载失败'
      },
      withdrawals: {
        empty: '还没有提现记录。',
        status: {
          requested: '排队中',
          processing: '打款中',
          paid: '已打款',
          rejected: '已驳回',
          cancelled: '已撤回'
        },
        to: '打到 {account}',
        moments: {
          requested: '申请于 {time}',
          processing: '开始打款于 {time}',
          paid: '打款于 {time}',
          rejected: '驳回于 {time}',
          cancelled: '撤回于 {time}'
        },
        reference: '打款流水号：{reference}',
        rejectReason: '驳回原因：{reason}',
        returned: '这笔钱已回到可提现。',
        queued: '排队等平台打款，平台开始打款之前可以撤回。',
        processing: '平台正在打款，不能撤回。',
        cancel: {
          action: '撤回',
          title: '撤回提现',
          hint: '撤回这笔 {amount} 的提现？钱会回到可提现，之后可以重新申请。',
          confirm: '确认撤回',
          done: '已撤回这笔提现'
        }
      },
      settlements: {
        empty: '还没有结算记录。订单在买家确认收货 7 天后、且没有进行中的售后时结算。',
        orderUnknown: '订单（编号缺失）',
        gross: '成交额 {amount}',
        shipping: '含运费 {amount}（不抽成）',
        commission: '{rate} · {amount}',
        commissionLabel: '抽成',
        rate: '抽成 {percent}%',
        net: '所得',
        settledAt: '结算于 {time}'
      }
    },
    orders: {
      title: '订单',
      description: '查看本店订单并登记发货。',
      empty: '还没有订单。',
      points: '积分',
      buyer: '买家',
      buyerUnknown: '（账号已注销）',
      receiver: '收货人',
      tracking: '物流',
      createdAt: '下单于',
      viewDetail: '订单详情',
      itemCount: '共 {count} 件',
      noShipment: '暂无收货与物流记录',
      freightIncluded: '含运费 ¥{amount}',
      pointsFreightIncluded: '含运费 {points} 积分',
      shipmentMissing: '历史迁移订单缺少收货地址快照，暂不支持线上登记发货',
      ship: '发货',
      status: {
        all: '全部',
        pending_payment: '待付款',
        paid: '待发货',
        shipped: '已发货',
        fulfilled: '已完成',
        cancelled: '已取消',
        refunded: '已退款'
      },
      afterSalePending: '买家申请了退款，这张订单暂时不能发货，请先处理售后。',
      shipDialog: {
        title: '登记发货',
        hint: '填写承运商与运单号，买家就能在订单里查到物流。两项都必填——只给单号，买家不知道该去哪查。',
        carrier: '承运商',
        trackingNo: '运单号',
        note: '发货备注（选填）',
        confirm: '确认发货'
      }
    },
    orderDetail: {
      title: '订单详情',
      drawerSubtitle: '核对成交明细、收货信息与状态轨迹',
      closeDrawer: '关闭订单详情',
      openFullPage: '独立页面查看',
      back: '返回订单列表',
      buyerInfo: '买家与支付',
      lines: '商品明细',
      total: '合计',
      shipment: '收货与物流',
      address: '收货地址',
      postalCode: '邮政编码',
      shipNote: '发货备注',
      timeline: '订单动态',
      paymentMethod: '支付方式',
      paymentMethodValue: { points: '积分', balance: '余额', cash: '在线支付' },
      afterSales: '售后',
      afterSaleHold: '买家申请了退款，请先处理售后再发货。',
      handleAfterSale: '去处理售后',
      viewAfterSale: '查看售后'
    },
    afterSales: {
      title: '售后',
      description: '买家的退款和退货申请都在这里。请在 48 小时内答复，逾期未答复将视为同意。',
      filters: { requested: '待答复', return_shipped: '待确认收货', all: '全部' },
      filterWithCount: '{label}（{count}）',
      empty: {
        requested: '没有待答复的售后。',
        return_shipped: '没有等你确认收货的退货。',
        all: '还没有售后申请。'
      },
      status: {
        requested: '待答复',
        rejected: '已拒绝',
        escalated: '平台介入中',
        awaiting_return: '等买家寄回',
        return_shipped: '待确认收货',
        refunding: '退款中',
        refunded: '已退款',
        withdrawn: '买家已撤回',
        closed: '已关闭'
      },
      statusHint: {
        requested: '买家申请了售后，等你答复。',
        rejected: '你拒绝了这次售后。',
        escalated: '买家申请了平台介入，等平台裁定；这期间你不能再改变答复。',
        awaiting_return: '你已同意退货，等买家把商品寄回。',
        return_shipped: '买家已经寄回商品，收到并核对后请确认。',
        refunding: '正在原路退款给买家。',
        refunded: '已原路退款给买家。',
        withdrawn: '买家撤回了这次售后。',
        closed: '这次售后已经关闭。'
      },
      deadline: {
        requested: '请在 {due} 前答复，逾期未答复将视为同意。',
        rejected: '买家可以在 {due} 前申请平台介入。',
        awaiting_return: '买家需在 {due} 前寄回，逾期售后关闭。',
        return_shipped: '请在 {due} 前确认，逾期将视为已收到，并自动退款给买家。'
      },
      refundRoute: {
        points: '退回买家的积分账户',
        balance: '退回买家的余额',
        cash: '原路退回买家付款时用的账户'
      },
      refundSummary: '{value}（{route}）',
      orderLabel: '订单',
      order: '订单 {no}',
      open: '去处理',
      view: '查看',
      detailTitle: '售后详情',
      back: '返回售后列表',
      refundTitle: '要退给买家',
      buyerReason: '买家的申请原因',
      reasonLine: '买家说明：{reason}',
      returnTo: {
        title: '买家寄回到',
        hint: '这是同意退货时的店铺退货地址；之后修改退货地址不影响这里。'
      },
      returnShipment: { title: '买家寄回的物流', tracking: '物流', shippedAt: '寄出时间' },
      approve: {
        action: '同意',
        title: '同意售后',
        refundOnly: '同意后将立即原路退款给买家：{refund}。积分和余额会马上退回；在线支付的款项由支付渠道退回，可能需要一点时间。此操作不能撤销。',
        returnAndRefund: '同意后，买家会看到你的退货地址并把商品寄回；你确认收到退货后才会退款。请先确认店铺设置里的退货地址无误。',
        confirm: '确认同意',
        done: '已同意这次售后'
      },
      reject: {
        action: '拒绝',
        title: '拒绝售后',
        note: '拒绝原因',
        placeholder: '写清楚为什么不能退，买家会看到',
        hint: '拒绝原因会展示给买家。买家不认可的，可以在 7 天内申请平台介入，由平台裁定。',
        evidenceLabel: '反证图片（选填）',
        evidenceHint: '可上传发货打包、商品状态等私有图片（最多 {max} 张，JPEG / PNG / WebP，单张不超过 {maxMb} MB），仅买卖双方与平台可见。',
        confirm: '确认拒绝',
        done: '已拒绝这次售后'
      },
      receive: {
        action: '确认收到退货',
        title: '确认收到退货',
        hint: '确认后将立即原路退款给买家：{refund}。此操作不能撤销，请先核对退回的商品。',
        confirm: '确认收到并退款',
        done: '已确认收到退货'
      },
      addressMissing: '还没有设置退货地址，买家不知道把商品寄到哪里。请先填写退货地址，再同意退货退款。',
      goToSettings: '去设置退货地址'
    },
    settings: {
      title: '店铺设置',
      description: '店名、简介与店铺头像会展示给买家。抽成分级与店铺状态由平台决定，这里改不了。',
      status: '店铺状态',
      statusValue: {
        active: '经营中',
        suspended: '已停用',
        closed: '已关闭'
      },
      tier: '抽成分级',
      displayName: '店铺名称',
      summary: '店铺简介',
      avatar: {
        title: '店铺头像',
        hint: '显示在商品、购物车和订单上。没设置时用店主（你）的个人头像。',
        upload: '上传头像',
        change: '更换头像',
        reset: '恢复默认',
        uploading: '上传中…',
        cropTitle: '裁剪店铺头像',
        unsaved: '新头像保存后生效',
        uploadFailed: '头像上传失败，请稍后重试'
      },
      saving: '保存中…',
      saved: '店铺资料已更新',
      shipping: {
        title: '运费',
        hint: '按单收，不按件。买家用现金（余额、在线支付）付的单收现金运费，用积分付的单收积分运费；一张单的商品金额（满减之后）达到包邮门槛就免。都填 0 即包邮。修改不影响已经下的单。',
        feeAmount: '现金运费（元）',
        feePoints: '积分运费',
        freeOverAmount: '现金满多少元包邮（选填）',
        freeOverPoints: '积分满多少包邮（选填）',
        errors: {
          feeAmount: '填 0 到 999.99 元，最多两位小数',
          feePoints: '填 0 到 1000000 的整数',
          freeOverAmount: '填大于 0、不超过 1000000 元的金额，最多两位小数；不设就留空',
          freeOverPoints: '填 1 到 100000000 的整数；不设就留空'
        },
        preview: '买家在商品页看到：{label}',
        save: '保存运费',
        saving: '保存中…',
        saved: '运费已保存',
        readOnly: '店铺暂停或关闭期间，运费不能修改。',
        loadFailed: '运费设置加载失败'
      },
      returnAddress: {
        title: '退货地址',
        hint: '同意买家退货退款时，买家会按这个地址把商品寄回。修改地址不影响已经同意的售后，它们沿用同意时的地址。',
        empty: '还没有设置退货地址。没有退货地址时，你无法同意买家的退货退款申请。',
        receiverName: '收件人',
        receiverPhone: '联系电话',
        province: '省份',
        city: '城市',
        district: '区县（选填）',
        detail: '详细地址',
        postalCode: '邮政编码（选填）',
        save: '保存退货地址',
        saving: '保存中…',
        saved: '退货地址已保存',
        readOnly: '店铺已关闭，退货地址不能再修改。',
        loadFailed: '退货地址加载失败'
      }
    },
    promotions: {
      title: '促销',
      description: '满减按店设置，商品折扣支持限时和长期活动。优惠由店铺承担，买家在商品页、购物车与结算时看到的就是下单时收的。',
      readOnly: '店铺暂停或关闭期间，促销不能修改。',
      status: {
        upcoming: '未开始',
        running: '进行中',
        ended: '已结束'
      },
      spendDiscount: {
        title: '满减',
        hint: '一张单的商品金额满多少减多少，取够得着的最高一档；只减现金，用积分付的单不减。门槛按商品折扣之后的金额判断，包邮门槛按减过之后的金额判断。',
        threshold: '满（元）',
        discount: '减（元）',
        addTier: '加一档（最多 {max} 档）',
        removeTier: '删掉这一档',
        startsAt: '开始时间（选填）',
        endsAt: '结束时间（选填）',
        preview: '买家看到：{label}',
        save: '保存满减',
        withdraw: '撤掉满减',
        withdrawConfirmTitle: '确认撤掉满减？',
        withdrawConfirmMessage: '撤掉后活动将立即结束，买家新下单不再享受这项满减优惠。',
        saved: '满减已保存',
        withdrawn: '满减已撤掉',
        loadFailed: '满减设置加载失败',
        errors: {
          tiers: '满减要有 1 到 {max} 档',
          threshold: '门槛要大于 0、不超过 1000000 元，最多两位小数',
          discount: '减的金额要大于 0，最多两位小数',
          discountTooLarge: '减的金额必须少于门槛',
          duplicateThreshold: '同一个门槛只能有一档',
          notIncreasing: '门槛越高，减得应当越多',
          window: '结束时间要晚于开始时间',
          alreadyOver: '结束时间已经过去了'
        }
      },
      productDiscount: {
        title: '商品折扣',
        hint: '活动适用于这件商品的全部规格，现金价与积分价按同一折扣计算。编辑商品时仍保留原价。限时活动最长 {days} 天；长期活动不自动结束，可随时取消。',
        whereToSet: '在「商品」页选择「商品折扣」，设置限时或长期活动。',
        name: '活动名称（选填）',
        ongoing: '长期有效，不设结束时间',
        goToProducts: '去设置',
        tenths: '打几折',
        tenthsSuffix: '折',
        startsAt: '开始时间',
        endsAt: '结束时间',
        save: '保存折扣',
        end: '结束活动',
        saved: '商品折扣已保存',
        ended: '商品折扣已结束',
        loadFailed: '商品折扣加载失败',
        errors: {
          name: '活动名称最多 60 个字符',
          rate: '填 1 到 9.9 之间的折扣，最多一位小数（如 8.5）',
          window: '请填写有效的开始时间；限时活动的结束时间须晚于开始',
          tooLong: '限时折扣最长 {days} 天；长期活动请选择「长期有效」',
          alreadyOver: '结束时间已经过去了'
        }
      }
    },
    products: {
      descriptionHint: '支持标题、列表、链接和图片。正文插图与顶部商品图册分别维护，最多 60 张。',
      descriptionUploadPending: '请等待媒体文件上传完成，或移除失败的任务后再保存。',
      descriptionTooLong: '图文内容过长，请适当精简后保存。',
      title: '我的商品',
      description: '新建商品、配置规格与库存，并决定何时上架。',
      create: '新建商品',
      productDiscount: '商品折扣',
      createTitle: '新建商品',
      editTitle: '编辑商品',
      editProduct: '编辑商品',
      edit: '编辑',
      viewInMarket: '店面预览',
      empty: '这里还没有商品，先建一个吧。',
      skus: '规格',
      skuCount: '商品规格（{count}）',
      totalStock: '总库存 {count}',
      attrCount: '参数 {count} 项',
      listColumns: {
        price: '售价',
        stock: '库存',
        multiVariants: '共 {count} 款规格',
        priceRange: '{min} ~ {max}'
      },
      skuInactive: '已停用',
      noSku: '还没有规格，添加一条后才能上架。',
      addSku: '添加规格',
      addSkuTitle: '添加规格',
      editSkuTitle: '编辑规格',
      deleteSku: '删除',
      activateSku: '启用',
      deactivateSku: '停用',
      submit: '上架',
      delist: '下架',
      money: '¥{amount}',
      points: '{points} 积分',
      // 两种价格都有时是「二选一」，不是加总
      priceSeparator: ' 或 ',
      stock: '库存 {count}',
      unlimitedStock: '不限量',
      decisionNote: '平台处置说明：{note}',
      status: {
        all: '全部',
        draft: '草稿',
        in_review: '审核中',
        listed: '在售',
        rejected: '已驳回',
        delisted: '已下架',
        suspended: '已被平台下架'
      },
      delete: {
        action: '删除',
        title: '彻底删除商品',
        confirmHint: '确定要彻底删除「{title}」吗？删除后商品与规格无法恢复，已完成的历史订单快照不受影响。',
        confirm: '确认删除',
        deleted: '商品已彻底删除'
      },
      quickSku: {
        action: '改价/库存',
        title: '快捷调整价格与库存',
        hint: '在售商品直接调整规格价格或补货不会触发图文重审，保存后即时生效。',
        saved: '规格价格与库存已更新'
      },
      editor: {
        backToList: '返回商品列表',
        createSubtitle: '填写商品图文、设置单规格或多规格定价库存，可保存草稿或一步直接上架。',
        editSubtitle: '统一维护商品主图、规格库存、参数表与图文详情。',
        listedReviewNotice: '当前站点已开启商品审核：仅调整规格价格与库存将保持在售状态；若修改标题、主图、介绍视频、分类、参数或图文详情，保存后将重新进入待审队列。',
        sections: {
          basicAndMedia: '基础信息与商品主图',
          basicAndMediaHint: '设置商品标题、分类与展示主图（含可选介绍视频），首张主图自动作为商品列表封面。',
          pricingAndSkus: '价格、规格与库存',
          pricingAndSkusHint: '无款式区分的周边直接用「单规格」即可；多款式商品切换至「多规格」在一张表内统一配置。',
          detailsAndSpecs: '商品参数与图文详情',
          detailsAndSpecsHint: '补充材质、尺寸等结构化参数及富文本详情说明。'
        },
        gallery: {
          title: '商品主图',
          hint: '最多 {max} 张主图与 1 个介绍视频，支持拖放本地文件或从「我的文件」选择。首张主图作为封面，介绍视频将在详情页首屏优先展示。',
          coverBadge: '封面主图',
          uploadLocal: '添加图片',
          uploadingCount: '上传中 ({count})…',
          pickFromLibrary: '从我的文件选择',
          imageRulePrefix: '主图：',
          videoRulePrefix: '视频：',
          setAsCover: '设为封面',
          moveLeft: '前移',
          moveRight: '后移',
          remove: '移除图片',
          uploadFailed: '图片上传失败，请检查文件格式与大小后重试'
        },
        video: {
          optionalBadge: '选填',
          tileBadge: '主图视频',
          configuredBadge: '含主图视频',
          previewTitle: '预览主图视频',
          uploadLocal: '添加介绍视频',
          replaceUploadShort: '重传',
          pickShort: '我的文件',
          pickFromLibrary: '从我的文件选择',
          remove: '移除视频',
          cancelUpload: '取消',
          uploadFailed: '视频上传失败，请检查文件格式与大小后重试'
        },
        skuImage: {
          add: '配图',
          change: '换图',
          dialogTitle: '设置规格图片',
          dialogHint: '买家切换该款式时优先展示此图；留空则默认展示商品封面主图。',
          uploadLocal: '本地上传新图',
          pickFromLibrary: '从我的文件选择',
          selectGalleryImage: '选用第 {index} 张商品主图作为规格图',
          pickFromGallery: '直接选用商品主图',
          clear: '清除规格图'
        },
        variants: {
          singleMode: '单规格',
          singleModeDesc: '统一售价与库存',
          multipleMode: '多规格',
          multipleModeDesc: '多款式/尺寸独立定价',
          defaultSingleName: '默认规格',
          singleSkuNameLabel: '规格显示名（选填）',
          singleSkuNameHint: '默认显示为「默认规格」，也可自定义如「标准装」「单枚」。',
          batchTitle: '批量填充',
          batchPriceAmount: '批量现金价',
          batchPricePoints: '批量积分价',
          batchStock: '批量库存',
          batchApply: '应用到全部款式',
          addVariant: '添加款式规格',
          activeLabel: '可售',
          inactiveLabel: '停售',
          duplicateCodeError: '规格编码「{code}」重复，同一商品下各规格编码须唯一。',
          originalAmountError: '划线原价须填写现金价且不能低于现金售价。',
          incompleteHint: '上架前请填写商品标题，并确保至少有一条可售规格已填妥价格（现金价或积分价）与库存。'
        },
        actions: {
          saveDraft: '保存草稿',
          saveChanges: '保存修改',
          submitListing: '立即上架',
          submitForReview: '提交上架审核',
          saving: '正在保存…',
          draftSaved: '商品草稿已保存',
          changesSaved: '商品修改已保存',
          listedSuccess: '商品已成功上架',
          submittedForReview: '商品已提交上架审核'
        }
      },
      media: {
        images: '商品图册',
        imagesHint: '第一张是买家打开详情页看到的主图。最多 20 张，可上下调整顺序。',
        imageUrl: '第 {index} 张图地址',
        addImage: '添加图片',
        attributes: '商品参数',
        attributesHint: '材质、尺寸、工艺这类规格说明，会以参数表的形式显示在详情页。最多 30 行。',
        attributeName: '参数名',
        attributeValue: '参数值',
        addAttribute: '添加参数',
        moveUp: '上移',
        moveDown: '下移',
        remove: '删除'
      },
      fields: {
        title: '商品标题',
        subtitle: '副标题',
        description: '商品详情',
        coverUrl: '封面图地址',
        skuName: '规格名称',
        skuCode: '规格编码',
        skuCodeHint: '选填。填了就要在本商品内唯一，便于你自己对账。',
        priceHint: '现金价与积分价至少填一个；填了哪个就支持哪种支付方式。',
        priceAmount: '现金价（元）',
        pricePoints: '积分价',
        originalAmount: '划线价（元）',
        originalAmountHint: '选填，用于展示折扣；不能低于现金价。',
        skuImage: '规格图地址',
        skuImageHint: '选填。买家选规格时展示；留空则该规格用商品封面。',
        stockQuantity: '库存数量',
        category: '商品分类'
      },
      category: {
        none: '不分类',
        hint: '买家在商城里按分类筛选时能找到它。',
        loading: '分类加载中…',
        retired: '原分类已停用，请重新选择',
        loadFailed: '分类没能加载，保存时会保留原来的分类'
      }
    },
    evaluations: {
      title: '评价',
      description: '看买家对本店商品的评价并回复。回复会公开显示在商品页那条评价的下方。',
      filters: { all: '全部', unreplied: '待回复', replied: '已回复' },
      empty: {
        all: '还没有收到评价。',
        unreplied: '没有待回复的评价。',
        replied: '还没有回复过评价。'
      },
      reply: '回复',
      replyLabel: '回复内容',
      submitReply: '发布回复',
      // 一条评价只能回复一次，后端同样不允许修改
      finalHint: '回复发出后不能修改',
      replied: '回复已发布'
    }
  }
}
