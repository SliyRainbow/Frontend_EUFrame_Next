<script setup lang="ts">
/**
 * 管理端通用弹层。
 *
 * 不用 md-dialog：它内部的原生 <dialog> 在本站的 AppShell（h-screen overflow-hidden +
 * 内层 overflow-auto）里定位不可靠，会贴到视口左上角并把顶部内容切掉。
 * 这里自绘遮罩与卡片，只保证三件事——固定定位铺满视口、居中、内容过高时卡片内部滚动；
 * 卡片里的控件仍然全部使用 Material Web 组件。
 */
// 根节点是 Teleport，透传属性无处可落（Vue 会直接丢掉并告警），
// 所以显式关掉继承、手动绑到卡片元素上——调用方给的 data-testid 才能真正出现在 DOM 里。
defineOptions({ inheritAttrs: false })

withDefaults(defineProps<{
  open: boolean
  title: string
  icon?: string
  /** 卡片最大宽度，默认 28rem；表单较宽时可调。 */
  maxWidth?: string
}>(), {
  icon: '',
  maxWidth: '28rem'
})

const emit = defineEmits<{ close: [] }>()
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="admin-dialog__scrim"
      @click.self="emit('close')"
      @keydown.esc="emit('close')"
    >
      <div
        v-bind="$attrs"
        class="admin-dialog"
        role="dialog"
        aria-modal="true"
        :aria-label="title"
        :style="{ maxWidth }"
      >
        <header class="admin-dialog__header">
          <UIcon v-if="icon" :name="icon" class="size-6 text-[var(--md-sys-color-primary)]" />
          <h2 class="admin-dialog__title">{{ title }}</h2>
        </header>

        <div class="admin-dialog__body">
          <slot />
        </div>

        <footer class="admin-dialog__actions">
          <slot name="actions" />
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.admin-dialog__scrim {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: grid;
  place-items: center;
  padding: 1rem;
  background: color-mix(in srgb, var(--md-sys-color-scrim, #000) 45%, transparent);
}
.admin-dialog {
  display: flex;
  flex-direction: column;
  width: 100%;
  /* 内容再高也不越出视口，超出部分在卡片内滚动——这是原先顶部被切掉的根因 */
  max-height: min(90vh, 48rem);
  border-radius: var(--md-sys-shape-extra-large, 1.75rem);
  background: var(--md-sys-color-surface-container-high);
  color: var(--md-sys-color-on-surface);
  box-shadow: 0 8px 32px rgb(0 0 0 / 24%);
}
.admin-dialog__header {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 1.5rem 1.5rem 0.5rem;
}
.admin-dialog__title {
  margin: 0;
  font-size: 1.125rem;
  font-weight: 700;
}
.admin-dialog__body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 0.5rem 1.5rem 1rem;
}
.admin-dialog__actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  padding: 0.5rem 1.5rem 1.25rem;
}
</style>
