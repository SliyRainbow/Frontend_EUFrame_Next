/**
 * 内容页文案：首页 hero、各类频道页（视频/音乐/图库等）、视频详情页。
 *
 * 这一类是真正"业务页面"的文案，跟前端各 page 一一对应，体量最大。
 */
export default {
  home: {
    heroTitle: 'EUFRAME NEXT',
    heroSubtitle: 'CONNECT TO THE WORLD OF LOVE',
    hot: '热门推荐',
    latest: '最新发布',
    refresh: '换一换',
    following: '我的关注',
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
  pages: {
    common: {
      tabs: { hot: '热门推荐', latest: '最新发布', recommend: '为你推荐' },
      refresh: '换一换',
      empty: '此频道正在建设中'
    },
    video:      { title: '视频',     description: '海量影像内容，发现你想看的世界', sections: { featured: '精选推荐', subtext: '编辑精选 · 每日更新' } },
    gallery:    { title: '图库',     description: '一图胜千言，记录与分享精彩瞬间', shelves: { popular: { title: '精选画廊', subtitle: '社区热度与高赞视觉艺术精选', viewWork: '查看图集', empty: '暂无精选图集' }, trending: { title: '热门画集', subtitle: '发现近期最受欢迎的插画与图集作品' } }, sections: { allGenres: '全部', explore: '探索图集', exploreSubtext: '浏览创作者发布的全部画集与视觉作品' } },
    music:      { title: '音乐', description: '跨越流派的声音，唤起每一次共鸣', emptyAll: '暂时还没有发布音乐', viewAll: '查看全部', fallback: { artist: '未知音乐人', single: '单曲', untitled: '未命名曲目' }, shelves: { popular: { title: '热门', subtitle: '社区近期最受关注的音乐', empty: '暂无热门音乐', error: '热门音乐加载失败' }, latest: { title: '最新', subtitle: '刚刚发布的新曲与新作', empty: '暂无最新音乐', error: '最新音乐加载失败' }, random: { title: '随机推荐', subtitle: '换一组音乐，发现下一次心动', shuffle: '换一换', loading: '正在换一组…', empty: '暂无可推荐音乐', error: '推荐刷新失败，已保留上一组内容', retry: '重试' } }, collections: { back: '返回音乐首页', navigation: '音乐列表分类', loadFailed: '音乐列表加载失败，请稍后重试', loadMoreFailed: '加载更多音乐失败', retry: '重试', popular: { tab: '热门', title: '热门音乐', description: '社区近期最受关注的音乐', empty: '暂无热门音乐' }, latest: { tab: '最新', title: '最新音乐', description: '刚刚发布的新曲与新作', empty: '暂无最新音乐' } } },
    games:      { title: '游戏',     description: '发现好玩的游戏，分享你的战绩', shelves: { popular: { title: '热玩精选', subtitle: '近期社区热度较高的游戏作品', ranking: '热门排行', featuredLabel: '本期精选', otherSelections: '其他精选游戏', previous: '上一款游戏', next: '下一款游戏', selectGame: '切换到 {title}', empty: '暂无热门游戏', error: '热门游戏加载失败' } }, sections: { latest: '最新上架', latestSubtext: '最近发布和收录的游戏资源', loadFailed: '游戏列表加载失败，请稍后重试', retry: '重试', empty: '暂无游戏内容' } },
    literature: { title: '文学',     description: '从短篇到长卷，享受沉浸式阅读', readingMinutes: '{count} 分钟', metrics: { words: '篇幅', readingTime: '阅读时间', views: '阅读', likes: '喜欢' }, shelves: { popular: { title: '热门阅读', subtitle: '从封面、摘要与读者热度中挑选下一篇作品', ranking: '读者热榜', previous: '上一篇作品', next: '下一篇作品', selectBook: '切换到 {title}', empty: '暂无热门文学', error: '热门文学加载失败' } }, sections: { latest: '最新作品', latestSubtext: '刚刚发布的故事与长短篇作品', loadFailed: '文学列表加载失败，请稍后重试', retry: '重试', empty: '暂无文学作品' } },
    community:  { title: '社区讨论', description: '在这里说出你的想法',           tabs: { follow: '我的关注' } },
    market:     { title: '周边商城', description: '精选周边好物，喜欢就带回家',   tabs: { new: '上新', sale: '促销' }, soldCount: '已售 {count}' }
  },
  recommendations: { title: '更多内容', subtitle: '继续探索热门视频与音乐' },
  download: {
    dialog: {
      title: '下载资源', empty: '暂无可下载的资源。',
      selectAll: '全选', selectNone: '全不选', selectedCount: '已选 {count} 项',
      cancel: '取消', confirm: '下载所选', downloading: '下载中…'
    },
    feedback: { started: '已开始下载所选资源' },
    groups: { video: '视频文件', audio: '音频文件', image: '图片', cover: '封面', poster: '海报', subtitle: '字幕', lyrics: '歌词', archive: '游戏资源包' },
    resource: { video: '视频文件', audio: '音频文件', image: '图片', cover: '封面', poster: '海报', subtitle: '字幕', lyrics: '歌词', archive: '游戏资源包' }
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
    guestHint: '这部作品的内容分级超出了游客可浏览的范围。登录后即可浏览更多分级的内容。',
    memberHint: '这部作品的内容分级超出了你当前的浏览权限。如需访问，请联系管理员申请内容通行证。',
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
      type: '文学作品', words: '字数', readingTime: '预计阅读', minutes: '约 {count} 分钟', reads: '阅读', likes: '喜欢',
      notFound: '文学作品不存在', loadFailed: '文学作品加载失败', retry: '重新加载', emptyBody: '作者暂未发布正文内容。',
      readingInfo: '阅读信息', readingInfoDescription: '全文约 {words} 字，预计需要 {minutes} 分钟阅读。', updatedAt: '最后更新于 {date}',
      author: { followed: '已关注', follow: '关注', directMessage: '私信', userCenter: '用户中心', composeArticle: '发布文章', stats: { contents: '作品', following: '关注', followers: '粉丝' } },
      comments: { closed: '评论发布功能当前已关闭', title: '读者评论', sortHot: '最热', sortLatest: '最新', placeholder: '写下你的阅读感受…', placeholderGuest: '请先登录后发表评论', submit: '发布', submitting: '发布中…', empty: '还没有读者留言，来说说你的感受吧', like: '点赞', reply: '回复', cancelReply: '取消', replyingTo: '回复', replyPlaceholder: '回复 {user}：', loadMore: '加载更多评论' },
      actions: { like: '点赞', favorite: '收藏', comment: '评论', share: '分享' },
      commentItem: { levelBadge: 'LV1' }
    }
  },
  game: {
    detail: {
      type: '游戏资源', developer: '开发者', engine: '游戏引擎', views: '浏览', likes: '喜欢', unknown: '暂未提供',
      notFound: '游戏资源不存在', loadFailed: '游戏详情加载失败', retry: '重新加载', emptyBody: '发布者暂未补充游戏介绍。',
      descriptionTitle: '游戏介绍', infoTitle: '资源信息', releaseDate: '发行日期', packageCount: '资源包', updatedAt: '最后更新于 {date}',
      packages: { title: '获取游戏', count: '提供 {count} 个可用资源包', download: '下载', downloadPlatform: '下载 {platform} 版本', empty: '发布者暂未提供可下载的游戏资源。', notice: '下载前请核对平台与系统架构，并仅运行来自可信发布者的文件。' },
      platforms: { WINDOWS: 'Windows', MACOS: 'macOS', LINUX: 'Linux', ANDROID: 'Android', IOS: 'iOS', WEB: 'Web', OTHER: '其他平台' },
      author: { followed: '已关注', follow: '关注', directMessage: '私信', userCenter: '用户中心', composeArticle: '发布文章', stats: { contents: '作品', following: '关注', followers: '粉丝' } },
      comments: { closed: '评论发布功能当前已关闭', title: '玩家评论', sortHot: '最热', sortLatest: '最新', placeholder: '分享你的游玩体验…', placeholderGuest: '请先登录后发表评论', submit: '发布', submitting: '发布中…', empty: '还没有玩家留言，来分享第一条体验吧', like: '点赞', reply: '回复', cancelReply: '取消', replyingTo: '回复', replyPlaceholder: '回复 {user}：', loadMore: '加载更多评论' },
      actions: { like: '点赞', favorite: '收藏', comment: '评论', download: '下载', share: '分享' },
      commentItem: { levelBadge: 'LV1' }
    }
  },
  gallery: {
    detail: {
      type: '图集作品', images: '图片', views: '浏览', likes: '喜欢',
      notFound: '图集作品不存在', loadFailed: '图集详情加载失败', retry: '重新加载',
      emptyImages: '发布者暂未添加可浏览的图片。', emptyBody: '发布者暂未补充作品说明。', descriptionTitle: '作品说明',
      infoTitle: '图集信息', layout: '浏览布局', updatedAt: '最后更新于 {date}',
      layouts: { MASONRY: '瀑布流', GRID: '网格', SLIDESHOW: '幻灯片' },
      openImage: '查看第 {number} 张图片', previous: '上一张', next: '下一张', close: '关闭', loadMoreImages: '继续浏览剩余 {remaining} 张',
      author: { followed: '已关注', follow: '关注', directMessage: '私信', userCenter: '用户中心', composeArticle: '发布文章', stats: { contents: '作品', following: '关注', followers: '粉丝' } },
      comments: { closed: '评论发布功能当前已关闭', title: '作品评论', sortHot: '最热', sortLatest: '最新', placeholder: '说说你对这组作品的感受…', placeholderGuest: '请先登录后发表评论', submit: '发布', submitting: '发布中…', empty: '还没有人留言，来分享第一条感受吧', like: '点赞', reply: '回复', cancelReply: '取消', replyingTo: '回复', replyPlaceholder: '回复 {user}：', loadMore: '加载更多评论' },
      recommendations: { title: '相关推荐', subtitle: '在移动端发现更多优质作品' },
      actions: { like: '点赞', favorite: '收藏', comment: '评论', share: '分享' },
      commentItem: { levelBadge: 'LV1' }
    }
  },
  music: {
    metadata: { views: '浏览', likes: '点赞' },
    player: { previous: '上一首', next: '下一首', play: '播放', pause: '暂停', seek: '播放进度', volume: '音量', repeat: '循环模式', mute: '静音', unmute: '取消静音', switchToLyrics: '显示滚动歌词', switchToRecord: '显示唱片与歌曲信息', queue: '播放队列', expandQueue: '展开播放队列', collapseQueue: '收起播放队列', trackCount: '共 {count} 首', error: '音频播放失败，请尝试其他曲目', repeatModes: { off: '关闭', all: '列表', one: '单曲' } },
    source: { status: '音频暂不可用', none: '这个作品暂时没有可播放的音频来源。' },
    lyrics: { title: '歌词', instrumental: '纯音乐，请欣赏', instrumentalSubtitle: '沉浸于纯净旋律之中', loading: '歌词加载中…', loadFailed: '歌词加载失败', retry: '重试', expand: '展开歌词', collapse: '收起歌词', backToCurrent: '回到当前歌词', unsynced: '静态歌词' },
    detail: {
      loadFailed: '音乐详情加载失败', retry: '重新加载', noSource: '暂无可播放音源', emptyDescription: '暂无简介', tracks: '曲目列表',
      author: { followed: '已关注', follow: '关注', directMessage: '私信', userCenter: '用户中心', composeArticle: '发布文章', stats: { contents: '作品', following: '关注', followers: '粉丝' } },
      comments: { closed: '评论发布功能当前已关闭', title: '评论', sortHot: '最热', sortLatest: '最新', placeholder: '分享你对这首音乐的感受...', placeholderGuest: '请先登录后发表评论', submit: '发布', submitting: '发布中...', empty: '还没有评论，来分享第一条感受吧', like: '点赞', reply: '回复', cancelReply: '取消', replyingTo: '回复', replyPlaceholder: '回复 {user}：', loadMore: '加载更多评论' },
      recommendations: { title: '更多音乐', subtitle: '在移动端继续发现好音乐' }, actions: { like: '点赞', favorite: '收藏', comment: '评论', download: '下载', share: '分享' }, commentItem: { levelBadge: 'LV1' }
    }
  },
  video: {
    detail: {
      // 加载状态
      loadFailed: '加载失败，请稍后重试',
      retry: '重新加载',
      // 描述与简介
      emptyDescription: '暂无简介',
      // 资源信息侧栏
      contentInfo: '资源信息',
      resourceBanner: '公开资源 · 安全分发',
      // 推广卡片
      promotionTag: '推广',
      promotionTitle: '加入 EUFrame Pro 创作者计划',
      promotionSubtitle: '解锁 4K 原图下载、无限云存储空间、专属专题推荐。',
      // 弹幕输入栏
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
        videoStats: '视频统计信息',
        copyUrl: '复制视频地址'
      },
      // 选集
      episodes: {
        title: '视频选集',
        seeAll: '全部',
        toGrid: '切换到网格模式',
        toList: '切换到列表模式'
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
        placeholder: '一吐为快...',
        placeholderGuest: '请先登录后发表评论',
        submit: '发布',
        submitting: '发布中...',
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
      items: { home: '创作首页', content: '作品管理', topics: '我的帖子', data: '数据概览', new: '新建作品', returnHome: '返回主站' }
    },
    common: { notAvailable: '暂无' },
    publish: { VIDEO: '发布视频', MUSIC: '发布音乐', FORUM: '发布帖子' },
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
      seoTitle: '作品管理', title: '作品管理', description: '按类型、状态和表现管理全部作品', loadFailed: '作品列表加载失败，请稍后重试', emptyTitle: '没有匹配的作品', emptyDescription: '调整筛选条件，或创建一份新作品。',
      filters: { type: '作品类型', status: '作品状态', sort: '排序方式', allTypes: '全部类型', allStatuses: '全部状态' },
      sort: { UPDATED: '最近更新', VIEWS: '访问最多', LIKES: '点赞最多' },
      columns: { work: '作品', status: '状态', updated: '更新时间', action: '操作' },
      actions: { continueEditing: '继续修改', view: '查看' }
    },
    data: {
      seoTitle: '数据概览', title: '数据概览', description: '已发布作品的累计指标与表现排行', loadFailed: '数据概览加载失败，请稍后重试',
      types: { title: '类型汇总', publishedTotal: '共 {count} 个已发布作品' },
      top: { title: 'Top 作品', description: '按累计作品访问排序', empty: '暂无可排行的作品' },
      methodology: { title: '指标口径', description: '访问、点赞、评论和收藏均来自当前作品统计投影，为累计值。访问不等同于有效播放；评论为累计创建数；收藏不代表独立收藏用户数。' }
    },
    list: {
      seoTitle: '创作中心', seoDescription: '管理你的视频与音乐作品。', title: '创作中心', description: '管理已发布作品，并创建视频或音乐内容', filters: '作品类型筛选',
      filter: { ALL: '全部', VIDEO: '视频', MUSIC: '音乐' }, loadFailed: '作品列表加载失败，请稍后重试', noSummary: '暂无简介', emptyTitle: '还没有作品', emptyDescription: '选择视频或音乐类型，创建你的第一份作品。'
    },
    new: { seoTitle: '新建作品', seoDescription: '创建视频或音乐作品草稿。', title: '选择作品类型', description: '作品类型创建后不可更改，请选择本次要编辑的内容结构。' },
    edit: { seoTitle: '编辑作品', seoDescription: '编辑视频或音乐作品草稿。', loadFailed: '无法加载可编辑内容' },
    actions: { new: '新建作品', edit: '编辑', retry: '重试', back: '返回创作中心', changeType: '重新选择作品类型', save: '保存草稿', saving: '保存中', submit: '提交审核', submitting: '提交中', reload: '载入最新版本' },
    status: { DRAFT: '草稿', IN_REVIEW: '审核中', REJECTED: '已驳回', PUBLISHED: '已发布', ARCHIVED: '已归档' },
    types: {
      VIDEO: { label: '视频', description: '按顺序组织视频分集、封面与预览内容' },
      MUSIC: { label: '音乐', description: '编辑专辑信息，并按碟号和曲号组织音轨' },
      FORUM: { label: '帖子', description: '在社区讨论发布话题帖或提问帖' }
    },
    visibility: { PUBLIC: '公开', MEMBERS_ONLY: '仅成员', PRIVATE: '私密', UNLISTED: '不公开列出' },
    rating: { GENERAL: '全年龄', TEEN: '青少年', MATURE: '成人指导', ADULT: '仅限成人' },
    editor: {
      newTitle: '新建作品', editTitle: '编辑作品', commonSection: '基本信息', requiredHint: '标题与主要媒体文件为必填项。草稿也会执行基础格式校验。', title: '标题', titlePlaceholder: '输入作品标题', summary: '简介', summaryPlaceholder: '简要介绍作品内容', body: '正文', bodyPlaceholder: '开始撰写正文…', coverAsset: '作品封面', attachUpload: '上传媒体', visibility: '可见范围', rating: '内容分级', category: '分类', tags: '标签', tagsPlaceholder: '输入标签后按回车', addTag: '添加标签', removeTag: '移除标签 {tag}', moveUp: '上移', moveDown: '下移', unsaved: '有未保存更改', saved: '所有更改已保存', conflict: '此作品已在其他位置更新。为避免覆盖，请载入服务端最新版本。',
      richText: {
        toolbar: '正文格式工具栏', editableLabel: '正文编辑区', loading: '正在加载富文本编辑器', paragraph: '正文段落', heading1: '一级标题', heading2: '二级标题', heading3: '三级标题', bold: '粗体', italic: '斜体', underline: '下划线', strike: '删除线', bulletList: '无序列表', orderedList: '有序列表', blockquote: '引用', code: '行内代码', link: '链接', undo: '撤销', redo: '重做', linkPanel: '链接设置', linkUrl: '链接地址', linkPlaceholder: 'https://example.com', applyLink: '应用链接', removeLink: '移除链接', closeLink: '关闭链接设置', characterCount: '{count} / {max} 字符', limitReached: '正文不能超过 {max} 个字符，本次输入未应用。', mention: '提及用户', mentionSearch: '搜索用户昵称', mentionSearching: '搜索中…', mentionEmpty: '没有找到匹配的用户'
      }
    },
    mediaAsset: {
      upload: '上传', chooseLibrary: '从资源库选择', replaceUpload: '上传替换', replaceLibrary: '从资源库替换', remove: '移除', restoring: '正在恢复媒体信息', restoreFailed: '无法恢复该媒体，请重新选择或上传', previewLoading: '正在加载预览', previewFailed: '预览不可用', libraryTitle: '媒体资源库', libraryLoading: '正在加载', libraryFailed: '资源库加载失败', libraryEmpty: '暂无可用媒体', retry: '重试', loadMore: '加载更多', select: '选择',
      kind: { IMAGE: '图片', VIDEO: '视频', AUDIO: '音频', SUBTITLE: '字幕', LYRICS: '歌词' }
    },
    video: {
      section: '视频分集', description: '按播放顺序维护分集，至少一集才能提交审核。', addEpisode: '添加分集', episodeNumber: '第 {number} 集', episodeTitle: '分集标题', videoAsset: '视频文件', posterAsset: '分集海报', preview: '允许作为免费预览', removeEpisode: '删除分集', empty: '添加第一个视频分集'
    },
    music: {
      section: '专辑与曲目', description: '维护专辑元数据及曲目顺序，至少一首曲目才能提交审核。', addTrack: '添加曲目', albumTitle: '专辑名称', albumArtist: '专辑艺人', releaseDate: '发行日期', trackNumberLabel: '曲目 {number}', trackTitle: '曲目标题', artist: '艺人', discNumber: '碟号', trackNumber: '曲号', audioAsset: '音频文件', coverAsset: '曲目封面', lyricsOptional: '歌词（可选）', lyricsDeferred: '歌词正文与歌词文件可稍后补充，不阻塞作品主流程。', removeTrack: '删除曲目', empty: '添加第一首音乐曲目'
    },
    validation: { formInvalid: '请检查必填项、媒体文件和排序编号后重试。', required: '请填写必填项。', invalid: '输入格式不正确。', too_long: '内容超过允许长度。', too_many: '条目数量超过上限。', duplicate: '存在重复条目。' }
  }
}
