/**
 * SEO 文案：title 与 description 的 i18n 命名空间。
 *
 * 约定：
 * - title 不带网站名后缀——nuxt.config 的 titleTemplate
 *   '%s - EUFrame NEXT - 下一代小马同人收录与整理平台' 会自动拼。
 *   所有页面（含首页）都遵守这个约定，规则统一才不会再出之前的跨路由泄漏 bug。
 * - description 控制在 70-90 个汉字（约 150-160 字符），第一句必须独立可读，
 *   因为 Google 摘要会在 ~155 字符处截断超出部分。
 * - 私人页（account / messages）依然有 title，但调用方会再加 noindex meta，
 *   告诉搜索引擎不要索引；title 仅用于浏览器标签页。
 */
export default {
  seo: {
    home: {
      // 首页 title 用"首页"——跟腾讯视频"首页 - 腾讯视频 - 中国领先的在线流媒体平台" 同款思路。
      // 拼接结果：'首页 - EUFrame NEXT - 下一代小马同人收录与整理平台'
      title: '首页',
      description: 'EUFrame NEXT 是新一代小马同人收录与整理平台，汇集来自全球 Brony 社区的视频、图集、音乐、文学、游戏与周边创作。在这里，友谊的魔法以代码、画笔与音符延续。'
    },
    forum: {
      index: {
        title: '论坛',
        description: '小马同人社区论坛：新人报道、摸鱼灌水、正剧交流与站务反馈。发帖回帖，和全球 Brony 一起唠起来，这里是社区最热闹的会客厅。'
      },
      topic: {
        // ${title} 由调用方填充
        descriptionFallback: '来 EUFrame NEXT 论坛参与这个话题的讨论，与小马同好交流你的看法。'
      }
    },
    video: {
      index: {
        title: '视频',
        description: '光影与旋律的狂欢节，汇集小马同人动画、音乐 PMV、剧情解析与精准踩点混剪。从技术力爆表的短片到震撼人心的 20% cooler 时刻，每一帧都是 Brony 创作者的心血结晶。'
      },
      detail: {
        // ${title} 由调用方填充
        descriptionFallback: '在 EUFrame NEXT 观看这部小马同人视频，加入全球 Brony 社区分享你的发现与感受。'
      }
    },
    gallery: {
      title: '图库',
      description: '小马利亚的视觉万花筒，汇聚全球画师用爱与色彩构筑的梦想。从 Mane 6 友谊的温馨瞬间，到史诗般的对抗场面，再到 OC 原创角色的无限可能——每一幅画作都是通往平行小马宇宙的窗。'
    },
    music: {
      title: '音乐',
      description: '友谊是宇宙间最和谐的乐章。本区收录粉丝原创小马同人音乐——重塑原作的电子 Remix、为角色与剧情量身打造的交响史诗、触动灵魂的原创旋律。戴上耳机，让爱与和谐陪伴每一刻。'
    },
    musicPopular: {
      title: '热门音乐',
      description: '浏览社区近期最受关注的小马同人音乐与热门作品。'
    },
    musicLatest: {
      title: '最新音乐',
      description: '发现社区刚刚发布的小马同人音乐、新曲与新作。'
    },
    games: {
      title: '游戏',
      description: '亲蹄踏上小马利亚的土地。这里汇集全球 Brony 开发者打造的同人游戏，让想象力获得互动的新形态，让你化身主角亲历那些心驰神往的冒险。你的传奇，由你亲自谱写。'
    },
    literature: {
      title: '文学',
      description: '当动画的帷幕落下，故事仍在继续。这里收录粉丝原创小马同人文学——从中心城的宫廷秘闻，到无尽森林的未知探险，从日常的细腻瞬间，到扭转乾坤的英雄史诗。准备好开始一场文字冒险。'
    },
    community: {
      title: '社区讨论',
      description: '思想与灵魂在这里碰撞。从动画剧情考据，到同人创作分享，再到剧场版与新季的最新讨论——加入全球 Brony 一起聊聊小马利亚的过去、现在与未来。'
    },
    market: {
      title: '周边商城',
      searchTitle: '“{keyword}” 的商品搜索结果',
      description: '把小马利亚带回家。这里精选来自官方与同人创作者的周边好物——徽章、模型、画册、衣物与限定联名。让你对小马的爱从屏幕延伸到日常。'
    },
    user: {
      // 用户主页：'${nickname} - EUFrame NEXT'，nickname 由调用方填充
      descriptionWithBio: '{nickname}：{bio}',
      descriptionFallback: '{nickname} 在 EUFrame NEXT 的个人主页，查看 TA 投稿的同人作品、动态与收藏。'
    },
    account: {
      // hub 路径 /account 的 title；内层子页有自己的 title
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
