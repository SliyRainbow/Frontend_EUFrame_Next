<script setup lang="ts">
withDefaults(defineProps<{
  pageTestId: string
  mainTestId?: string
  sidebarTestId?: string
  sidebarClass?: string
  /** 详情不可见时隐藏两侧工具栏，并把引导内容置于主区域中央。 */
  focusMode?: boolean
}>(), {
  mainTestId: undefined,
  sidebarTestId: undefined,
  sidebarClass: '',
  focusMode: false
})
</script>

<template>
  <div
    :data-testid="pageTestId"
    :class="[
      'grid gap-6',
      focusMode ? 'grid-cols-1' : 'lg:grid-cols-[5.5rem_minmax(0,1fr)] xl:grid-cols-[5.5rem_minmax(0,1fr)_20rem]'
    ]"
  >
    <aside v-if="!focusMode" class="contents lg:order-1 lg:block">
      <slot name="actions" />
    </aside>

    <main
      :data-testid="mainTestId"
      :class="[
        'order-1 min-w-0 lg:order-2',
        focusMode
          ? 'flex min-h-[60vh] w-full items-center justify-center'
          : 'space-y-5'
      ]"
    >
      <slot />
    </main>

    <aside v-if="!focusMode" :data-testid="sidebarTestId" :class="['order-3 min-w-0 space-y-5 lg:col-start-2 xl:col-start-3 xl:row-start-1 xl:pt-10', sidebarClass]">
      <slot name="sidebar" />
    </aside>
  </div>
</template>
