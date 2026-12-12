import { mount } from '@vue/test-utils'
import { createSSRApp, defineComponent, h } from 'vue'
import { renderToString, type SSRContext } from 'vue/server-renderer'
import { describe, expect, it } from 'vitest'
import ArticleActionRail from '../../../app/components/content/common/ArticleActionRail.vue'
import MentionPicker from '../../../app/components/content/editor/MentionPicker.vue'
import type { ArticleActionView } from '../../../app/features/content/api/articleDetail'

/**
 * 操作栏的投票组（论坛帖子评分：△ 顶 · 总分 · ▽ 踩）。
 *
 * 评分不另起一块面板——它就是操作栏里的顶/踩，所以这个形态由共享的 ArticleActionRail
 * 承载。别的详情页不传 `down`，必须还是原来的「一颗按钮 + 计数」。
 */
const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
  }
}

function voteAction(count: string, overrides: Partial<ArticleActionView> = {}): ArticleActionView {
  return {
    key: 'score',
    label: '顶',
    icon: 'i-mdi-triangle-outline',
    count,
    toggle: true,
    down: { key: 'scoreDown', label: '踩', icon: 'i-mdi-triangle-down-outline' },
    ...overrides
  }
}

const plainAction: ArticleActionView = {
  key: 'favorite', label: '收藏', icon: 'i-lucide-star', count: '3', toggle: true
}

describe('ArticleActionRail vote group', () => {
  it('renders up button, count and down button in order', () => {
    const wrapper = mount(ArticleActionRail, { global, props: { actions: [voteAction('7')] } })

    const group = wrapper.get('[data-testid="rail-vote-group"]')
    const parts = [...group.element.children].map(el => el.getAttribute('data-action-key')
      ?? el.getAttribute('data-testid'))
    expect(parts).toEqual(['score', 'rail-vote-count', 'scoreDown'])
    expect(group.get('[data-testid="rail-vote-count"]').text()).toBe('7')
  })

  /** 0 分和负分都要显示出来，否则两颗箭头之间是个空洞。 */
  it('keeps showing the count at zero and below', () => {
    for (const total of ['0', '-3']) {
      const wrapper = mount(ArticleActionRail, { global, props: { actions: [voteAction(total)] } })
      expect(wrapper.get('[data-testid="rail-vote-count"]').text()).toBe(total)
    }
  })

  it('fills only the side the viewer voted on', () => {
    const up = mount(ArticleActionRail, { global, props: { actions: [voteAction('2')], activeKeys: ['score'] } })
    expect(up.get('[data-action-key="score"] [name]').attributes('name')).toBe('i-mdi-triangle')
    expect(up.get('[data-action-key="scoreDown"] [name]').attributes('name')).toBe('i-mdi-triangle-down-outline')

    const down = mount(ArticleActionRail, { global, props: { actions: [voteAction('-1')], activeKeys: ['scoreDown'] } })
    expect(down.get('[data-action-key="score"] [name]').attributes('name')).toBe('i-mdi-triangle-outline')
    expect(down.get('[data-action-key="scoreDown"] [name]').attributes('name')).toBe('i-mdi-triangle-down')
  })

  it('emits the side that was pressed', async () => {
    const wrapper = mount(ArticleActionRail, { global, props: { actions: [voteAction('0')] } })

    await wrapper.get('[data-action-key="scoreDown"]').trigger('click')
    await wrapper.get('[data-action-key="score"]').trigger('click')

    expect(wrapper.emitted('action')).toEqual([[{ key: 'scoreDown' }], [{ key: 'score' }]])
  })

  /** 楼主不能给自己评分：两头一起置灰，点了也不该 emit。 */
  it('disables both sides together and swallows the click', async () => {
    const wrapper = mount(ArticleActionRail, {
      global,
      props: { actions: [voteAction('4')], disabledKeys: ['score', 'scoreDown'] }
    })

    expect(wrapper.get('[data-action-key="score"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-action-key="scoreDown"]').attributes('disabled')).toBeDefined()

    await wrapper.get('[data-action-key="score"]').trigger('click')
    expect(wrapper.emitted('action')).toBeUndefined()
  })

  it('leaves actions without a down side on the original single-button shape', () => {
    const wrapper = mount(ArticleActionRail, { global, props: { actions: [plainAction] } })

    expect(wrapper.find('[data-testid="rail-vote-group"]').exists()).toBe(false)
    expect(wrapper.get('[data-action-key="favorite"]').text()).toContain('3')
  })

  /** 投票组混在普通动作中间时不能被提到最前面——操作栏顺序是调用方定的。 */
  it('keeps the declared order', () => {
    const wrapper = mount(ArticleActionRail, {
      global,
      props: { actions: [plainAction, voteAction('1')] }
    })

    const keys = wrapper.findAll('[data-action-key]').map(el => el.attributes('data-action-key'))
    expect(keys).toEqual(['favorite', 'score', 'scoreDown'])
  })

  it('hydrates SSR output alongside MentionPicker without Teleport node mismatches', async () => {
    const createTree = () => {
      const app = createSSRApp({
        render: () => [
          h(ArticleActionRail, { actions: [plainAction], showReport: true }),
          h(MentionPicker, { open: false, anchor: null })
        ]
      })
      app.component('UIcon', defineComponent({
        props: { name: { type: String, default: '' } },
        setup: props => () => h('span', { name: props.name })
      }))
      return app
    }

    const ssrContext: SSRContext = {}
    const ssrHtml = await renderToString(createTree(), ssrContext)
    const originalBody = document.body.innerHTML
    try {
      document.body.innerHTML = `${ssrContext.teleports?.body ?? ''}<div id="ssr-root">${ssrHtml}</div>`
      const warnings: string[] = []
      const clientApp = createTree()
      clientApp.config.warnHandler = (msg) => { warnings.push(msg) }
      clientApp.mount(document.getElementById('ssr-root')!)
      expect(warnings).toEqual([])
      clientApp.unmount()
    } finally {
      document.body.innerHTML = originalBody
    }
  })
})
