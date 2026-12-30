/**
 * 推荐的用户侧文案：首页的兴趣引导、「不感兴趣」与推荐理由，推荐设置页及其两个内页（兴趣标签、不想看的内容），
 * 以及浏览历史页、推荐设置页各自的那个隐私开关。浏览历史本身的文案在 account.history。
 */
export default {
  recommendation: {
    settings: {
      title: '推荐设置',
      description: '推荐会参考你的浏览、点赞、评论、收藏、关注，以及你选的兴趣。',
      back: '返回推荐设置',
      howItWorks: '推荐是怎么来的',
      basis: '依据：你近期在详情页看了 5 秒以上的作品，你的点赞、评论、收藏，关注的创作者，以及你选的兴趣。越近的行为分量越重。',
      method: '方法：从这些行为中找出你偏爱的标签和创作者，再找与你喜欢的作品相似的、同一系列的作品，和近期热门、新发布的作品一起排序。同一位创作者、同一类作品不会扎堆出现，也会留出位置给你还没接触过的内容。每张推荐卡片上方写着推荐它的主要原因。',
      boundary: '边界：只推荐你当前内容分级下能看的作品。浏览历史只有你自己能看到，180 天后自动删除。',
      interestsHint: '推荐参考的兴趣：可以自己挑几个，也可以去掉不想要的',
      notInterestedHint: '说过不感兴趣的作品、创作者和标签，可以随时恢复'
    },
    privacy: {
      personalized: '个性化推荐',
      personalizedHint: '根据你的浏览、点赞、评论、收藏和关注推荐作品。关闭后，首页和分区的「推荐」使用公开内容轮换，不再使用你的个人数据。',
      history: '记录浏览历史',
      historyHint: '关闭后不再记录新的浏览；已有的记录会保留，可以逐条删除或全部清空。',
      loadFailed: '隐私设置加载失败，请重试'
    },
    onboarding: {
      title: '选几个你感兴趣的',
      hint: '推荐会优先给你看这些内容，之后可以在推荐设置里随时修改。',
      skip: '跳过',
      done: '完成'
    },
    interests: {
      title: '兴趣标签',
      description: '推荐会参考这些兴趣。去掉一个，就不再按它给你推荐。',
      declared: '你选的',
      declaredEmpty: '还没有选，挑几个喜欢的吧。',
      noOptions: '暂时没有可选的兴趣。',
      removeDeclared: '从你选的兴趣里去掉「{name}」',
      choose: '选择兴趣',
      chooseHint: '最多选 {max} 个，选上的会直接成为推荐依据。',
      pickerLabel: '可选的兴趣',
      selected: '已选 {count} 个',
      full: '最多选 {max} 个',
      inferred: '根据你的浏览推断',
      inferredHint: '从你的浏览、点赞、收藏里推断，按分量从高到低排列。去掉的会放进「不想看的内容」，在那里可以恢复。',
      inferredOff: '已关闭个性化推荐，不再推断你的兴趣。',
      inferredEmpty: '还没有足够的记录来推断你的兴趣，多看看、点赞或收藏喜欢的作品吧。',
      removeInferred: '不再按「{name}」推荐',
      muted: '已去掉「{name}」，可以在「不想看的内容」里恢复',
      loadFailed: '兴趣标签加载失败，请重试',
      profileLoadFailed: '推断兴趣加载失败，请重试'
    },
    muted: {
      title: '不想看的内容',
      hint: '不感兴趣的作品和作者会从首页、分区及详情页的推荐中排除；标签反馈会降低相关内容的推荐权重。最新、热门、搜索和关注动态保留原有排序。',
      tags: '标签（{count}）',
      tagsHint: '点标签上的 × 即恢复推荐。',
      authors: '创作者（{count}）',
      articles: '作品（{count}）',
      articlesHint: '只保留最近 2000 部，更早的会自动恢复。',
      none: '没有',
      restore: '恢复',
      restoreNamed: '恢复「{name}」',
      restoreAll: '全部恢复',
      restoredAll: '已恢复 {count} 部作品',
      pagination: '作品翻页',
      previous: '上一页',
      next: '下一页',
      pageOf: '第 {page} / {total} 页',
      loadFailed: '屏蔽列表加载失败，请重试'
    },
    /** 推荐卡片上方的一行：{subject} 是标签名或他看过的那部作品；看不到了就用 …Generic */
    reason: {
      following: '你关注的创作者',
      interest: '因为你喜欢「{subject}」',
      interestGeneric: '符合你的兴趣',
      similar: '看过《{subject}》的人也在看',
      similarGeneric: '喜欢相似作品的人也在看',
      title: '因为你看过《{subject}》',
      titleGeneric: '和你看过的作品相关',
      trending: '近期热门',
      fresh: '新发布',
      discovery: '发现更多作品'
    },
    notInterested: {
      menu: '不感兴趣',
      article: '不感兴趣',
      author: '不想看：{name}',
      tag: '不想看「{name}」',
      loading: '正在加载更多选项…',
      undo: '撤销',
      manage: '管理',
      dismissed: {
        article: '将不再为你推荐这部作品',
        author: '将不再推荐 {name} 的作品',
        tag: '将减少「{name}」相关的推荐'
      }
    }
  }
}
