<template>
  <div data-testid="forum-topic-item-skeleton" class="forum-topic-skeleton" aria-hidden="true">
    <div class="forum-topic-skeleton__avatar ef-shimmer rounded-full" />
    <div class="forum-topic-skeleton__body">
      <div class="ef-shimmer h-6 w-2/3 rounded" />
      <div class="ef-shimmer mt-1 h-4 w-1/2 rounded" />
    </div>
    <div class="forum-topic-skeleton__board ef-shimmer h-5 w-16 rounded" />
    <div class="forum-topic-skeleton__replies ef-shimmer h-5 w-9 rounded" />
  </div>
</template>

<style scoped>
.forum-topic-skeleton { display: grid; grid-template-columns: 2.5rem minmax(0, 1fr) 7rem 3.5rem; grid-template-areas: "avatar body board replies"; align-items: center; gap: 1rem; padding: 1rem 0.75rem; }
.forum-topic-skeleton__avatar { grid-area: avatar; width: 2.5rem; height: 2.5rem; align-self: start; }
.forum-topic-skeleton__body { grid-area: body; min-width: 0; }
.forum-topic-skeleton__board { grid-area: board; justify-self: end; }
.forum-topic-skeleton__replies { grid-area: replies; justify-self: end; }
@media (max-width: 639px) {
  .forum-topic-skeleton { grid-template-columns: 2rem minmax(0, 1fr) auto; grid-template-areas: "avatar body body" ". board replies"; align-items: start; gap: 0.5rem 0.75rem; padding: 0.875rem 0.5rem; }
  .forum-topic-skeleton__avatar { width: 2rem; height: 2rem; }
  .forum-topic-skeleton__board { justify-self: start; }
}
</style>
