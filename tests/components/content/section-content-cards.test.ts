import { mount } from '@vue/test-utils'
import GameCard from '../../../app/components/content/cards/GameCard.vue'
import GalleryCard from '../../../app/components/content/cards/GalleryCard.vue'
import LiteratureBookCard from '../../../app/components/content/cards/LiteratureBookCard.vue'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :data-icon="name" />' }
  }
}

describe('section content cards', () => {
  it('renders stable neutral placeholders instead of title-derived gradients', () => {
    const game = mount(GameCard, {
      global,
      props: {
        data: {
          id: 'game-1', title: 'Game', summary: 'Summary', author: 'Author',
          ratio: '4:5', thumbHue: 280, tags: ['Windows'], views: '12', likes: '3', ago: 'Today'
        }
      }
    })
    const gallery = mount(GalleryCard, {
      global,
      props: {
        data: {
          id: 'gallery-1', title: 'Gallery', author: 'Author', ratio: '1:1',
          thumbHue: 120, likes: '2', views: '8', ago: 'Today', tags: []
        }
      }
    })
    const literature = mount(LiteratureBookCard, {
      global,
      props: {
        data: {
          id: 'book-1', title: 'Book', summary: 'Summary', author: 'Author', words: '1000',
          views: '8', likes: '2', tags: [], readingMinutes: 4
        }
      }
    })

    for (const wrapper of [game, gallery, literature]) {
      const placeholder = wrapper.get('[data-testid="content-cover-placeholder"]')
      expect(placeholder).toBeTruthy()
      expect(placeholder.classes()).not.toContain('bg-slate-100')
      expect(placeholder.find('span.grid').exists()).toBe(false)
      expect(wrapper.html()).not.toContain('linear-gradient')
    }
    const gamePlaceholder = game.get('[data-testid="content-cover-placeholder"]')
    expect(gamePlaceholder.find('[data-icon="i-lucide-gamepad-2"]').exists()).toBe(true)
    expect(game.get('[data-testid="game-card-title"]').classes()).toContain('text-slate-950')
    expect(game.get('[data-testid="game-card-title"]').element.parentElement?.classList.contains('p-4')).toBe(true)
    expect(game.get('[data-testid="game-card"] div').classes()).toContain('aspect-video')
    expect(game.get('[data-testid="game-card"]').classes()).not.toContain('hover:-translate-y-0.5')
  })

  it('rejects unsafe cover URLs and falls back to the neutral placeholder', () => {
    const wrapper = mount(GalleryCard, {
      global,
      props: {
        data: {
          id: 'gallery-2', title: 'Unsafe image', author: 'Author', coverUrl: 'javascript:alert(1)',
          ratio: '16:9', thumbHue: 30, likes: '0', views: '0', ago: 'Today', tags: []
        }
      }
    })

    expect(wrapper.find('[data-testid="gallery-card-cover"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="content-cover-placeholder"]')).toBeTruthy()
  })

  it('uses real cover dimensions and clamps extreme gallery ratios', () => {
    const portrait = mount(GalleryCard, {
      global,
      props: {
        data: {
          id: 'gallery-3', title: 'Portrait', author: 'Author', coverUrl: '/portrait.jpg',
          coverWidth: 3541, coverHeight: 5016, ratio: '16:9', thumbHue: 30,
          likes: '0', views: '0', ago: 'Today', tags: []
        }
      }
    })
    const extreme = mount(GalleryCard, {
      global,
      props: {
        data: {
          id: 'gallery-4', title: 'Long comic', author: 'Author', coverUrl: '/comic.jpg',
          coverWidth: 800, coverHeight: 6300, ratio: '16:9', thumbHue: 30,
          likes: '0', views: '0', ago: 'Today', tags: []
        }
      }
    })

    const portraitRatio = (portrait.vm as unknown as { aspectRatio: number }).aspectRatio
    const extremeRatio = (extreme.vm as unknown as { aspectRatio: number }).aspectRatio
    expect(portraitRatio).toBeCloseTo(3541 / 5016, 5)
    expect(extremeRatio).toBe(0.65)
  })
})
