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
    music:      { title: '音乐',     description: '跨越流派的声音，唤起每一次共鸣', sections: { playlists: '精选歌单', tracks: '热门曲目', charts: '榜单精选' } },
    games:      { title: '游戏',     description: '发现好玩的游戏，分享你的战绩', sections: { recommend: '近期推荐', recommendSubtext: '编辑挑选 · 同人佳作', latest: '最新上架' } },
    literature: { title: '文学',     description: '从短篇到长卷，享受沉浸式阅读', sections: { editor: '编辑荐读', editorSubtext: '本周值得读', alsoRead: '同时在读', latest: '最新作品' } },
    community:  { title: '社区讨论', description: '在这里说出你的想法',           tabs: { follow: '我的关注' } },
    market:     { title: '周边商城', description: '精选周边好物，喜欢就带回家',   tabs: { new: '上新', sale: '促销' }, soldCount: '已售 {count}' }
  },
  user: {
    fallbackName: '用户 {id}',
    emptyBio: '这位用户还没有填写个人简介'
  },
  video: {
    detail: {
      // 加载状态
      loadFailed: '加载失败，请稍后重试',
      retry: '重新加载',
      // 描述与简介
      emptyDescription: '暂无简介',
      // 资源信息侧栏
      resourceInfo: '资源信息',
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
          following: '关注',
          followers: '粉丝'
        }
      },
      // 评论
      comments: {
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
