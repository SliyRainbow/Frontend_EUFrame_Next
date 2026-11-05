import { afterEach, describe, expect, it } from 'vitest'
import { defaultPublicSettings, normalizePublicSettings, useSiteSettings } from '../../app/composables/system/useSiteSettings'
import { useUploadPolicy } from '../../app/composables/system/useUploadPolicy'
import {
  UPLOAD_CATEGORIES,
  acceptAttribute,
  checkUpload,
  defaultUploadRules,
  fileExtension,
  normalizeUploadRules,
  uploadCategoryOfMediaKind,
  uploadSizeLabel
} from '../../app/utils/upload-policy'

const MB = 1024 * 1024

describe('upload policy helpers', () => {
  it('ships a default rule for every category the server knows', () => {
    const defaults = defaultUploadRules()

    expect(Object.keys(defaults)).toEqual([...UPLOAD_CATEGORIES])
    expect(defaults.archive).toEqual({ extensions: ['zip', '7z', 'rar', 'apk'], maxBytes: 2 * 1024 * MB })
    expect(defaults.siteImage).toEqual(defaults.image)
  })

  it('falls back per category when the server sends something odd', () => {
    const rules = normalizeUploadRules({
      image: { extensions: ['PNG', '', 7, 'webp'], maxBytes: 30 * MB },
      video: { extensions: 'mp4', maxBytes: -1 },
      archive: { extensions: [], maxBytes: 10 * MB }
    })

    expect(rules.image).toEqual({ extensions: ['png', 'webp'], maxBytes: 30 * MB })
    expect(rules.video).toEqual(defaultUploadRules().video)
    expect(rules.archive).toEqual({ extensions: [], maxBytes: 10 * MB })
    expect(rules.audio).toEqual(defaultUploadRules().audio)
    expect(normalizeUploadRules(null)).toEqual(defaultUploadRules())
  })

  it('reads extensions the same way the server does', () => {
    expect(fileExtension('Game-Win64.ZIP')).toBe('zip')
    expect(fileExtension('lyrics.lrc')).toBe('lrc')
    expect(fileExtension('README')).toBe('')
    expect(fileExtension('trailing.')).toBe('')
    expect(fileExtension('odd.ext-with-dash')).toBe('')
  })

  it('tells why a file cannot be uploaded', () => {
    const rule = { extensions: ['png'], maxBytes: MB }

    expect(checkUpload({ name: 'a.png', size: MB }, rule)).toBeNull()
    expect(checkUpload({ name: 'a.jpg', size: 1 }, rule)).toBe('extension')
    expect(checkUpload({ name: 'a.png', size: MB + 1 }, rule)).toBe('size')
    expect(checkUpload({ name: 'a.png', size: 1 }, { extensions: [], maxBytes: MB })).toBe('closed')
  })

  it('builds accept attributes from extensions and labels sizes like the server', () => {
    expect(acceptAttribute({ extensions: ['7z', 'rar'], maxBytes: 1 })).toBe('.7z,.rar')
    expect(uploadSizeLabel(25 * MB)).toBe('25 MB')
    expect(uploadSizeLabel(2048 * MB)).toBe('2 GB')
    expect(uploadSizeLabel(1536 * MB)).toBe('1536 MB')
  })

  it('maps media kinds to upload categories', () => {
    expect(uploadCategoryOfMediaKind('ARCHIVE')).toBe('archive')
    expect(uploadCategoryOfMediaKind('DOCUMENT')).toBe('document')
    expect(uploadCategoryOfMediaKind('OTHER')).toBeNull()
  })

  it('keeps the upload rules when normalizing public settings', () => {
    expect(normalizePublicSettings({}).upload).toEqual(defaultUploadRules())
    expect(defaultPublicSettings().upload).toEqual(defaultUploadRules())
  })

  it('shares image formats and size with avatars and banners even if an old separate rule is supplied', () => {
    const rules = normalizeUploadRules({
      image: { extensions: ['png'], maxBytes: 1024 * MB },
      siteImage: { extensions: ['jpg'], maxBytes: MB }
    })
    expect(rules.siteImage).toEqual(rules.image)
    expect(checkUpload({ name: 'banner.png', size: 1024 * MB }, rules.siteImage)).toBeNull()
    expect(checkUpload({ name: 'banner.png', size: 1024 * MB + 1 }, rules.siteImage)).toBe('size')
    expect(checkUpload({ name: 'avatar.jpg', size: 1 }, rules.siteImage)).toBe('extension')
  })
})

describe('useUploadPolicy', () => {
  afterEach(() => {
    useSiteSettings().settings.value = defaultPublicSettings()
  })

  it('describes the rules and explains rejections with the file name', () => {
    useSiteSettings().settings.value = normalizePublicSettings({
      upload: { archive: { extensions: ['zip', '7z'], maxBytes: 3 * 1024 * MB } }
    })
    const policy = useUploadPolicy()

    expect(policy.accept('archive')).toBe('.zip,.7z')
    expect(policy.hint('archive')).toBe('支持 zip和7z，单个不超过 3 GB')
    expect(policy.problem({ name: 'setup.exe', size: 1 }, 'archive')).toBe('「setup.exe」的格式不支持，这里可以上传 zip和7z')
    expect(policy.problem({ name: 'big.zip', size: 4 * 1024 * MB }, 'archive')).toBe('「big.zip」超过了 3 GB 的上限')
    expect(policy.problem({ name: 'ok.zip', size: 1 }, 'archive')).toBe('')
  })

  it('says so when the site closed a category', () => {
    useSiteSettings().settings.value = normalizePublicSettings({ upload: { video: { extensions: [], maxBytes: MB } } })
    const policy = useUploadPolicy()

    expect(policy.closed('video')).toBe(true)
    expect(policy.hint('video')).toBe('站点暂未开放这类文件的上传')
    expect(policy.problem({ name: 'a.mp4', size: 1 }, 'video')).toBe('站点暂未开放这类文件的上传')
  })
})
