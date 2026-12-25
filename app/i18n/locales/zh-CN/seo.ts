/**
 * 页面标题及默认 SEO 描述文案。
 *
 * 标题不包含站点后缀，由全局模板补充；首页描述优先采用后台 `site_basic.description`，
 * 未配置时回退至此处的通用多形态创作社区文案。
 */
export default {
  seo: {
    home: {
      title: '首页',
      description: '多元化数字内容创作与社区交流平台，汇集视频、图集、音乐、文学、游戏与文创周边作品，连接每一位创作者与热爱者。'
    },
    forum: {
      index: {
        title: '论坛',
        description: '社区讨论版块：新人报到、创作交流、问答互助与站务反馈，在这里与同好畅聊互动。'
      },
      topic: {
        descriptionFallback: '参与社区话题讨论，与创作者和同好交流你的见解。'
      }
    },
    video: {
      index: {
        title: '视频',
        description: '精选原创与二创视频、动画短片、音乐混剪及深度解析，支持多轨道高清流式播放与实时弹幕互动。'
      },
      detail: {
        descriptionFallback: '在线观看高清视频作品，参与弹幕与评论互动交流。'
      }
    },
    gallery: {
      title: '图库',
      description: '汇集插画、漫画、摄影与视觉设定集作品，探索创作者用色彩与线条构筑的灵感画廊。'
    },
    music: {
      title: '音乐',
      description: '收录原创单曲、电子编曲、器乐专辑与翻唱作品，支持多碟曲目播放与滚动歌词同步。'
    },
    musicPopular: {
      title: '热门音乐',
      description: '浏览社区近期最受关注的音乐专辑与热门单曲。'
    },
    musicLatest: {
      title: '最新音乐',
      description: '发现社区最新发布的新曲、专辑与音频作品。'
    },
    games: {
      title: '游戏',
      description: '发现独立游戏、同人制作、互动叙事与工具模组作品，查看多平台版本发布与试玩资源。'
    },
    literature: {
      title: '文学',
      description: '沉浸式在线阅读空间，收录长篇连载、短篇故事、设定考据与随笔专栏，支持分章阅读与电子书导出。'
    },
    community: {
      title: '社区讨论',
      description: '围绕作品鉴赏、创作经验、问答求助与日常话题展开深度讨论，共建友善活跃的交流社区。'
    },
    market: {
      title: '周边商城',
      searchTitle: '“{keyword}” 的商品搜索结果',
      description: '浏览精选文创周边、画集画册、手办模型与创作者直营好物，支持积分与余额便捷结算。'
    },
    user: {
      descriptionWithBio: '{nickname}：{bio}',
      descriptionFallback: '{nickname} 的个人主页，查看 TA 发布的创作作品、社区动态与公开收藏。'
    },
    account: {
      hubTitle: '{nickname} 的用户中心',
      profile: '资料设置 - 用户中心',
      security: '账号安全 - 用户中心',
      growth: '我的等级 - 用户中心',
      wallet: '我的资产 - 用户中心'
    },
    messages: {
      title: '消息中心'
    },
    search: {
      title: '搜索',
      titleWithQuery: '{q} 的搜索结果'
    }
  }
}
