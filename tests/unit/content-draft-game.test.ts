import { describe, expect, it } from 'vitest'
import { mapEditableArticle } from '../../app/features/content/api/authoring'
import {
  createContentDraft,
  createGameDownloadLink,
  createGamePackage,
  createGameRelease,
  createGameShowcaseMedia,
  serializeContentDraft,
  validateContentDraft,
  type GameContentDraft,
  type GameReleaseDraft
} from '../../app/features/content/model/draft'
import { GAME_LIMITS } from '../../app/features/content/model/game'

function gameDraft(): GameContentDraft {
  const draft = createContentDraft('GAME')
  if (draft.type !== 'GAME') throw new Error('invalid fixture')
  draft.title = '星之旅途'
  return draft
}

function release(overrides: Partial<GameReleaseDraft> = {}): GameReleaseDraft {
  return { ...createGameRelease(), ...overrides }
}

function link(url: string, overrides: Partial<ReturnType<typeof createGameDownloadLink>> = {}) {
  return { ...createGameDownloadLink(), label: '网盘', url, ...overrides }
}

describe('game drafts', () => {
  it('starts with one empty release so authors can add downloads right away', () => {
    const draft = gameDraft()

    expect(draft.game).toMatchObject({ developer: '', engine: '', releaseDate: '' })
    expect(draft.game.releases).toHaveLength(1)
    expect(draft.game.releases[0]).toMatchObject({ versionName: '', packages: [], links: [] })
  })

  it('gives every new item its own key so reordering never mixes rows up', () => {
    const keys = [createGameRelease(), createGameRelease(), createGamePackage('1'), createGameDownloadLink()].map(item => item.key)

    expect(new Set(keys).size).toBe(keys.length)
  })

  it('saves an empty draft but needs a file or a link to submit', () => {
    const draft = gameDraft()

    expect(validateContentDraft(draft, 'draft').valid).toBe(true)
    expect(validateContentDraft(draft, 'submit').issues).toContainEqual({ path: 'game.releases', code: 'required' })

    draft.game.releases[0]!.links = [link('https://pan.baidu.com/s/1abc')]
    expect(validateContentDraft(draft, 'submit').valid).toBe(true)
  })

  it('treats version names case-insensitively and allows only one unnamed release', () => {
    const draft = gameDraft()
    draft.game.releases = [release({ versionName: 'v1.0' }), release({ versionName: 'V1.0' }), release(), release({ versionName: '  ' })]

    const issues = validateContentDraft(draft, 'draft').issues

    expect(issues).toContainEqual({ path: 'game.releases.1.versionName', code: 'duplicate' })
    expect(issues).toContainEqual({ path: 'game.releases.3.versionName', code: 'duplicate' })
    expect(issues).not.toContainEqual({ path: 'game.releases.2.versionName', code: 'duplicate' })
  })

  it('rejects the same file in two places and packages without a file', () => {
    const draft = gameDraft()
    draft.game.releases = [
      release({ packages: [createGamePackage('301')] }),
      release({ versionName: '2.0', packages: [createGamePackage('301'), createGamePackage()] })
    ]

    const issues = validateContentDraft(draft, 'draft').issues

    expect(issues).toContainEqual({ path: 'game.releases.1.packages.0.assetId', code: 'duplicate' })
    expect(issues).toContainEqual({ path: 'game.releases.1.packages.1.assetId', code: 'required' })
  })

  it.each([
    ['http is not accepted', 'http://pan.baidu.com/s/1', 'invalid'],
    ['user info is a phishing trick', 'https://pan.baidu.com@evil.example/s/1', 'invalid'],
    ['not a url', 'pan.baidu.com/s/1', 'invalid'],
    ['a host outside the whitelist', 'https://files.example.com/game.zip', 'host_not_allowed'],
    ['a look-alike host', 'https://pan.baidu.com.evil.example/s/1', 'host_not_allowed']
  ])('checks link addresses: %s', (_label, url, code) => {
    const draft = gameDraft()
    draft.game.releases[0]!.links = [link(url)]

    const issues = validateContentDraft(draft, 'draft', { linkHosts: ['pan.baidu.com', 'mega.nz'] }).issues

    expect(issues).toContainEqual({ path: 'game.releases.0.links.0.url', code })
  })

  it('accepts subdomains of allowed hosts and leaves the host check to the server before settings load', () => {
    const draft = gameDraft()
    draft.game.releases[0]!.links = [link('https://www.mega.nz/file/abc')]

    expect(validateContentDraft(draft, 'draft', { linkHosts: ['mega.nz'] }).valid).toBe(true)

    draft.game.releases[0]!.links = [link('https://files.example.com/game.zip')]
    expect(validateContentDraft(draft, 'draft').valid).toBe(true)
  })

  it('requires a link name and rejects extraction codes with spaces', () => {
    const draft = gameDraft()
    draft.game.releases[0]!.links = [link('https://pan.baidu.com/s/1', { label: ' ', extractionCode: 'ab cd' })]

    const issues = validateContentDraft(draft, 'draft').issues

    expect(issues).toContainEqual({ path: 'game.releases.0.links.0.label', code: 'required' })
    expect(issues).toContainEqual({ path: 'game.releases.0.links.0.extractionCode', code: 'invalid' })
  })

  it('caps releases, files per release and links per release', () => {
    const draft = gameDraft()
    draft.game.releases = Array.from({ length: GAME_LIMITS.releases + 1 }, (_, index) => release({ versionName: String(index) }))
    draft.game.releases[0]!.packages = Array.from({ length: GAME_LIMITS.packagesPerRelease + 1 }, (_, index) => createGamePackage(String(index + 1)))
    draft.game.releases[1]!.links = Array.from({ length: GAME_LIMITS.linksPerRelease + 1 }, () => link('https://pan.baidu.com/s/1'))

    const issues = validateContentDraft(draft, 'draft').issues

    expect(issues).toContainEqual({ path: 'game.releases', code: 'too_many' })
    expect(issues).toContainEqual({ path: 'game.releases.0.packages', code: 'too_many' })
    expect(issues).toContainEqual({ path: 'game.releases.1.links', code: 'too_many' })
  })

  it('checks text lengths and dates', () => {
    const draft = gameDraft()
    draft.game.developer = '开'.repeat(201)
    draft.game.releaseDate = '2026/08/01'
    draft.game.releases[0]!.notes = '说'.repeat(2001)

    const issues = validateContentDraft(draft, 'draft').issues

    expect(issues).toContainEqual({ path: 'game.developer', code: 'too_long' })
    expect(issues).toContainEqual({ path: 'game.releaseDate', code: 'invalid' })
    expect(issues).toContainEqual({ path: 'game.releases.0.notes', code: 'too_long' })
  })

  it('serializes in display order, keeps ids only for saved items and never sends the list keys', () => {
    const draft = gameDraft()
    draft.game.developer = ' 小工作室 '
    draft.game.releases = [
      release({
        releaseId: '9223372036854775801', versionName: ' 1.1 ', releaseDate: '2026-09-01', notes: ' 修复 ',
        packages: [{ ...createGamePackage('9223372036854775805'), packageId: '41', label: ' 本体 ', platform: 'WINDOWS', architecture: 'X64' }],
        links: [link(' https://pan.baidu.com/s/1abc ', { linkId: '7', extractionCode: ' qwer ' })]
      }),
      release({ packages: [createGamePackage('302')] })
    ]

    const payload = serializeContentDraft(draft, 'PUBLISHED')

    expect(payload).toMatchObject({ type: 'GAME', status: 'PUBLISHED' })
    expect(payload.game).toEqual({
      developer: '小工作室',
      engine: '',
      media: [],
      releases: [
        {
          releaseId: '9223372036854775801', versionName: '1.1', releaseDate: '2026-09-01', notes: '修复', position: 0,
          packages: [{ packageId: '41', assetId: '9223372036854775805', label: '本体', platform: 'WINDOWS', architecture: 'X64', position: 0 }],
          links: [{ linkId: '7', label: '网盘', url: 'https://pan.baidu.com/s/1abc', downloadPolicy: 'ALLOW', extractionCode: 'qwer', platform: 'OTHER', position: 0 }]
        },
        {
          versionName: '', notes: '', position: 1,
          packages: [{ assetId: '302', label: '', platform: 'OTHER', architecture: 'ANY', position: 0 }],
          links: []
        }
      ]
    })
    expect(JSON.stringify(payload)).not.toContain('"key"')
  })

  it('validates and serializes game showcase trailers and screenshots in display order', () => {
    const draft = gameDraft()
    draft.game.media = [
      createGameShowcaseMedia('501', 'VIDEO', ' 实机演示 '),
      createGameShowcaseMedia('502', 'IMAGE', ' 主界面 ')
    ]

    expect(validateContentDraft(draft, 'draft').valid).toBe(true)
    expect(serializeContentDraft(draft, 'DRAFT').game?.media).toEqual([
      { assetId: '501', position: 0, label: '实机演示' },
      { assetId: '502', position: 1, label: '主界面' }
    ])

    draft.game.media = [
      createGameShowcaseMedia('501', 'VIDEO'),
      createGameShowcaseMedia('501', 'IMAGE', '说明'.repeat(51))
    ]
    const issues = validateContentDraft(draft, 'draft').issues
    expect(issues).toContainEqual({ path: 'game.media.1.assetId', code: 'duplicate' })
    expect(issues).toContainEqual({ path: 'game.media.1.label', code: 'too_long' })

    draft.game.media = Array.from({ length: GAME_LIMITS.videos + 1 }, (_, i) => createGameShowcaseMedia(String(600 + i), 'VIDEO'))
    expect(validateContentDraft(draft, 'draft').issues).toContainEqual({ path: 'game.media', code: 'too_many_videos' })
  })
})

