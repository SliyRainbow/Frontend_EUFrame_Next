<script setup lang="ts">
/**
 * 账户中心 hero 卡下方的统计行。
 *
 * 五项一行：文章 / 动态 / 收藏 / 获赞 / 粉丝。
 *
 * 作品不按分区拆开——视频、图集、音乐、游戏、文学各占一格，对绝大多数用户来说
 * 就是四个 0 挤在一起，既占地方又没信息量。分区细分留给创作者中心，
 * 那里才是按分区做事的地方。
 *
 * 收藏是三种收藏的总和（作品 + 帖子 + 商品），口径由
 * [totalFavoriteCount](../../features/user/api/profile.ts) 唯一定义。
 *
 * 除获赞外每格都链到个人主页的对应栏目（?tab=）——这几个数字读完总要问
 * "那我在哪看"，答案就是主页那几个栏目，不必再造一套列表页。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import { totalFavoriteCount, type UserProfileVO } from '../../features/user/api/profile'
import type { UserContentTabKey } from '../../composables/user/useUserContent'

const props = defineProps<{
  profile: UserProfileVO | null
}>()

const { t } = useI18n()

interface StatCell {
  key: string
  labelKey: string
  value: number
  /** 个人主页上对应的 tab；获赞没有对应栏目，留空则这格不可点 */
  tab?: UserContentTabKey
}

/**
 * 跳个人主页对应栏目。作品是主页默认栏目，不带 ?tab= 保持地址干净。
 * profile 还没到时返回 null，这一格就渲染成静态文本而不是 /user/undefined 死链。
 */
function cellTo(cell: StatCell, profile: UserProfileVO | null): string | null {
  const id = profile?.id
  if (!id || !cell.tab) return null
  const path = `/user/${encodeURIComponent(String(id))}`
  return cell.tab === 'works' ? path : `${path}?tab=${cell.tab}`
}

const stats = computed(() => {
  const p = props.profile
  return cells(p).map(cell => ({ ...cell, to: cellTo(cell, p) }))
})

function cells(p: UserProfileVO | null): StatCell[] {
  return [
    // contentCount 由后端算好（= 视频+音乐+图集+游戏+文学），前端不再自己相加：
    // 后端加一种作品类型时，这里不该需要跟着改。
    { key: 'articles',  labelKey: 'account.stats.articles',  value: p?.contentCount ?? 0,   tab: 'works' },
    { key: 'posts',     labelKey: 'account.stats.posts',     value: p?.postCount ?? 0,      tab: 'posts' },
    { key: 'favorites', labelKey: 'account.stats.favorites', value: totalFavoriteCount(p),  tab: 'favorites' },
    // 获赞是个累计指标，不是一份可以翻的列表，个人主页上没有对应栏目——
    // 与其硬塞一个近似的去处，不如让它保持不可点。
    { key: 'likes',     labelKey: 'account.stats.likes',     value: p?.likeCount ?? 0 },
    { key: 'followers', labelKey: 'account.stats.followers', value: p?.followerCount ?? 0,  tab: 'followers' }
  ]
}
</script>

<template>
  <article
    data-testid="account-stats"
    class="rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white px-4 py-4 dark:border-slate-800 dark:bg-slate-900"
  >
    <!-- 五项一行：等宽 grid，不用管换行对齐的问题 -->
    <div class="grid grid-cols-5">
      <!--
        写成 <NuxtLink> / <div> 两个真实标签，而不是
        `<component :is="cell.to ? 'NuxtLink' : 'div'">`：本应用没有全局注册组件，
        NuxtLink 靠模板转换逐文件自动导入，转换器只认标签写法、看不懂表达式里的字符串，
        解析不到就静默渲染成没有 href 的 <NuxtLink> 元素——有文字、点不动。
        （传组件本身也行，但 `import ... from '#components'` 在 SFC 里过不了本项目的
        typecheck，见 tests/unit/dynamic-component-contract.test.ts 的说明。）
        代价是两个分支各写一遍内容，这里就两个 span。
      -->
      <template v-for="cell in stats" :key="cell.key">
        <!-- 能点的格子是真 <a>：可中键新开、可复制地址 -->
        <NuxtLink
          v-if="cell.to"
          :to="cell.to"
          :data-testid="`account-stat-${cell.key}`"
          class="flex min-w-0 flex-col items-center rounded-lg py-1 transition hover:bg-slate-50 dark:hover:bg-slate-800/60"
        >
          <!-- tabular-nums：数字等宽，五格基线才不会因为 1 比 0 窄而参差 -->
          <span class="text-base font-black tabular-nums text-slate-900 dark:text-slate-100">{{ cell.value }}</span>
          <span class="mt-0.5 text-xs text-slate-400">{{ t(cell.labelKey) }}</span>
        </NuxtLink>
        <!-- 没有去处的（获赞，以及 profile 还没到的时候）保持静态：看着能点却没反应更糟 -->
        <div
          v-else
          :data-testid="`account-stat-${cell.key}`"
          class="flex min-w-0 flex-col items-center rounded-lg py-1"
        >
          <span class="text-base font-black tabular-nums text-slate-900 dark:text-slate-100">{{ cell.value }}</span>
          <span class="mt-0.5 text-xs text-slate-400">{{ t(cell.labelKey) }}</span>
        </div>
      </template>
    </div>
  </article>
</template>
