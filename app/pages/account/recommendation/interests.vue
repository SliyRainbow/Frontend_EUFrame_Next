<script setup lang="ts">
/**
 * 兴趣标签（推荐设置的内页）：推荐参考的兴趣，分两组——他自己选的，和从他的浏览、点赞、收藏里推断的。
 *
 * 两组的 × 意思不一样：「你选的」里去掉只是不再算他选过，行为上也喜欢的会回到推断的那组；
 * 推断的那组去掉是屏蔽这个标签，带它的作品往后排，到「不想看的内容」里能恢复
 * （《互联网信息服务算法推荐管理规定》第十七条：提供选择、删除用户标签的功能）。
 * 可选的兴趣可能有几十个，挑选放在弹窗里，这一页只列出起作用的那些。
 *
 * 两份数据都是私人的，只在浏览器里取。
 */
import { computed, onMounted, ref } from 'vue'
import { definePageMeta, useI18n } from '#imports'
import AccountSubpageHeader from '../../../components/account/AccountSubpageHeader.vue'
import InterestSelectionDialog from '../../../components/recommendation/InterestSelectionDialog.vue'
import RemovableTagChips from '../../../components/recommendation/RemovableTagChips.vue'
import LoadErrorState from '../../../components/ui/LoadErrorState.vue'
import { useInterestProfile } from '../../../composables/recommendation/useInterestProfile'
import { useInterests } from '../../../composables/recommendation/useInterests'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useSeo } from '../../../composables/ui/useSeo'
import type { ContentTagRef } from '../../../features/content/model/tag'
import { resolveErrorMessage } from '../../../utils/errorMessage'

definePageMeta({ middleware: 'auth' })

const { t } = useI18n()
const feedback = useFeedback()
const interests = useInterests()
const profile = useInterestProfile()
const choosing = ref(false)

/** 推断出来、他没选的；选过的在「你选的」一组，不重复列 */
const inferred = computed(() => profile.profile.value?.tags.filter(tag => !tag.declared) ?? [])

async function removeDeclared(tag: ContentTagRef) {
  if (await interests.remove(tag.id)) void profile.load()
}

async function muteInferred(tag: ContentTagRef) {
  if (await profile.removeTag(tag)) feedback.success({ title: t('recommendation.interests.muted', { name: tag.name }) })
}

async function saveSelection(tagIds: string[]) {
  if (!(await interests.save(tagIds))) return
  choosing.value = false
  void profile.load()
}

onMounted(() => {
  void interests.load()
  void profile.load()
})

useSeo({
  title: () => t('recommendation.interests.title'),
  description: () => t('recommendation.interests.description'),
  robots: 'noindex,nofollow'
})
</script>

<template>
  <section data-testid="account-interests-page" class="ef-account-panel space-y-5 p-5 sm:p-6">
    <AccountSubpageHeader
      back-to="/account/recommendation"
      :back-label="t('recommendation.settings.back')"
      :title="t('recommendation.interests.title')"
      :description="t('recommendation.interests.description')"
    />

    <section
      data-testid="account-interests-declared"
      class="ef-account-subcard px-4 py-4 sm:px-5"
    >
      <div class="flex items-center justify-between gap-3">
        <h2 class="text-base font-semibold text-[var(--md-sys-color-on-surface)]">
          {{ t('recommendation.interests.declared') }}
        </h2>
        <md-text-button
          data-testid="account-interests-choose"
          :disabled="!interests.overview.value?.options.length || interests.saving.value || undefined"
          @click="choosing = true"
        >
          {{ t('recommendation.interests.choose') }}
        </md-text-button>
      </div>
      <LoadErrorState
        v-if="interests.error.value !== null"
        compact
        class="mt-3"
        data-testid="account-interests-declared-error"
        retry-test-id="account-interests-declared-retry"
        :pending="interests.pending.value"
        :message="resolveErrorMessage(interests.error.value, t, 'recommendation.interests.loadFailed')"
        @retry="interests.load()"
      />
      <div v-if="!interests.overview.value && interests.error.value === null" class="ef-shimmer mt-3 h-8 w-2/3 rounded-full" aria-hidden="true" />
      <p
        v-else-if="interests.overview.value && interests.overview.value.declared.length === 0"
        class="mt-2 text-sm text-[var(--md-sys-color-on-surface-variant)]"
      >
        {{ t(interests.overview.value.options.length ? 'recommendation.interests.declaredEmpty' : 'recommendation.interests.noOptions') }}
      </p>
      <RemovableTagChips
        v-else-if="interests.overview.value"
        class="mt-3"
        test-id="declared-interest"
        :tags="interests.overview.value.declared"
        :label="t('recommendation.interests.declared')"
        remove-label-key="recommendation.interests.removeDeclared"
        :disabled="interests.saving.value"
        @remove="removeDeclared"
      />
    </section>

    <section
      data-testid="account-interests-inferred"
      class="ef-account-subcard px-4 py-4 sm:px-5"
    >
      <h2 class="text-base font-semibold text-[var(--md-sys-color-on-surface)]">
        {{ t('recommendation.interests.inferred') }}
      </h2>
      <p class="mt-1 text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('recommendation.interests.inferredHint') }}
      </p>
      <LoadErrorState
        v-if="profile.error.value !== null"
        compact
        class="mt-3"
        data-testid="account-interests-inferred-error"
        retry-test-id="account-interests-inferred-retry"
        :pending="profile.pending.value"
        :message="resolveErrorMessage(profile.error.value, t, 'recommendation.interests.profileLoadFailed')"
        @retry="profile.load()"
      />
      <div v-if="!profile.profile.value && profile.error.value === null" class="ef-shimmer mt-3 h-8 w-3/4 rounded-full" aria-hidden="true" />
      <p
        v-else-if="profile.profile.value && !profile.profile.value.personalized"
        data-testid="account-interests-off"
        class="mt-3 text-sm text-[var(--md-sys-color-on-surface-variant)]"
      >
        {{ t('recommendation.interests.inferredOff') }}
      </p>
      <p v-else-if="profile.profile.value && inferred.length === 0" class="mt-3 text-sm text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('recommendation.interests.inferredEmpty') }}
      </p>
      <RemovableTagChips
        v-else-if="profile.profile.value"
        class="mt-3"
        test-id="inferred-interest"
        :tags="inferred"
        :label="t('recommendation.interests.inferred')"
        remove-label-key="recommendation.interests.removeInferred"
        :pending="profile.removing.value"
        @remove="muteInferred"
      />
    </section>

    <InterestSelectionDialog
      v-if="interests.overview.value"
      :open="choosing"
      :overview="interests.overview.value"
      :saving="interests.saving.value"
      @close="choosing = false"
      @save="saveSelection"
    />
  </section>
</template>