describe('editable game articles', () => {
  const base = {
    id: '88', type: 'GAME', status: 'DRAFT' as const, visibility: 'PUBLIC' as const, title: '游戏', summary: null,
    bodyHtml: '<p>介绍</p>', rating: 'GENERAL' as const, version: 2, tags: [], taxonomy: [], cover: null
  }

  /** 编辑器载入的是 { article, rejectionReason, revision }；这些用例只关心作品本身 */
  function editable(article: Parameters<typeof mapEditableArticle>[0]['article']) {
    return { article, rejectionReason: null, revision: null }
  }

  it('maps releases, files and links in position order with keys derived from their ids', () => {
    const draft = mapEditableArticle(editable({
      ...base,
      content: {
        kind: 'GAME', developer: null, engine: 'Godot', releaseDate: '2026-08-01',
        media: [
          { position: 1, label: '战斗画面', source: { id: '702', mimeType: 'image/png' } },
          { position: 0, label: null, source: { id: '701', mimeType: 'video/mp4' } }
        ],
        releases: [
          { id: '12', versionName: '2.0', releaseDate: null, notes: null, position: 1, packages: [], links: [] },
          {
            id: '11', versionName: null, releaseDate: '2026-08-01', notes: '首发', position: 0,
            packages: [
              { id: '22', label: null, platform: 'PLAYSTATION', architecture: 'RISCV', position: 1, source: { id: '602' } },
              { id: '21', label: '本体', platform: 'WINDOWS', architecture: 'X64', position: 0, source: { id: '601' } }
            ],
            links: [{ id: '31', label: '夸克网盘', platform: 'ANDROID', position: 0, url: 'https://pan.quark.cn/s/1', extractionCode: null }]
          }
        ]
      }
    }))

    expect(draft.type).toBe('GAME')
    if (draft.type !== 'GAME') return
    expect(draft.game).toMatchObject({ developer: '', engine: 'Godot', releaseDate: '2026-08-01' })
    expect(draft.game.releases.map(item => [item.key, item.releaseId, item.versionName])).toEqual([
      ['release:11', '11', ''],
      ['release:12', '12', '2.0']
    ])
    expect(draft.game.releases[0]!.packages).toEqual([
      { key: 'package:21', packageId: '21', assetId: '601', label: '本体', platform: 'WINDOWS', architecture: 'X64' },
      { key: 'package:22', packageId: '22', assetId: '602', label: '', platform: 'OTHER', architecture: 'ANY' }
    ])
    expect(draft.game.media).toEqual([
      { key: 'media:701', assetId: '701', kind: 'VIDEO', label: '' },
      { key: 'media:702', assetId: '702', kind: 'IMAGE', label: '战斗画面' }
    ])
    expect(draft.game.releases[0]!.links).toEqual([
      { key: 'link:31', linkId: '31', label: '夸克网盘', url: 'https://pan.quark.cn/s/1', downloadPolicy: 'ALLOW', extractionCode: '', platform: 'ANDROID' }
    ])
  })
})
