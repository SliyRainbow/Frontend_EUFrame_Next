<script setup lang="ts">
import type { MusicPlayableItem } from '../../../features/content/model/music-detail'
withDefaults(defineProps<{ items: MusicPlayableItem[]; activeId?: string; title: string; variant?: 'card' | 'player'; showTitle?: boolean }>(), { activeId: '', variant: 'card', showTitle: true })
const emit = defineEmits<{ (e: 'select', item: MusicPlayableItem): void }>()
</script>
<template>
  <section
    data-testid="playable-item-list"
    :class="variant === 'player' ? 'playable-player' : 'rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-4 dark:border-slate-800 dark:bg-slate-900'"
  >
    <h2 v-if="showTitle" class="mb-3 font-bold" :class="variant === 'player' ? 'text-[var(--music-foreground)]' : 'text-slate-900'">{{ title }}</h2>
    <div :class="variant === 'player' ? 'max-h-[40dvh] space-y-1 overflow-y-auto overscroll-contain pr-1 sm:max-h-80' : 'space-y-1'">
      <button
        v-for="(item,index) in items"
        :key="item.id"
        type="button"
        class="group flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition focus-visible:outline focus-visible:outline-2 motion-reduce:transition-none"
        :class="variant === 'player'
          ? item.id === activeId ? 'bg-white/15 text-[var(--music-foreground)]' : 'text-[var(--music-muted)] hover:bg-white/10 hover:text-[var(--music-foreground)] focus-visible:outline-[var(--music-focus-ring)]'
          : item.id === activeId ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300' : 'text-slate-700 hover:bg-blue-50 focus-visible:outline-blue-500 dark:text-slate-200 dark:hover:bg-slate-800'"
        :aria-current="item.id === activeId ? 'true' : undefined"
        @click="emit('select', item)"
      >
        <span class="grid w-6 place-items-center text-xs" :class="variant === 'player' ? 'text-[var(--music-muted)]' : 'text-slate-400'">
          <span v-if="item.id === activeId" data-testid="playable-active-icon" class="flex h-4 items-end gap-0.5" aria-hidden="true"><i class="h-2 w-0.5 animate-pulse bg-[var(--music-accent)] motion-reduce:animate-none"/><i class="h-4 w-0.5 animate-pulse bg-[var(--music-accent)] motion-reduce:animate-none"/><i class="h-3 w-0.5 animate-pulse bg-[var(--music-accent)] motion-reduce:animate-none"/></span>
          <span v-else>{{ index + 1 }}</span>
        </span>
        <span class="min-w-0 flex-1 truncate font-medium">{{ item.title }}</span><span class="shrink-0 text-xs opacity-75">{{ item.duration }}</span>
      </button>
    </div>
  </section>
</template>

<style scoped>
.playable-player{border-top:1px solid rgb(255 255 255 / .1);padding:1rem 1rem 1.25rem;background:rgb(15 23 42 / .12);backdrop-filter:blur(14px)}
</style>
