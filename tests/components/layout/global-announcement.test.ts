import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { resetNuxtAppMock, useState } from '#imports'
import GlobalAnnouncement from '../../../app/components/layout/GlobalAnnouncement.vue'
import { defaultPublicSettings } from '../../../app/composables/system/useSiteSettings'
import type { PublicSiteSettings } from '../../../app/types/system'

const global = {
  stubs: {
    UIcon: {
      props: ['name'],
      template: '<span :data-icon="name" />'
    }
  }
}

function setAnnouncement(text: string, level: 'info' | 'warning' | 'critical' = 'info', enabled = true) {
  const settings = defaultPublicSettings()
  settings.announcement = {
    maintenanceMode: false,
    maintenanceNotice: '',
    announcementEnabled: enabled,
    announcementText: text,
    announcementLevel: level
  }
  useState<PublicSiteSettings>('site-settings').value = settings
}

describe('GlobalAnnouncement', () => {
  beforeEach(() => {
    document.cookie = 'euframe_announcement_dismissed=; Path=/; Max-Age=0'
    resetNuxtAppMock()
  })

  it('dismisses the current announcement on close click, persists via cookie, and reappears when content changes', async () => {
    setAnnouncement('系统维护通知：今晚 23:00 例行升级', 'warning')

    const wrapper = mount(GlobalAnnouncement, { global })
    const banner = wrapper.get('[data-testid="global-announcement"]')
    expect(banner.text()).toBe('系统维护通知：今晚 23:00 例行升级')
    expect(banner.attributes('data-level')).toBe('warning')

    const closeBtn = wrapper.get('[data-testid="global-announcement-close"]')
    expect(closeBtn.attributes('aria-label')).toBe('关闭公告')
    await closeBtn.trigger('click')

    expect(wrapper.find('[data-testid="global-announcement"]').exists()).toBe(false)
    expect(document.cookie).toMatch(/euframe_announcement_dismissed=[0-9a-f]{8}/)
    wrapper.unmount()

    // 新应用实例（模拟整页刷新）：读取 cookie 后同一条公告仍保持收起
    resetNuxtAppMock()
    setAnnouncement('系统维护通知：今晚 23:00 例行升级', 'warning')
    const reloaded = mount(GlobalAnnouncement, { global })
    expect(reloaded.find('[data-testid="global-announcement"]').exists()).toBe(false)

    // 管理员更新公告文案或级别后，新公告自动重新展示
    setAnnouncement('系统升级已完成，感谢等待！', 'info')
    await nextTick()
    expect(reloaded.get('[data-testid="global-announcement"]').text()).toBe('系统升级已完成，感谢等待！')
    expect(reloaded.get('[data-testid="global-announcement"]').attributes('data-level')).toBe('info')
  })
})
