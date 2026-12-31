<script setup lang="ts">
/**
 * 首页「推荐」顶上的兴趣引导：还没答过、后台配了选项、开着个性化推荐的人才看得到（由服务端判定）。
 *
 * 选几个点「完成」就按这些兴趣重排推荐；「跳过」以后不再问，在推荐设置的「兴趣标签」里随时能改。
 * 外观同站内内容卡片（卡片底色、大圆角、无阴影），不做全屏弹层：第一次来的人先看到的仍是推荐本身。
 * 私人数据只在浏览器里取，挂载后才出现。
 */
import { computed, onMounted } from 'vue'
import { useI18n } from '#imports'
import InterestPicker from './InterestPicker.vue'
import { useInterests } from '../../composables/recommendation/useInterests'
import { useInterestSelection } from '../../composables/recommendation/useInterestSelection'
import { MAX_DECLARED_INTERESTS } from '../../features/recommendation/model/recommendation'

const emit = defineEmits<{
  /** 选好了兴趣：调用方重取推荐 */
  completed: []
}>()

const { t } = useI18n()
const interests = useInterests()
/** 引导里是先选好再一起提交，不是点一个存一个 */
const { selected, options, full, toggle } = useInterestSelection(interests.overview)

const visible = computed(() => interests.overview.value?.onboardingPending === true)

async function complete() {
  if (await interests.save(selected.value)) emit('completed')
}

onMounted(() => { void interests.load() })
</script>

<template>
  <Transition name="interest-onboarding">
    <section
      v-if="visible"
      data-testid="interest-onboarding"
      class="mt-6 rounded-[var(--md-sys-shape-extra-large)] bg-[var(--ef-content-card-surface)] px-4 py-4 sm:px-5"
    >
      <header class="flex items-start justify-between gap-3">
        <div class="min-w-0 space-y-1">
          <h2 class="flex items-center gap-2 text-base font-semibold text-[var(--md-sys-color-on-surface)]">
            <UIcon name="i-lucide-sparkles" class="size-4 text-orange-500" aria-hidden="true" />
            {{ t('recommendation.onboarding.title') }}
          </h2>
          <p class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('recommendation.onboarding.hint') }}
          </p>
        </div>
        <md-text-button
          data-testid="interest-onboarding-skip"
          :disabled="interests.saving.value || undefined"
          @click="interests.skipOnboarding()"
        >
          {{ t('recommendation.onboarding.skip') }}
        </md-text-button>
      </header>

      <InterestPicker
        class="mt-3"
        test-id="interest-onboarding-options"
        :options="options"
        :disabled="interests.saving.value"
        @toggle="toggle"
      />

      <footer class="mt-3 flex items-center justify-end gap-3">
        <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]" data-testid="interest-onboarding-count">
          {{ full ? t('recommendation.interests.full', { max: MAX_DECLARED_INTERESTS }) : t('recommendation.interests.selected', { count: selected.length }) }}
        </span>
        <md-filled-button
          data-testid="interest-onboarding-done"
          :disabled="selected.length === 0 || interests.saving.value || undefined"
          @click="complete"
        >
          {{ t('recommendation.onboarding.done') }}
        </md-filled-button>
      </footer>
    </section>
  </Transition>
</template>

<style scoped>
.interest-onboarding-enter-active,
.interest-onboarding-leave-active {
  transition: opacity 240ms ease, transform 240ms ease;
}
.interest-onboarding-enter-from,
.interest-onboarding-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}
@media (prefers-reduced-motion: reduce) {
  .interest-onboarding-enter-active,
  .interest-onboarding-leave-active { transition: none; }
}
</style>
