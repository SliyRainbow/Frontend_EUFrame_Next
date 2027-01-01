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
    expect(game.get('[data-testid="game-card-thumb"]').classes()).toContain('aspect-[2/1]')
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

  it('renders a 2:1 capsule with value-driven spec bar and lazily crossfades screenshots on desktop hover', async () => {
    vi.useFakeTimers()
    const widthSpy = vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(800)
    try {
      const card = mount(GameCard, {
        global,
        props: {
          data: {
            id: 'game-capsule',
            title: 'Starlight Quest',
            summary: 'Adventure',
            author: 'Studio',
            coverUrl: '/cover.jpg',
            ratio: '16:9',
            thumbHue: 0,
            engine: 'Godot 4',
            platforms: ['WINDOWS', 'ANDROID', 'WEB'],
            screenshots: ['/shot-1.jpg', '/shot-2.jpg', '/shot-3.jpg'],
            tags: ['RPG'],
            views: '10',
            likes: '4',
            ago: 'Today'
          }
        }
      })

      // 常态：显示按信息价值排布的贴底规格条，绝不预挂载实机图以节省首屏与移动端流量
      expect(card.get('[data-testid="game-card-thumb"]').classes()).toContain('aspect-[2/1]')
      expect(card.get('[data-testid="game-card-platforms"]').findAll('[data-icon]')).toHaveLength(3)
      expect(card.get('[data-testid="game-card-engine"]').text()).toBe('Godot 4')
      expect(card.find('[data-testid="game-card-shot-0"]').exists()).toBe(false)
      expect(card.find('[data-testid="game-card-progress"]').exists()).toBe(false)

      // 悬停停留 300ms 后才按需挂载实机图并启动轮播，首张图 @load 解码完成后淡入
      await card.get('[data-testid="game-card"]').trigger('mouseenter')
      await vi.advanceTimersByTimeAsync(200)
      expect(card.find('[data-testid="game-card-shot-0"]').exists()).toBe(false)

      await vi.advanceTimersByTimeAsync(120)
      const shot0 = card.get('[data-testid="game-card-shot-0"]')
      expect(shot0.attributes('src')).toBe('/shot-1.jpg')
      expect(shot0.attributes('data-img-fade-ignore')).toBeDefined()
      expect(shot0.classes()).not.toContain('is-visible')
      await shot0.trigger('load')
      expect(shot0.classes()).toContain('is-visible')
      expect(card.get('[data-testid="game-card-progress"]').findAll('.game-card__progress-seg')).toHaveLength(3)

      // 1800ms 后轮播切换至第 2 张实机图
      await vi.advanceTimersByTimeAsync(1800)
      const shot1 = card.get('[data-testid="game-card-shot-1"]')
      await shot1.trigger('load')
      expect(shot1.classes()).toContain('is-visible')
      expect(shot0.classes()).not.toContain('is-visible')

      // 移开鼠标立即退出轮播并复位
      await card.get('[data-testid="game-card"]').trigger('mouseleave')
      expect(card.find('[data-testid="game-card-progress"]').exists()).toBe(false)
      expect(shot1.classes()).not.toContain('is-visible')

      // 既无支持平台也无引擎的纯资讯帖不渲染空壳贴底规格条
      const minimal = mount(GameCard, {
        global,
        props: {
          data: {
            id: 'game-minimal',
            title: 'Plain News',
            summary: '',
            author: 'News',
            coverUrl: '/news.jpg',
            ratio: '16:9',
            thumbHue: 0,
            engine: '',
            platforms: [],
            screenshots: [],
            tags: [],
            views: '1',
            likes: '0',
            ago: 'Today'
          }
        }
      })
      expect(minimal.find('[data-testid="game-card-spec-bar"]').exists()).toBe(false)
    } finally {
      widthSpy.mockRestore()
      vi.useRealTimers()
    }
  })

  it('falls back on broken cover and avatar images and recovers when URLs change across cards', async () => {
    const widthSpy = vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(800)
    try {
      const galleryData = {
        id: 'gallery-fallback',
        title: 'Gallery',
        author: 'Artist',
        coverUrl: '/broken-gallery.jpg',
        avatarUrl: '/broken-gallery-avatar.jpg',
        ratio: '1:1' as const,
        thumbHue: 0,
        likes: '1',
        views: '2',
        ago: 'Today',
        tags: []
      }
      const gallery = mount(GalleryCard, { global, props: { data: galleryData } })
      await gallery.get('[data-testid="gallery-card-cover"]').trigger('error')
      await gallery.get('[data-testid="gallery-card-avatar"]').trigger('error')
      expect(gallery.find('[data-testid="gallery-card-cover"]').exists()).toBe(false)
      expect(gallery.find('[data-testid="content-cover-placeholder"]').exists()).toBe(true)
      expect(gallery.find('[data-testid="gallery-card-avatar"]').exists()).toBe(false)
      expect(gallery.find('[data-testid="gallery-card-avatar-fallback"]').exists()).toBe(true)

      await gallery.setProps({ data: { ...galleryData, coverUrl: '/fixed-gallery.jpg', avatarUrl: '/fixed-gallery-avatar.jpg' } })
      expect(gallery.get('[data-testid="gallery-card-cover"]').attributes('src')).toBe('/fixed-gallery.jpg')
      expect(gallery.get('[data-testid="gallery-card-avatar"]').attributes('src')).toBe('/fixed-gallery-avatar.jpg')

      const bookData = {
        id: 'book-fallback',
        title: 'Book',
        summary: 'Summary',
        author: 'Writer',
        coverUrl: '/broken-book.jpg',
        avatarUrl: '/broken-book-avatar.jpg',
        words: '1000',
        views: '3',
        likes: '1',
        tags: [],
        readingMinutes: 5
      }
      const book = mount(LiteratureBookCard, { global, props: { data: bookData } })
      await book.get('[data-testid="literature-book-card-cover"] img').trigger('error')
      await book.get('[data-testid="literature-book-card-avatar"]').trigger('error')
      expect(book.find('[data-testid="literature-book-card-cover"] img').exists()).toBe(false)
      expect(book.find('[data-testid="content-cover-placeholder"]').exists()).toBe(true)
      expect(book.find('[data-testid="literature-book-card-avatar"]').exists()).toBe(false)
      expect(book.find('[data-testid="literature-book-card-avatar-fallback"]').exists()).toBe(true)

      await book.setProps({ data: { ...bookData, coverUrl: '/fixed-book.jpg', avatarUrl: '/fixed-book-avatar.jpg' } })
      expect(book.get('[data-testid="literature-book-card-cover"] img').attributes('src')).toBe('/fixed-book.jpg')
      expect(book.get('[data-testid="literature-book-card-avatar"]').attributes('src')).toBe('/fixed-book-avatar.jpg')

      vi.useFakeTimers()
      try {
        const gameData = {
          id: 'game-fallback',
          title: 'Game',
          summary: 'Summary',
          author: 'Studio',
          coverUrl: '/game-cover-1.jpg',
          avatarUrl: '/broken-game-avatar.jpg',
          ratio: '16:9' as const,
          thumbHue: 0,
          engine: 'Godot 4',
          platforms: ['WINDOWS' as const],
          screenshots: ['/shot-a.jpg', '/shot-b.jpg'],
          tags: [],
          views: '10',
          likes: '4',
          ago: 'Today'
        }
        const game = mount(GameCard, { global, props: { data: gameData } })

        await game.get('[data-testid="game-card"]').trigger('mouseenter')
        await vi.advanceTimersByTimeAsync(320)
        await game.get('[data-testid="game-card-shot-0"]').trigger('load')
        expect(game.find('[data-testid="game-card-progress"]').exists()).toBe(true)

        await game.get('[data-testid="game-card-cover"]').trigger('error')
        await game.get('[data-testid="game-card-avatar"]').trigger('error')
        expect(game.find('[data-testid="game-card-cover"]').exists()).toBe(false)
        expect(game.find('[data-testid="content-cover-placeholder"]').exists()).toBe(true)
        expect(game.find('[data-testid="game-card-avatar"]').exists()).toBe(false)
        expect(game.find('[data-testid="game-card-avatar-fallback"]').exists()).toBe(true)

        // Changing coverUrl recovers the cover image and stops active hover preview
        await game.setProps({ data: { ...gameData, coverUrl: '/game-cover-2.jpg', avatarUrl: '/fixed-game-avatar.jpg' } })
        expect(game.get('[data-testid="game-card-cover"]').attributes('src')).toBe('/game-cover-2.jpg')
        expect(game.get('[data-testid="game-card-avatar"]').attributes('src')).toBe('/fixed-game-avatar.jpg')
        expect(game.find('[data-testid="game-card-progress"]').exists()).toBe(false)
      } finally {
        vi.useRealTimers()
      }
    } finally {
      widthSpy.mockRestore()
    }
  })
})
