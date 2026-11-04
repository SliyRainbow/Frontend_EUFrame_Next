/**
 * 用户自己做的主题：编辑器（配色、背景、文字与形状、侧栏与顶栏、首页）、用户中心的「主题」页与预设。
 */
export default {
  theme: {
    editor: {
      title: '自定义主题',
      subtitle: '只改变你自己看到的样子，改动实时生效，保存后在所有设备上都用它',
      close: '关闭主题编辑器',
      peek: '看看效果（暂时收起编辑器）',
      resume: '继续编辑主题',
      presets: '从一套预设开始（只换外观，不动你排好的布局）',
      sections: '主题的各个部分',
      tabs: {
        palette: '配色',
        background: '背景',
        typography: '文字',
        layout: '侧栏与顶栏',
        home: '首页'
      },
      moveUp: '把「{name}」往前挪',
      moveDown: '把「{name}」往后挪',
      show: '显示「{name}」',
      reset: '恢复默认',
      resetTitle: '恢复站点默认的样子？',
      resetMessage: '配色、背景、文字与布局都会回到站点默认。要保存之后才生效，在那之前还可以放弃。',
      discard: '放弃修改',
      save: '保存并使用',
      saving: '保存中…',
      saved: '主题已保存',
      keepEditing: '继续编辑',
      unsavedTitle: '还没保存',
      unsavedMessage: '这次的修改还没保存。放弃的话，页面会回到原来的样子。',
      fixShortcuts: '有快捷入口的名字或地址没填对，改好之后再保存'
    },
    presets: {
      site: '站点默认',
      bamboo: '青竹',
      sakura: '樱粉',
      ocean: '海盐',
      sunset: '落日',
      starry: '星夜',
      paper: '书卷'
    },
    palette: {
      seeds: '主色',
      site: '站点默认配色',
      siteHint: '正在用站点默认配色。选一个颜色，整套配色会由它推出来。',
      primary: '主色',
      more: '更多颜色与对比度',
      moreHint: '不选就由主色推出来。不论选什么颜色，字和底色的对比度都与站点默认一样。',
      secondary: '辅助色',
      tertiary: '点缀色',
      neutral: '底色倾向',
      auto: '自动',
      contrast: '对比度',
      contrasts: {
        STANDARD: '标准',
        MEDIUM: '较高',
        HIGH: '最高'
      },
      modes: {
        light: '浅色',
        dark: '深色'
      }
    },
    background: {
      style: '背景',
      styles: {
        PLAIN: '纯色',
        GRADIENT: '渐变',
        PATTERN: '图案',
        IMAGE: '图片'
      },
      gradientFrom: '起始颜色',
      gradientTo: '结束颜色',
      gradientAngle: '渐变方向',
      patterns: {
        DOTS: '圆点',
        GRID: '方格',
        DIAGONAL: '斜纹',
        WAVES: '波浪',
        HEXAGONS: '六边形',
        STARS: '星星',
        HEARTS: '爱心',
        CLOUDS: '云朵'
      },
      uploadImage: '上传背景图片',
      replaceImage: '换一张',
      uploading: '上传中…',
      uploadFailed: '图片上传失败',
      imageRejected: '这张图片的地址不能用作背景，请换一张',
      fit: '图片怎么铺',
      fits: {
        COVER: '铺满',
        CONTAIN: '完整显示',
        TILE: '平铺'
      },
      position: '图片位置',
      positions: {
        TOP: '靠上',
        CENTER: '居中',
        BOTTOM: '靠下'
      },
      showThrough: '背景透出程度',
      blur: '背景虚化',
      legibilityHint: '卡片始终是实底，透出程度有上限，页面上的字不会看不清。'
    },
    typography: {
      font: '字体',
      fonts: {
        DEFAULT: '站点默认',
        SYSTEM: '系统字体',
        SERIF: '宋体',
        KAI: '楷体',
        ROUNDED: '圆体',
        MONO: '等宽'
      },
      sample: '友谊就是魔法',
      fontHint: '只用你电脑上已经装着的字体，不下载任何字体文件；没装的会用相近的字体代替。',
      scale: '界面大小',
      cornersLabel: '圆角',
      corners: {
        SQUARE: '直角',
        SMALL: '小',
        MEDIUM: '标准',
        LARGE: '大'
      }
    },
    sidebar: {
      entries: '侧栏入口（先后与显示）',
      collapsed: '进站时收起侧栏',
      shortcuts: '我的快捷入口',
      shortcutsHint: '把常去的页面放进侧栏，最多 {max} 个。只能是本站的页面，先打开那一页再点「把当前页面加进来」最省事。',
      shortcutsGroup: '我的快捷入口',
      shortcutLabel: '名字',
      shortcutPath: '页面地址（以 / 开头）',
      shortcutIcon: '图标',
      labelProblem: '名字不能为空，最多 {max} 个字',
      pathProblem: '只能是本站的页面地址，以 / 开头',
      removeShortcut: '删掉这个快捷入口',
      addCurrentPage: '把当前页面加进来',
      addShortcut: '手动添加',
      newShortcut: '快捷入口',
      icons: {
        link: '链接',
        star: '星标',
        heart: '爱心',
        bookmark: '书签',
        flame: '火焰',
        sparkles: '闪光',
        music: '音乐',
        video: '视频',
        image: '图片',
        book: '书',
        game: '游戏',
        chat: '讨论',
        users: '用户',
        search: '搜索'
      }
    },
    topbar: {
      title: '顶栏按钮',
      actions: {
        checkIn: '签到',
        cart: '购物车',
        notifications: '消息通知',
        upload: '投稿'
      }
    },
    home: {
      hero: '顶部横幅',
      displays: {
        STANDARD: '标准',
        COMPACT: '矮一些',
        HIDDEN: '不显示'
      },
      heroImage: '换横幅图片',
      heroDefaultImage: '用回默认图片',
      heroTitle: '横幅标题',
      heroSubtitle: '横幅副标题',
      feeds: '信息流频道（先后与显示）',
      initialFeed: '进首页先看',
      columns: '宽屏上每行最多几列（窄了自动少排）',
      columnsOption: '{count} 列',
      visit: '去首页看看效果'
    },
    summary: {
      background: '背景',
      font: '字体',
      corners: '圆角',
      scale: '界面大小',
      layout: '布局',
      layoutDefault: '与站点默认相同',
      sidebarArranged: '侧栏重排（藏起 {hidden} 个入口）',
      shortcuts: '{count} 个快捷入口',
      topbarHidden: '顶栏藏起 {count} 个按钮',
      heroChanged: '换了首页横幅',
      feedsArranged: '首页频道重排',
      columns: '每行最多 {count} 列'
    },
    page: {
      title: '我的主题',
      description: '做一个只给自己看的整站外观：配色、字体、背景，以及侧栏、顶栏和首页怎么排。保存后在你登录的每台设备上都用它；别人看你的主页，仍是站点默认的样子。',
      loadFailed: '主题加载失败',
      empty: '还没有自己的主题，现在用的是站点默认的样子。',
      create: '开始制作',
      edit: '编辑主题',
      inUse: '使用中',
      pausedState: '已暂停',
      pausedHint: '设置都还在，整站暂时是站点默认的样子。',
      pause: '暂停使用',
      resume: '继续使用',
      paused: '已暂停使用主题',
      resumed: '已重新使用主题',
      export: '导出为文件',
      import: '从文件导入',
      imported: '已导入到编辑器，确认无误后保存才会生效',
      importInvalid: '这不是一个能用的主题文件',
      remove: '删除主题',
      removeTitle: '删除你的主题？',
      removeMessage: '删除之后回到站点默认的样子，设置不会保留。需要的话可以先导出成文件。',
      removed: '主题已删除',
      safetyTitle: '主题能改什么',
      safety: '主题只由选项组成：颜色、本机字体、你上传的图片、站内的页面地址，以及入口的先后和显隐。它写不进任何代码；导入的文件同样逐项检查，认不出的设置一律不用。'
    }
  }
}
