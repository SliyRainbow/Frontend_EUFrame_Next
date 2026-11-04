import { describe, expect, it } from 'vitest'
import {
  DEFAULT_LINK_HOSTS,
  inferGameArchitecture,
  inferGamePlatform,
  isAllowedLinkHost,
  knownLinkHostName,
  linkHost,
  readablePackageName
} from '../../app/features/content/model/game'

describe('game platform inference', () => {
  it.each([
    ['MyGame-Win64.zip', 'WINDOWS', 'X64'],
    ['game_windows_x86.7z', 'WINDOWS', 'X86'],
    ['Game-WinARM64.zip', 'WINDOWS', 'ARM64'],
    ['game-release.apk', 'ANDROID', 'ANY'],
    ['game-android-arm64.zip', 'ANDROID', 'ARM64'],
    ['Game-macOS.zip', 'MACOS', 'ANY'],
    ['game-linux-x86_64.tar', 'LINUX', 'X64'],
    ['中文补丁.rar', 'OTHER', 'ANY'],
    ['Hearthswarming-Heat-Windows64.zip', 'WINDOWS', 'X64'],
    ['【Win32】PPCP_V1.0.0.zip', 'WINDOWS', 'X86'],
    ['Pony-Waifu-Sim-WinARM-6.2.2.2.zip', 'WINDOWS', 'ARM'],
    ['Night-Haze-Castle-PC-0.11.zip', 'WINDOWS', 'ANY'],
    ['ponyvania-installer-win-202.zip', 'WINDOWS', 'ANY'],
    ['【Mac】Pink-Marmalade-Mac.app_.zip', 'MACOS', 'ANY'],
    ['Hearthswarming-Heat-OSX.zip', 'MACOS', 'ANY'],
    ['BFE-OldAndroid-Chinese-1.6.zip', 'ANDROID', 'ANY'],
    ['游戏-64位.7z', 'OTHER', 'X64'],
    ['Twinkle-Macro-Epic.zip', 'OTHER', 'ANY']
  ])('reads %s as %s / %s', (fileName, platform, architecture) => {
    expect(inferGamePlatform(fileName)).toBe(platform)
    expect(inferGameArchitecture(fileName)).toBe(architecture)
  })
})

describe('readablePackageName', () => {
  it.each([
    ['20240105145956227-【Windows】Pink-Marmalade.zip', '【Windows】Pink-Marmalade.zip'],
    ['20231012092141184-20231005193405521-luna-game合集.zip', 'luna-game合集.zip'],
    ['2024-release-win64.zip', '2024-release-win64.zip'],
    ['20240105145956227-', '20240105145956227-']
  ])('shows %s as %s', (fileName, readable) => {
    expect(readablePackageName(fileName)).toBe(readable)
  })
})

describe('game download link hosts', () => {
  it('accepts only https addresses without user info', () => {
    expect(linkHost('https://Pan.Baidu.com/s/1abc?pwd=x')).toBe('pan.baidu.com')
    expect(linkHost(' https://mega.nz/file/abc ')).toBe('mega.nz')
    expect(linkHost('http://pan.baidu.com/s/1')).toBeNull()
    expect(linkHost('https://pan.baidu.com@evil.example/')).toBeNull()
    expect(linkHost('javascript:alert(1)')).toBeNull()
    expect(linkHost('not a url')).toBeNull()
  })

  it('allows listed hosts and their subdomains, but not look-alikes', () => {
    const allowed = ['pan.baidu.com', 'mega.nz']
    expect(isAllowedLinkHost('pan.baidu.com', allowed)).toBe(true)
    expect(isAllowedLinkHost('www.mega.nz.', allowed)).toBe(true)
    expect(isAllowedLinkHost('notmega.nz', allowed)).toBe(false)
    expect(isAllowedLinkHost('pan.baidu.com.evil.example', allowed)).toBe(false)
    expect(isAllowedLinkHost('anything.example', [])).toBe(true)
  })

  it('names well-known cloud drives', () => {
    expect(knownLinkHostName('pan.baidu.com')).toBe('百度网盘')
    expect(knownLinkHostName('www.123pan.com')).toBe('123 云盘')
    expect(knownLinkHostName('files.example.com')).toBe('')
  })

  it('ships a built-in whitelist without duplicates', () => {
    expect(DEFAULT_LINK_HOSTS).toContain('pan.baidu.com')
    expect(new Set(DEFAULT_LINK_HOSTS).size).toBe(DEFAULT_LINK_HOSTS.length)
    expect(DEFAULT_LINK_HOSTS.every(host => host === host.toLowerCase() && !host.includes('/'))).toBe(true)
  })
})
