<script setup lang="ts">
/**
 * 账号中心统计入口，汇总作品、动态、收藏、获赞和粉丝。
 *
 * 收藏数量复用统一汇总规则，可导航指标链接到个人主页的对应栏目。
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
 * 生成个人主页对应栏目路由；默认作品栏目省略查询参数，资料未就绪或无对应栏目时返回 `null`。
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
    // contentCount 由服务端汇总全品类已发布作品总数，避免前端硬编码品类求和
    { key: 'articles',  labelKey: 'account.stats.articles',  value: p?.contentCount ?? 0,   tab: 'works' },
    { key: 'posts',     labelKey: 'account.stats.posts',     value: p?.postCount ?? 0,      tab: 'posts' },
    { key: 'favorites', labelKey: 'account.stats.favorites', value: totalFavoriteCount(p),  tab: 'favorites' },
    // 累计获赞无独立列表视图，保持只读统计态
    { key: 'likes',     labelKey: 'account.stats.likes',     value: p?.likeCount ?? 0 },
    { key: 'followers', labelKey: 'account.stats.followers', value: p?.followerCount ?? 0,  tab: 'followers' }
  ]
}
</script>

<template>
  <article
    data-testid="account-stats"
    class="ef-account-panel px-4 py-4"
  >
    <div class="grid grid-cols-5">
      <!-- 显式使用 <NuxtLink> 与 <div> 分支，确保 Nuxt 编译期自动导入正确识别路由组件（参见 tests/unit/dynamic-component-contract.test.ts）。 -->
      <template v-for="cell in stats" :key="cell.key">
        <NuxtLink
          v-if="cell.to"
          :to="cell.to"
          :data-testid="`account-stat-${cell.key}`"
          class="flex min-w-0 flex-col items-center rounded-xl py-1 transition hover:bg-[var(--ef-content-card-surface)]"
        >
          <span class="text-base font-black tabular-nums text-[var(--md-sys-color-on-surface)]">{{ cell.value }}</span>
          <span class="mt-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t(cell.labelKey) }}</span>
        </NuxtLink>
        <div
          v-else
          :data-testid="`account-stat-${cell.key}`"
          class="flex min-w-0 flex-col items-center rounded-xl py-1"
        >
          <span class="text-base font-black tabular-nums text-[var(--md-sys-color-on-surface)]">{{ cell.value }}</span>
          <span class="mt-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t(cell.labelKey) }}</span>
        </div>
      </template>
    </div>
  </article>
</template>
