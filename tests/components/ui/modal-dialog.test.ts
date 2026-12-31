/**
 * 站内通用弹层（后台、商户后台、确认订单共用）。
 *
 * 钉住：打开时焦点移进卡片（Esc 立刻能关，读屏念出标题），卡片里已有控件聚焦时不抢；
 * 关上后焦点回到打开它的那个控件；Esc 与点遮罩关闭，点卡片内部不关；调用方的属性落在卡片上。
 * 开合动画是纯 CSS，在浏览器里验收；这里的 Transition 由测试库直接放行。
 */
import { mount } from '@vue/test-utils'
import { createSSRApp, defineComponent, h, nextTick, ref, type Component } from 'vue'
import { renderToString, type SSRContext } from 'vue/server-renderer'
import ModalDialog from '../../../app/components/ui/ModalDialog.vue'

const AutoFocusInput = defineComponent({
  mounted() { (this.$el as HTMLInputElement).focus() },
  render: () => h('input', { id: 'inside' })
})

function host(content: () => ReturnType<typeof h> = () => h('p', '内容')): Component {
  return defineComponent({
    setup() {
      const open = ref(false)
      return () => h('div', [
        h('button', { id: 'opener', onClick: () => { open.value = true } }, '打开'),
        h(ModalDialog, {
          'open': open.value,
          'title': '确认订单',
          'data-testid': 'dialog',
          'onClose': () => { open.value = false }
        }, { default: content })
      ])
    }
  })
}

const global = { stubs: { UIcon: true } }
const card = () => document.querySelector<HTMLElement>('[data-testid="dialog"]')

async function openFrom(wrapper: ReturnType<typeof mount>) {
  const opener = document.getElementById('opener')!
  opener.focus()
  await wrapper.get('#opener').trigger('click')
  await nextTick()
  await nextTick()
  return opener
}

describe('ModalDialog', () => {
  let wrapper: ReturnType<typeof mount> | null = null
  afterEach(() => { wrapper?.unmount(); wrapper = null })

  it('hydrates an initially open dialog through the dedicated Nuxt portal', async () => {
    const root = defineComponent({
      render: () => h('main', [
        h(ModalDialog, { 'open': true, 'title': '售后详情', 'data-testid': 'dialog' }, {
          default: () => h('p', '申请详情'),
          actions: () => h('button', { id: 'decision' }, '支持买家')
        }),
        h('p', { id: 'after-dialog' }, '售后列表')
      ])
    })
    const context: SSRContext = {}
    const icon = defineComponent({ render: () => null })
    const html = await renderToString(createSSRApp(root).component('UIcon', icon), context)
    expect(context.teleports?.body ?? '').not.toContain('role="dialog"')
    expect(context.teleports?.['#teleports']).toContain('role="dialog"')

    const container = document.createElement('div')
    container.innerHTML = html
    document.body.append(container)
    document.getElementById('teleports')!.innerHTML = context.teleports?.['#teleports'] ?? ''
    const application = createSSRApp(root).component('UIcon', icon)
    const warnings = vi.fn()
    application.config.warnHandler = warnings
    try {
      application.mount(container)
      await nextTick()
      await nextTick()
      expect(card()?.querySelector('#decision')?.textContent).toBe('支持买家')
      expect(document.activeElement).toBe(card())
      expect(container.querySelector('#after-dialog')?.textContent).toBe('售后列表')
      expect(warnings).not.toHaveBeenCalled()
    } finally {
      application.unmount()
      container.remove()
    }
  })

  it('moves focus into the dialog on open and hands it back to the opener on Escape', async () => {
    wrapper = mount(host(), { attachTo: document.body, global })
    const opener = await openFrom(wrapper)

    expect(card()?.getAttribute('role')).toBe('dialog')
    expect(document.activeElement).toBe(card())

    card()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await nextTick()
    await nextTick()

    expect(card()).toBeNull()
    expect(document.activeElement).toBe(opener)
  })

  it('leaves focus where a control inside already took it', async () => {
    wrapper = mount(host(() => h(AutoFocusInput)), { attachTo: document.body, global })
    await openFrom(wrapper)

    expect(document.activeElement?.id).toBe('inside')
  })

  it('does not pull focus back when the caller already placed it elsewhere on close', async () => {
    const Host = defineComponent({
      setup() {
        const open = ref(false)
        const close = () => {
          // 调用方自己安排焦点去处（如看图器还给缩略图），弹层不该再抢回打开时的那个控件
          document.getElementById('elsewhere')!.focus()
          open.value = false
        }
        return () => h('div', [
          h('button', { id: 'opener', onClick: () => { open.value = true } }, '打开'),
          h('button', { id: 'elsewhere' }, '别处'),
          h(ModalDialog, { 'open': open.value, 'title': '看图', 'data-testid': 'dialog', 'onClose': close }, { default: () => h('p', '图') })
        ])
      }
    })
    wrapper = mount(Host, { attachTo: document.body, global })
    await openFrom(wrapper)

    card()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await nextTick()
    await nextTick()

    expect(document.activeElement?.id).toBe('elsewhere')
  })

  it('closes on a click on the scrim but not on a click inside the card', async () => {
    wrapper = mount(host(), { attachTo: document.body, global })
    await openFrom(wrapper)

    card()!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await nextTick()
    expect(card()).not.toBeNull()

    card()!.parentElement!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await nextTick()
    expect(card()).toBeNull()
  })
})
