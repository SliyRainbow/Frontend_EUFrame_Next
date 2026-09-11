<script setup lang="ts">
import type { MusicPlayableItem } from '../../../features/content/model/music-detail'

withDefaults(defineProps<{
  items: MusicPlayableItem[]
  activeId?: string
  title: string
  variant?: 'card' | 'player'
  showTitle?: boolean
}>(), {
  activeId: '',
  variant: 'card',
  showTitle: true
})

const emit = defineEmits<{ (e: 'select', item: MusicPlayableItem): void }>()
</script>

<template>
  <section
    data-testid="playable-item-list"
    :class="variant === 'player' ? 'playable-player' : 'rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-4 dark:border-slate-800 dark:bg-slate-900'"
  >
    <h2 v-if="showTitle" class="mb-3 font-bold" :class="variant === 'player' ? 'text-[var(--music-foreground)]' : 'text-slate-900 dark:text-slate-100'">
      {{ title }}
    </h2>
    <div :class="variant === 'player' ? 'max-h-64 space-y-1 overflow-y-auto overscroll-contain pr-1.5 sm:max-h-80 queue-scroller' : 'space-y-1'">
      <button
        v-for="(item, index) in items"
        :key="item.id"
        type="button"
        class="group flex min-h-10 w-full items-center gap-3 rounded-xl px-3.5 py-2 text-left transition duration-150 focus-visible:outline focus-visible:outline-2 motion-reduce:transition-none"
        :class="variant === 'player'
          ? (item.id === activeId
            ? 'bg-white/20 text-white font-semibold shadow-sm'
            : 'text-white/70 hover:bg-white/10 hover:text-white focus-visible:outline-[var(--music-focus-ring)]')
          : (item.id === activeId
            ? 'bg-blue-50 text-blue-700 font-semibold dark:bg-blue-950/50 dark:text-blue-300'
            : 'text-slate-700 hover:bg-slate-50 focus-visible:outline-blue-500 dark:text-slate-200 dark:hover:bg-slate-800/80')"
        :aria-current="item.id === activeId ? 'true' : undefined"
        @click="emit('select', item)"
      >
        <span class="grid w-6 place-items-center text-xs font-mono" :class="variant === 'player' ? 'text-white/60' : 'text-slate-400'">
          <span v-if="item.id === activeId" data-testid="playable-active-icon" class="flex h-3.5 items-end gap-0.5" aria-hidden="true">
            <i class="h-1.5 w-0.5 rounded-full animate-pulse bg-[var(--music-accent,#38BDF8)] motion-reduce:animate-none" />
            <i class="h-3.5 w-0.5 rounded-full animate-pulse bg-[var(--music-accent,#38BDF8)] motion-reduce:animate-none" />
            <i class="h-2.5 w-0.5 rounded-full animate-pulse bg-[var(--music-accent,#38BDF8)] motion-reduce:animate-none" />
          </span>
          <span v-else>{{ index + 1 }}</span>
        </span>
        <span class="min-w-0 flex-1 truncate text-sm">{{ item.title }}</span>
        <span class="shrink-0 text-xs font-mono tabular-nums opacity-60">{{ item.duration }}</span>
      </button>
    </div>
  </section>
</template>

<style scoped>
.playable-player {
  border-top: 1px solid rgba(255, 255, 255, 0.12);
  padding: 0.75rem 1rem 1rem;
  background: rgba(10, 14, 23, 0.45);
  backdrop-filter: blur(16px);
}

.queue-scroller {
  scrollbar-width: thin;
  scrollbar-color: rgba(255, 255, 255, 0.2) transparent;
}
.queue-scroller::-webkit-scrollbar {
  width: 4px;
}
.queue-scroller::-webkit-scrollbar-track {
  background: transparent;
}
.queue-scroller::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.2);
  border-radius: 9999px;
}
.queue-scroller::-webkit-scrollbar-thumb:hover {
  background: rgba(255, 255, 255, 0.35);
}
</style>
