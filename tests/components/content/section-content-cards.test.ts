import { mount } from '@vue/test-utils'
import GameCard from '../../../app/components/content/cards/GameCard.vue'
import GalleryCard from '../../../app/components/content/cards/GalleryCard.vue'
import LiteratureBookCard from '../../../app/components/content/cards/LiteratureBookCard.vue'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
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
    expect(game.get('[data-testid="game-card-title"]').classes()).toContain('text-slate-900')
    expect(game.get('[data-testid="game-card-thumb"]').classes()).toContain('aspect-video')
    expect(game.get('[data-testid="game-card-link"]').attributes('href')).toBe('/games/game-1')
    expect(literature.get('[data-testid="literature-book-card-link"]').attributes('href')).toBe('/literature/book-1')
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
    expect(portrait.get('[data-testid="gallery-card-link"]').attributes('href')).toBe('/gallery/gallery-3')
  })

  it('renders an MD-tonal rank badge inside the cover only when rank is set', () => {
    const book = mount(LiteratureBookCard, {
      global,
      props: {
        data: {
          id: 'book-9', title: 'Book Nine', summary: '', author: 'Writer', avatarUrl: null,
          words: '1,000 words', views: '1', likes: '2', tags: [], coverUrl: '/b9.jpg', readingMinutes: 5
        },
        rank: 2
      }
    })
    const bookBadge = book.get('[data-testid="literature-book-card-rank"]')
    expect(bookBadge.text()).toBe('02')
    // 与 MusicMiniCard/VideoCard 同一套徽章规范：封面容器内左上、毛玻璃 tonal 面、补零数字
    expect(bookBadge.classes()).toEqual(expect.arrayContaining(['absolute', 'backdrop-blur', 'tabular-nums']))
    expect(book.get('[data-testid="literature-book-card-cover"]').find('[data-testid="literature-book-card-rank"]').exists()).toBe(true)

    const gameCard = mount(GameCard, {
      global,
      props: {
        data: {
          id: 'game-9', title: 'Game Nine', summary: '', author: 'Studio', coverUrl: '/g9.jpg',
          ratio: '16:9', thumbHue: 0, engine: 'Unity', tags: [], views: '1', likes: '2', ago: 'Today'
        },
        rank: 1
      }
    })
    expect(gameCard.get('[data-testid="game-card-rank"]').text()).toBe('01')

    const plainBook = mount(LiteratureBookCard, {
      global,
      props: {
        data: {
          id: 'book-10', title: 'Book Ten', summary: '', author: 'Writer', avatarUrl: null,
          words: '1,000 words', views: '1', likes: '2', tags: [], coverUrl: null, readingMinutes: 5
        }
      }
    })
    expect(plainBook.find('[data-testid="literature-book-card-rank"]').exists()).toBe(false)
    const plainGame = mount(GameCard, {
      global,
      props: {
        data: {
          id: 'game-10', title: 'Game Ten', summary: '', author: 'Studio', coverUrl: null,
          ratio: '16:9', thumbHue: 0, engine: '', tags: [], views: '1', likes: '2', ago: 'Today'
        }
      }
    })
    expect(plainGame.find('[data-testid="game-card-rank"]').exists()).toBe(false)
  })
})
