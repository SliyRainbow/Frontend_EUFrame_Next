/**
 * 动态配图的排法（对齐 B 站图文动态）：1 张单独、2/4 张两列、其余三列，超过上限在最后一格标 +N。
 *
 * 每种排法的格子都预留好比例（单图 4:3、多图正方形），不靠图片加载后撑开：
 * 后端不给宽高，靠原图撑开的话无限滚动时版面会随加载一路跳；
 * 而且单图放在收缩宽度的链接里曾经被算成 0×0，整张图消失。
 */
import { mount } from '@vue/test-utils'
import DynamicImageGrid from '../../../app/components/feed/DynamicImageGrid.vue'

const global = {
  stubs: {
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
  }
}

function grid(count: number) {
  const images = Array.from({ length: count }, (_, index) => `/img/${index + 1}.png`)
  return mount(DynamicImageGrid, { props: { images, alt: '帖子', to: '/community/topic/77' }, global })
}

describe('DynamicImageGrid', () => {
  it.each([
    [1, 'single'],
    [2, 'two'],
    [3, 'three'],
    [4, 'two'],
    [5, 'three'],
    [9, 'three']
  ])('lays %i image(s) out as %s', (count, layout) => {
    const wrapper = grid(count)

    expect(wrapper.get('[data-testid="dynamic-image-grid"]').attributes('data-layout')).toBe(layout)
    expect(wrapper.findAll('img')).toHaveLength(count)
  })

  it('reserves every cell\'s shape before the images arrive', () => {
    expect(grid(1).get('img').element.parentElement!.classList).toContain('aspect-[4/3]')
    expect(grid(3).findAll('img').map(img => img.element.parentElement!.classList.contains('aspect-square')))
      .toEqual([true, true, true])
    // 宽度按排法写死，不能是收缩到内容宽度（那样单图会被算成 0 宽）
    expect(grid(1).get('[data-testid="dynamic-image-grid"]').classes()).not.toContain('w-fit')
  })

  it('links the whole grid to where the caller wants, named after the post', () => {
    const link = grid(2).get('[data-testid="dynamic-image-grid"]')

    expect(link.element.tagName).toBe('A')
    expect(link.attributes('href')).toBe('/community/topic/77')
    expect(link.attributes('aria-label')).toBe('帖子')
  })

  it('caps the grid and counts the rest on the last cell', () => {
    const wrapper = grid(12)

    expect(wrapper.findAll('img')).toHaveLength(9)
    expect(wrapper.get('[data-testid="dynamic-image-grid-more"]').text()).toBe('+3')
  })

  it('numbers the alt text so a screen reader can tell the images apart', () => {
    expect(grid(2).findAll('img').map(img => img.attributes('alt'))).toEqual(['帖子 1', '帖子 2'])
  })

  it('renders nothing without images', () => {
    expect(grid(0).find('[data-testid="dynamic-image-grid"]').exists()).toBe(false)
  })
})
