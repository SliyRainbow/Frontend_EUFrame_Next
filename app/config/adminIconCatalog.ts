/**
 * 管理后台通用可视化图标目录：
 * 按六大业务语义分组精选 72 个已在 `@iconify-json/lucide` 静态集内置的线性图标，
 * 供「作品分类」与「论坛版块」在后台弹窗内可视化点选与中英文关键词即时检索，零额外运行时图标包体积。
 */
export type AdminIconCategoryKey
  = | 'media'
    | 'creative'
    | 'reading'
    | 'gamingTech'
    | 'community'
    | 'badges'

export interface AdminIconEntry {
  /** Iconify 图标名（如 `i-lucide-film`） */
  name: string
  category: AdminIconCategoryKey
  labelZh: string
  labelEn: string
  /** 额外检索同义词（中英文空格分隔） */
  keywords: string
}

export const ADMIN_ICON_CATEGORIES: readonly AdminIconCategoryKey[] = [
  'media',
  'creative',
  'reading',
  'gamingTech',
  'community',
  'badges'
]

export const ADMIN_ICON_CATALOG: readonly AdminIconEntry[] = [
  // 1. 影音与多媒体 (media)
  { name: 'i-lucide-video', category: 'media', labelZh: '视频摄像', labelEn: 'Video', keywords: '动画 短片 录像 clip movie' },
  { name: 'i-lucide-film', category: 'media', labelZh: '胶片剧集', labelEn: 'Film', keywords: '电影 剧场 正剧 cinema animation' },
  { name: 'i-lucide-clapperboard', category: 'media', labelZh: '场记板', labelEn: 'Clapperboard', keywords: '导演 剪辑 制作 mv pmv' },
  { name: 'i-lucide-tv', category: 'media', labelZh: '电视番剧', labelEn: 'TV Show', keywords: '直播 番剧 频道 broadcast episode' },
  { name: 'i-lucide-camera', category: 'media', labelZh: '摄影相机', labelEn: 'Camera', keywords: '拍照 实拍 photo snapshot' },
  { name: 'i-lucide-music', category: 'media', labelZh: '音乐音符', labelEn: 'Music', keywords: '歌曲 曲目 单曲 song audio' },
  { name: 'i-lucide-headphones', category: 'media', labelZh: '耳机聆听', labelEn: 'Headphones', keywords: '电台 有声 听书 podcast listen' },
  { name: 'i-lucide-mic', category: 'media', labelZh: '麦克风翻唱', labelEn: 'Microphone', keywords: '配音 翻唱 人声 vocal dubbing' },
  { name: 'i-lucide-radio', category: 'media', labelZh: '广播电台', labelEn: 'Radio', keywords: '直播 频道 电波 live fm' },
  { name: 'i-lucide-disc-3', category: 'media', labelZh: '黑胶唱片', labelEn: 'Vinyl Disc', keywords: '专辑 混音 OST album remix' },
  { name: 'i-lucide-volume-2', category: 'media', labelZh: '音效声学', labelEn: 'Sound', keywords: '音效 采样 sfx speaker' },
  { name: 'i-lucide-airplay', category: 'media', labelZh: '投屏放映', labelEn: 'Screen Cast', keywords: '放映 展映 stream screen' },

  // 2. 绘画与图文 (creative)
  { name: 'i-lucide-image', category: 'creative', labelZh: '单幅插画', labelEn: 'Illustration', keywords: '图片 画作 立绘 art picture' },
  { name: 'i-lucide-images', category: 'creative', labelZh: '多图画集', labelEn: 'Gallery', keywords: '图集 连环画 漫画 album comics' },
  { name: 'i-lucide-palette', category: 'creative', labelZh: '调色画板', labelEn: 'Palette', keywords: '美术 配色 绘画 painting color' },
  { name: 'i-lucide-brush', category: 'creative', labelZh: '画笔涂鸦', labelEn: 'Brush', keywords: '手绘 厚涂 水彩 draw sketch' },
  { name: 'i-lucide-pen-tool', category: 'creative', labelZh: '矢量钢笔', labelEn: 'Vector Pen', keywords: '设计 矢量 线稿 vector design' },
  { name: 'i-lucide-pencil-ruler', category: 'creative', labelZh: '工艺设定', labelEn: 'Craft & Design', keywords: '周边 手工 设定集 craft blueprint' },
  { name: 'i-lucide-sparkles', category: 'creative', labelZh: '灵感闪光', labelEn: 'Sparkles', keywords: '精选 原创 魔法 magic oc' },
  { name: 'i-lucide-wand-sparkles', category: 'creative', labelZh: '魔法仙女棒', labelEn: 'Magic Wand', keywords: '特效 幻想 二创 fantasy effect' },
  { name: 'i-lucide-layers', category: 'creative', labelZh: '图层排版', labelEn: 'Layers', keywords: '素材 贴图 模板 asset template' },
  { name: 'i-lucide-shapes', category: 'creative', labelZh: '几何造型', labelEn: 'Shapes', keywords: '表情 徽章 像素 emoji pixel' },
  { name: 'i-lucide-frame', category: 'creative', labelZh: '画框装裱', labelEn: 'Frame', keywords: '壁纸 海报 展示 wallpaper poster' },
  { name: 'i-lucide-aperture', category: 'creative', labelZh: '镜头光圈', labelEn: 'Aperture', keywords: '视觉 摄影 后期 lens focus' },

  // 3. 文学与知识 (reading)
  { name: 'i-lucide-book-open', category: 'reading', labelZh: '展开书卷', labelEn: 'Open Book', keywords: '小说 文学 故事 novel story' },
  { name: 'i-lucide-book-open-text', category: 'reading', labelZh: '章节阅读', labelEn: 'Reading', keywords: '连载 正文 文档 chapter article' },
  { name: 'i-lucide-book-marked', category: 'reading', labelZh: '书签典藏', labelEn: 'Bookmarked Book', keywords: '设定 完结 经典 lore archive' },
  { name: 'i-lucide-library-big', category: 'reading', labelZh: '图书文库', labelEn: 'Library', keywords: '合集 书库 档案 anthology collection' },
  { name: 'i-lucide-feather', category: 'reading', labelZh: '羽毛笔', labelEn: 'Feather Quill', keywords: '诗歌 散文 随笔 poetry essay' },
  { name: 'i-lucide-scroll-text', category: 'reading', labelZh: '羊皮卷轴', labelEn: 'Scroll', keywords: '世界观 史诗 考据 history worldbuilding' },
  { name: 'i-lucide-newspaper', category: 'reading', labelZh: '资讯报刊', labelEn: 'News', keywords: '新闻 情报 期刊 press digest' },
  { name: 'i-lucide-file-text', category: 'reading', labelZh: '文稿专栏', labelEn: 'Document', keywords: '评测 杂谈 笔记 review note' },
  { name: 'i-lucide-quote', category: 'reading', labelZh: '书评金句', labelEn: 'Quote', keywords: '评论 摘录 读后感 critique' },
  { name: 'i-lucide-graduation-cap', category: 'reading', labelZh: '教程研习', labelEn: 'Tutorial', keywords: '科普 教程 指南 guide course' },
  { name: 'i-lucide-notebook-pen', category: 'reading', labelZh: '创作手记', labelEn: 'Notebook', keywords: '日记 草稿 企划 diary draft' },
  { name: 'i-lucide-languages', category: 'reading', labelZh: '译制汉化', labelEn: 'Translation', keywords: '翻译 字幕 外语 subtitle translate' },

  // 4. 游戏与科技 (gamingTech)
  { name: 'i-lucide-gamepad-2', category: 'gamingTech', labelZh: '游戏手柄', labelEn: 'Gamepad', keywords: '游戏 主机 街机 game console' },
  { name: 'i-lucide-joystick', category: 'gamingTech', labelZh: '街机摇杆', labelEn: 'Joystick', keywords: '休闲 复古 小游戏 arcade retro' },
  { name: 'i-lucide-swords', category: 'gamingTech', labelZh: '冒险对战', labelEn: 'Swords', keywords: '动作 格斗 RPG action battle' },
  { name: 'i-lucide-dice-5', category: 'gamingTech', labelZh: '桌游跑团', labelEn: 'Dice', keywords: '随机 桌游 策略 trpg boardgame' },
  { name: 'i-lucide-puzzle', category: 'gamingTech', labelZh: '解谜模组', labelEn: 'Puzzle & Mod', keywords: '益智 模组 插件 mod plugin' },
  { name: 'i-lucide-cpu', category: 'gamingTech', labelZh: '硬件芯片', labelEn: 'Hardware', keywords: '数码 科技 性能 tech pc' },
  { name: 'i-lucide-code-xml', category: 'gamingTech', labelZh: '代码开发', labelEn: 'Code', keywords: '编程 开源 脚本 dev programming' },
  { name: 'i-lucide-terminal', category: 'gamingTech', labelZh: '命令行', labelEn: 'Terminal', keywords: '工具 引擎 服务端 cli engine' },
  { name: 'i-lucide-bot', category: 'gamingTech', labelZh: '智能助手', labelEn: 'Bot', keywords: '机器人 自动化 AI assistant' },
  { name: 'i-lucide-rocket', category: 'gamingTech', labelZh: '探索启航', labelEn: 'Rocket', keywords: '发布 科幻 新作 launch scifi' },
  { name: 'i-lucide-globe', category: 'gamingTech', labelZh: '联机世界', labelEn: 'World', keywords: '沙盒 社区 国际服 online world' },
  { name: 'i-lucide-wrench', category: 'gamingTech', labelZh: '工坊工具', labelEn: 'Workshop', keywords: '维修 修改器 资源 tool utility' },

  // 5. 社区与交流 (community)
  { name: 'i-lucide-message-square', category: 'community', labelZh: '讨论气泡', labelEn: 'Discussion', keywords: '板块 帖子 闲聊 chat post' },
  { name: 'i-lucide-messages-square', category: 'community', labelZh: '多方会谈', labelEn: 'Forum Chat', keywords: '茶话会 综合 灌水 forum water' },
  { name: 'i-lucide-message-circle-heart', category: 'community', labelZh: '友善互动', labelEn: 'Friendly Chat', keywords: '安利 交友 扩列 welcome love' },
  { name: 'i-lucide-coffee', category: 'community', labelZh: '茶馆闲聊', labelEn: 'Lounge', keywords: '灌水 日常 休息 cafe chill' },
  { name: 'i-lucide-users', category: 'community', labelZh: '同好社群', labelEn: 'Community', keywords: '社团 聚会 马聚 group meetup' },
  { name: 'i-lucide-megaphone', category: 'community', labelZh: '站务公告', labelEn: 'Announcement', keywords: '通知 版规 官方 notice official' },
  { name: 'i-lucide-circle-question-mark', category: 'community', labelZh: '求助问答', labelEn: 'Q&A Help', keywords: '提问 反馈 答疑 question support' },
  { name: 'i-lucide-lightbulb', category: 'community', labelZh: '建议脑洞', labelEn: 'Ideas', keywords: '点子 反馈 灵感 idea suggestion' },
  { name: 'i-lucide-flame', category: 'community', labelZh: '热门话题', labelEn: 'Trending', keywords: '高能 焦点 热议 hot fire' },
  { name: 'i-lucide-compass', category: 'community', labelZh: '导航发现', labelEn: 'Explore', keywords: '新人 引导 索引 guide explore' },
  { name: 'i-lucide-calendar-heart', category: 'community', labelZh: '节庆活动', labelEn: 'Event', keywords: '展会 征集 庆典 festival contest' },
  { name: 'i-lucide-party-popper', category: 'community', labelZh: '庆典狂欢', labelEn: 'Celebration', keywords: '周年 获奖 欢迎 party congrats' },

  // 6. 荣誉与标识 (badges)
  { name: 'i-lucide-star', category: 'badges', labelZh: '星标推荐', labelEn: 'Star', keywords: '精选 收藏 好评 featured favorite' },
  { name: 'i-lucide-crown', category: 'badges', labelZh: '皇冠殿堂', labelEn: 'Crown', keywords: '名人堂 冠军 会员 vip hall' },
  { name: 'i-lucide-trophy', category: 'badges', labelZh: '赛事奖杯', labelEn: 'Trophy', keywords: '比赛 排行 优胜 contest rank' },
  { name: 'i-lucide-medal', category: 'badges', labelZh: '纪念勋章', labelEn: 'Medal', keywords: '荣誉 认证 成就 badge honor' },
  { name: 'i-lucide-shield-check', category: 'badges', labelZh: '安全守护', labelEn: 'Shield', keywords: '版务 审核 规则 moderation safe' },
  { name: 'i-lucide-gem', category: 'badges', labelZh: '精品宝石', labelEn: 'Gem', keywords: '宝藏 稀有 赞助 treasure premium' },
  { name: 'i-lucide-zap', category: 'badges', labelZh: '速报闪电', labelEn: 'Flash', keywords: '快讯 速递 挑战 quick speed' },
  { name: 'i-lucide-heart', category: 'badges', labelZh: '喜爱同人', labelEn: 'Heart', keywords: '公益 应援 情感 fan love' },
  { name: 'i-lucide-sun', category: 'badges', labelZh: '暖阳日常', labelEn: 'Sun', keywords: '清晨 治愈 阳光 warm daily' },
  { name: 'i-lucide-moon-star', category: 'badges', labelZh: '夜话星空', labelEn: 'Night Sky', keywords: '深夜 梦境 露娜 night dream' },
  { name: 'i-lucide-tag', category: 'badges', labelZh: '分类标签', labelEn: 'Tag', keywords: '交易 周边 跳蚤 market tag' },
  { name: 'i-lucide-bookmark', category: 'badges', labelZh: '专题索引', labelEn: 'Bookmark', keywords: '归档 置顶 目录 index pin' }
]
