import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it } from 'vitest'
import ShowcaseVideoPlayer from '../../../app/components/media/ShowcaseVideoPlayer.vue'
import { resetNuxtImportMocks } from '../../mocks/nuxt-imports'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :data-icon="name" />' }
  }
}

describe('ShowcaseVideoPlayer seek slider aria-valuetext', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
  })

  it('exposes formatted 0:00 / 0:00 before metadata loads and updates with playback and seek', async () => {
    const wrapper = mount(ShowcaseVideoPlayer, {
      props: {
        src: 'https://cdn.example.com/trailer.mp4',
        title: 'Game Trailer',
        active: false
      },
      global
    })
    await flushPromises()

    const seek = wrapper.get('[data-testid="showcase-video-seek"]')
    expect(seek.attributes('aria-valuetext')).toBe('0:00 / 0:00')
    expect(seek.attributes('disabled')).toBeDefined()

    const videoEl = wrapper.get('video').element as HTMLVideoElement
    let currentTime = 65
    Object.defineProperty(videoEl, 'duration', { configurable: true, value: 200 })
    Object.defineProperty(videoEl, 'currentTime', {
      configurable: true,
      get: () => currentTime,
      set: (value: number) => {
        currentTime = value
      }
    })

    await wrapper.get('video').trigger('loadedmetadata')
    expect(seek.attributes('disabled')).toBeUndefined()
    expect(seek.attributes('aria-valuetext')).toBe('1:05 / 3:20')

    // Seeking to 50% (500 / 1000) of 200s -> 100s = 1:40
    ;(seek.element as HTMLInputElement).value = '500'
    await seek.trigger('input')
    expect(seek.attributes('aria-valuetext')).toBe('1:40 / 3:20')
    expect(currentTime).toBe(100)

    wrapper.unmount()
  })
})
