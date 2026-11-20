import { mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, ref } from 'vue'
import VideoFeatureCarousel from '../../../app/components/content/cards/VideoFeatureCarousel.vue'
import GameFeatureShowcase from '../../../app/components/content/cards/GameFeatureShowcase.vue'
import GalleryFeatureShowcase from '../../../app/components/content/cards/GalleryFeatureShowcase.vue'
import LiteratureFeatureCarousel from '../../../app/components/content/cards/LiteratureFeatureCarousel.vue'
import MusicFeatureCarousel from '../../../app/components/content/music/MusicFeatureCarousel.vue'
import { mapContentToGameCard, mapContentToGalleryCard, mapContentToVideoCard, mapContentToLiteratureBook, mapContentToMusicTrack } from '../../../app/features/content/presentation/content-feed-mappers'
import type { ContentFeedItem } from '../../../app/features/content/model/content-feed'

const source: ContentFeedItem = {
  id: '9', authorId: '7', type: 'VIDEO', title: '作品标题', summary: '作者填写的作品简介',
  coverUrl: null, authorAvatar: null, authorNickname: '作者', createdAt: null,
  viewCount: 10, likeCount: 2, commentCount: 0, favoriteCount: 0, tags: []
}
const cases = [
  { name: 'video', render: (item: ContentFeedItem) => h(VideoFeatureCarousel, { items: [mapContentToVideoCard(item)] }), map: mapContentToVideoCard, selector: 'video-hero-summary' },
  { name: 'games', render: (item: ContentFeedItem) => h(GameFeatureShowcase, { items: [mapContentToGameCard(item)] }), map: mapContentToGameCard, selector: 'game-showcase-summary' },
  { name: 'gallery', render: (item: ContentFeedItem) => h(GalleryFeatureShowcase, { items: [mapContentToGalleryCard(item)] }), map: mapContentToGalleryCard, selector: 'gallery-feature-summary' },
  { name: 'literature', render: (item: ContentFeedItem) => h(LiteratureFeatureCarousel, { items: [mapContentToLiteratureBook(item)] }), map: mapContentToLiteratureBook, selector: 'literature-carousel-summary' },
  { name: 'music', render: (item: ContentFeedItem) => h(MusicFeatureCarousel, { items: [mapContentToMusicTrack(item)] }), map: mapContentToMusicTrack, selector: 'music-carousel-summary' }
]

for (const scenario of cases) {
  it(`${scenario.name} uses editor copy without replacing the author's card summary or inventing a fallback`, async () => {
    const recommendation = ref('  编辑推荐：值得细细品味的作品  ')
    const Host = defineComponent(() => () => scenario.render({ ...source, editorRecommendation: recommendation.value }))
    const wrapper = mount(Host, { global: { stubs: { NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }, UIcon: true } } })
    try {
      expect(wrapper.get(`[data-testid="${scenario.selector}"]`).text()).toBe(recommendation.value.trim())
      expect(scenario.map({ ...source, editorRecommendation: recommendation.value }).summary).toBe(source.summary)
      recommendation.value = ''
      await nextTick()
      expect(wrapper.find(`[data-testid="${scenario.selector}"]`).exists()).toBe(false)
      expect(wrapper.text()).not.toContain(source.summary)
    } finally { wrapper.unmount() }
  })
}
