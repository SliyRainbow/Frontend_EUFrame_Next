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
    gallery:    { title: '图库',     description: '一图胜千言，记录与分享精彩瞬间', sections: { allGenres: '全部' } },
    music:      { title: '音乐', description: '跨越流派的声音，唤起每一次共鸣', emptyAll: '暂时还没有发布音乐', viewAll: '查看全部', fallback: { artist: '未知音乐人', single: '单曲', untitled: '未命名曲目' }, shelves: { popular: { title: '热门', subtitle: '社区近期最受关注的音乐', empty: '暂无热门音乐', error: '热门音乐加载失败' }, latest: { title: '最新', subtitle: '刚刚发布的新曲与新作', empty: '暂无最新音乐', error: '最新音乐加载失败' }, random: { title: '随机推荐', subtitle: '换一组音乐，发现下一次心动', shuffle: '换一换', loading: '正在换一组…', empty: '暂无可推荐音乐', error: '推荐刷新失败，已保留上一组内容', retry: '重试' } }, collections: { back: '返回音乐首页', navigation: '音乐列表分类', loadFailed: '音乐列表加载失败，请稍后重试', loadMoreFailed: '加载更多音乐失败', retry: '重试', popular: { tab: '热门', title: '热门音乐', description: '社区近期最受关注的音乐', empty: '暂无热门音乐' }, latest: { tab: '最新', title: '最新音乐', description: '刚刚发布的新曲与新作', empty: '暂无最新音乐' } } },
    games:      { title: '游戏',     description: '发现好玩的游戏，分享你的战绩', shelves: { popular: { title: '热玩精选', subtitle: '近期社区热度较高的游戏作品', ranking: '热门排行', featuredLabel: '本期精选', otherSelections: '其他精选游戏', previous: '上一款游戏', next: '下一款游戏', selectGame: '切换到 {title}', empty: '暂无热门游戏', error: '热门游戏加载失败' } }, sections: { latest: '最新上架', latestSubtext: '最近发布和收录的游戏资源', loadFailed: '游戏列表加载失败，请稍后重试', retry: '重试', empty: '暂无游戏内容' } },
    literature: { title: '文学',     description: '从短篇到长卷，享受沉浸式阅读', readingMinutes: '{count} 分钟', metrics: { words: '篇幅', readingTime: '阅读时间', views: '阅读', likes: '喜欢' }, shelves: { popular: { title: '热门阅读', subtitle: '从封面、摘要与读者热度中挑选下一篇作品', ranking: '读者热榜', previous: '上一篇作品', next: '下一篇作品', selectBook: '切换到 {title}', empty: '暂无热门文学', error: '热门文学加载失败' } }, sections: { latest: '最新作品', latestSubtext: '刚刚发布的故事与长短篇作品', loadFailed: '文学列表加载失败，请稍后重试', retry: '重试', empty: '暂无文学作品' } },
    community:  { title: '社区讨论', description: '在这里说出你的想法',           tabs: { follow: '我的关注' } },
    market:     { title: '周边商城', description: '精选周边好物，喜欢就带回家',   tabs: { new: '上新', sale: '促销' }, soldCount: '已售 {count}' }
  },
  recommendations: { title: '更多内容', subtitle: '继续探索热门视频与音乐' },
  user: {
    fallbackName: '用户 {id}',
    emptyBio: '这位用户还没有填写个人简介'
  },
  music: {
    metadata: { views: '浏览', likes: '点赞' },
    player: { previous: '上一首', next: '下一首', play: '播放', pause: '暂停', seek: '播放进度', volume: '音量', repeat: '循环模式', mute: '静音', unmute: '取消静音', switchToLyrics: '显示滚动歌词', switchToRecord: '显示唱片与歌曲信息', queue: '播放队列', expandQueue: '展开播放队列', collapseQueue: '收起播放队列', trackCount: '共 {count} 首', error: '音频播放失败，请尝试其他曲目', repeatModes: { off: '关闭', all: '列表', one: '单曲' } },
    source: { status: '音频暂不可用', none: '这个作品暂时没有可播放的音频来源。' },
    lyrics: { title: '歌词', instrumental: '纯音乐，请欣赏', loading: '歌词加载中…', loadFailed: '歌词加载失败', retry: '重试', expand: '展开歌词', collapse: '收起歌词', backToCurrent: '回到当前歌词', unsynced: '静态歌词' },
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
  }
}
