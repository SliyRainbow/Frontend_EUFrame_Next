import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import { useI18n } from '#imports'
import ContentTaxonomyList from '../../../app/components/content/detail/ContentTaxonomyList.vue'

const global = { stubs: { NuxtLink: { props: ['to'], template: '<a :href="`${to.path}?category=${to.query.category}`"><slot /></a>' } } }
const terms = [
  { dimensionKey: 'genre', dimensionNameZh: '游戏类型', dimensionNameEn: 'Genre', termId: '1', termKey: 'rpg', termNameZh: '角色扮演', termNameEn: 'Role-playing' },
  { dimensionKey: 'genre', dimensionNameZh: '游戏类型', dimensionNameEn: 'Genre', termId: '2', termKey: 'puzzle', termNameZh: '益智', termNameEn: '' }
]

describe('content taxonomy list', () => {
  afterEach(() => { useI18n().locale.value = 'zh-CN' })

  it('links each category back to the section filtered by it', () => {
    const links = mount(ContentTaxonomyList, { props: { terms, sectionPath: '/games' }, global }).findAll('a')
    expect(links.map(link => [link.text(), link.attributes('href')])).toEqual([
      ['角色扮演', '/games?category=rpg'],
      ['益智', '/games?category=puzzle']
    ])
  })

  it('uses English names when they exist and falls back to Chinese otherwise', () => {
    useI18n().locale.value = 'en-US'
    const wrapper = mount(ContentTaxonomyList, { props: { terms, sectionPath: '/video' }, global })
    expect(wrapper.findAll('a').map(link => link.text())).toEqual(['Role-playing', '益智'])
  })
})
