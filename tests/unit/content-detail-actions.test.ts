/**
 * 五类作品详情页的动作工具栏必须长一样。
 *
 * 回归背景：只有 createEmptyVideoDetail 预置了动作，其余四类是 `actions: []`，
 * 于是 ArticleActionRail 走进 `loading && !actions.length` 的骨架圆圈分支——
 * 同一个工具栏在视频页显示真实图标、在游戏/图集/文学/音乐页显示占位圆。
 */
import { describe, expect, it } from 'vitest'
import { createEmptyVideoDetail } from '../../app/features/content/model/video-detail'
import { createEmptyMusicDetail } from '../../app/features/content/model/music-detail'
import { createEmptyGalleryDetail } from '../../app/features/content/model/gallery-detail'
import { createEmptyLiteratureDetail } from '../../app/features/content/model/literature-detail'
import { createEmptyGameDetail } from '../../app/features/content/model/game-detail'
import { CONTENT_ACTION_DESCRIPTORS } from '../../app/features/content/model/article-view'
import { buildContentActions } from '../../app/features/content/presentation/content-detail-presentation'
import type { ContentArticleDetail } from '../../app/features/content/model/content-article'

const EMPTY_DETAILS = {
  video: createEmptyVideoDetail('1'),
  music: createEmptyMusicDetail('1'),
  gallery: createEmptyGalleryDetail('1'),
  literature: createEmptyLiteratureDetail('1'),
  game: createEmptyGameDetail('1')
}

const EXPECTED_KEYS = ['like', 'favorite', 'comment', 'share']

describe('content detail action rail', () => {
  it('seeds the same placeholder actions for every content type', () => {
    for (const [type, detail] of Object.entries(EMPTY_DETAILS)) {
      expect(detail.actions.map(action => action.key), type).toEqual(EXPECTED_KEYS)
      // 图标必须已就位：ActionRail 只把计数渲染成骨架条，避免加载完成时图标跳变。
      expect(detail.actions.every(action => Boolean(action.icon)), type).toBe(true)
      expect(detail.actions.every(action => action.count === undefined), type).toBe(true)
    }
  })

  it('never hands ActionRail an empty list, which would fall back to placeholder circles', () => {
    for (const [type, detail] of Object.entries(EMPTY_DETAILS)) {
      expect(detail.actions.length, type).toBeGreaterThan(0)
    }
  })

  it('gives each empty detail its own array so one page cannot mutate another', () => {
    const first = createEmptyGameDetail('1')
    const second = createEmptyGameDetail('2')
    first.actions[0]!.count = '99'

    expect(second.actions[0]!.count).toBeUndefined()
    expect(CONTENT_ACTION_DESCRIPTORS[0]!.count).toBeUndefined()
  })

  it('builds loaded actions from the same descriptors, so icons cannot drift from the placeholders', () => {
    const article = {
      stats: { likes: 12, favorites: 3, comments: 45, views: 0 }
    } as unknown as ContentArticleDetail

    const loaded = buildContentActions(article)
    expect(loaded.map(action => action.key)).toEqual(EXPECTED_KEYS)
    expect(loaded.map(action => action.icon)).toEqual(EMPTY_DETAILS.game.actions.map(action => action.icon))
    expect(loaded.find(action => action.key === 'like')?.count).toBe('12')
    expect(loaded.find(action => action.key === 'comment')?.count).toBe('45')
    // share 不是计数动作，不该被塞进计数。
    expect(loaded.find(action => action.key === 'share')?.count).toBeUndefined()
  })

  it('appends download only when the work actually has downloadable resources', () => {
    const article = {
      stats: { likes: 0, favorites: 0, comments: 0, views: 0 }
    } as unknown as ContentArticleDetail

    expect(buildContentActions(article, false).map(a => a.key)).toEqual(EXPECTED_KEYS)
    expect(buildContentActions(article, true).map(a => a.key)).toEqual([...EXPECTED_KEYS, 'download'])
  })
})
