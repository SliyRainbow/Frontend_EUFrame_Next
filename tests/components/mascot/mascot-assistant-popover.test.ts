import { flushPromises, mount } from '@vue/test-utils'
import { nextTick, ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import MascotCompanion from '../../../app/components/mascot/MascotCompanion.vue'

const companionState = vi.hoisted(() => ({
  collapsed: null as ReturnType<typeof ref<boolean>> | null,
  assistantOpen: null as ReturnType<typeof ref<boolean>> | null
}))

vi.mock('../../../app/composables/mascot/useMascotCompanion', () => ({
  useMascotCompanion: () => ({
    workspaceHidden: ref(false),
    collapsed: companionState.collapsed!,
    assistantOpen: companionState.assistantOpen!,
    assistantBusy: ref(false),
    exchange: ref(null),
    bubbleText: ref(''),
    mascotName: ref('溯光'),
    siteName: ref('EUFrame'),
    signState: ref({ title: '探索', subtitle: '发现作品' }),
    setCollapsed: (value: boolean) => { companionState.collapsed!.value = value },
    handleCharacterTap: vi.fn<() => void>(),
    handleSignClick: vi.fn<() => void>(),
    clearAssistant: vi.fn<() => void>(),
    submitQuestion: vi.fn<(query: string) => void>(),
    handleQuickChip: vi.fn<(key: string) => void>(),
    navigateFromAssistant: vi.fn<(to: string) => void>()
  })
}))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<i :data-icon="name" />' },
    Transition: true
  }
}

describe('MascotCompanion + MascotAssistantPopover focus management', () => {
  beforeEach(() => {
    companionState.collapsed = ref(false)
    companionState.assistantOpen = ref(false)
  })

  it('focuses the assistant input on open and restores focus to mascot-ask-toggle on Escape and close button click', async () => {
    const wrapper = mount(MascotCompanion, { global, attachTo: document.body })
    try {
      const toggle = wrapper.get<HTMLButtonElement>('[data-testid="mascot-ask-toggle"]')
      toggle.element.focus()

      // Open popover -> lazy async component resolves and input receives initial focus.
      await toggle.trigger('click')
      await vi.waitFor(() => {
        expect(wrapper.find('[data-testid="mascot-assistant-input"]').exists()).toBe(true)
      })
      await flushPromises()
      await nextTick()

      const input = wrapper.get<HTMLInputElement>('[data-testid="mascot-assistant-input"]')
      expect(document.activeElement).toBe(input.element)

      // Dismiss via Escape -> focus returns to mascot-ask-toggle.
      const escEvent = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
      input.element.dispatchEvent(escEvent)
      await nextTick()
      await nextTick()

      expect(escEvent.defaultPrevented).toBe(true)
      expect(wrapper.find('[data-testid="mascot-assistant-popover"]').exists()).toBe(false)
      expect(document.activeElement).toBe(toggle.element)

      // Re-open and dismiss via close button -> focus returns to mascot-ask-toggle.
      await toggle.trigger('click')
      await nextTick()
      await nextTick()
      expect(document.activeElement).toBe(wrapper.get('[data-testid="mascot-assistant-input"]').element)

      const closeBtn = wrapper.get<HTMLButtonElement>('[data-testid="mascot-assistant-close"]')
      closeBtn.element.focus()
      await closeBtn.trigger('click')
      await nextTick()
      await nextTick()

      expect(wrapper.find('[data-testid="mascot-assistant-popover"]').exists()).toBe(false)
      expect(document.activeElement).toBe(toggle.element)
    } finally {
      wrapper.unmount()
    }
  })
})
