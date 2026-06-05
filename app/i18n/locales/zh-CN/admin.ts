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
    brand: 'EUFrame · 管理后台',
    nav: {
      groups: {
        overview: '总览',
        moderation: '审核',
        system: '系统'
      },
      items: {
        dashboard: '仪表盘',
        users: '用户管理',
        content: '内容审核',
        growth: '成长体系',
        system: '系统配置'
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
      title: '系统配置',
      subtitle: '按 key 维护全局配置项（JSON 值）',
      keyLabel: '配置键',
      keyPlaceholder: '例如 site_basic',
      nameLabel: '配置名称',
      descriptionLabel: '备注',
      valueLabel: '配置值（JSON）',
      valuePlaceholder: '{ "siteName": "EUFrame" }',
      load: '加载',
      notFound: '未找到该配置项，可填入新值后保存',
      jsonInvalid: '配置值不是合法 JSON'
    }
  }
}
