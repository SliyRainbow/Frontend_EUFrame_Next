<script setup lang="ts">
/**
 * 不想看的内容（推荐设置的内页）：屏蔽的标签、创作者，标过不感兴趣的作品，每一项都能恢复。
 *
 * 从推荐设置进来；首页卡片上点了「不感兴趣」之后的「管理」也直达这里。
 * 数据是私人的，只在浏览器里取。
 */
import { onMounted } from 'vue'
import { definePageMeta, useI18n } from '#imports'
import AccountSubpageHeader from '../../../components/account/AccountSubpageHeader.vue'
import NotInterestedLists from '../../../components/recommendation/NotInterestedLists.vue'
import { useNotInterestedLists } from '../../../composables/recommendation/useNotInterestedLists'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useSeo } from '../../../composables/ui/useSeo'

definePageMeta({ middleware: 'auth' })

const { t } = useI18n()
const feedback = useFeedback()
const lists = useNotInterestedLists()

async function restoreAllArticles() {
  const restored = await lists.restoreAllArticles()
  if (restored !== null) feedback.success({ title: t('recommendation.muted.restoredAll', { count: restored }) })
}

onMounted(() => {
  void lists.loadAll()
})

useSeo({
  title: () => t('recommendation.muted.title'),
  description: () => t('recommendation.muted.hint'),
  robots: 'noindex,nofollow'
})
</script>

<template>
  <section data-testid="account-not-interested-page" class="ef-account-panel space-y-5 p-5 sm:p-6">
    <AccountSubpageHeader
      back-to="/account/recommendation"
      :back-label="t('recommendation.settings.back')"
      :title="t('recommendation.muted.title')"
      :description="t('recommendation.muted.hint')"
    />

    <NotInterestedLists
      class="ef-account-subcard px-4 py-4 sm:px-5"
      :tags="lists.tags.value"
      :authors="lists.authors.value"
      :articles="lists.articles.value"
      :tags-error="lists.tagsError.value"
      :tags-pending="lists.tagsPending.value"
      :authors-error="lists.authorsError.value"
      :authors-pending="lists.authorsPending.value"
      :articles-error="lists.articlesError.value"
      :articles-pending="lists.articlesPending.value"
      :is-restoring="lists.isRestoring"
      :restoring-all="lists.restoringAll.value"
      @restore="lists.restore"
      @restore-all="restoreAllArticles"
      @page="lists.loadArticles"
      @retry-tags="lists.loadTags"
      @retry-authors="lists.loadAuthors"
      @retry-articles="lists.retryArticles"
    />
  </section>
</template>
