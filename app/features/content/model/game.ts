/** 游戏资源的平台与架构，与后端 GamePlatform / GameArchitecture 及表上的约束一一对应。 */
export const GAME_PLATFORMS = ['WINDOWS', 'MACOS', 'LINUX', 'ANDROID', 'IOS', 'WEB', 'OTHER'] as const
export type GamePlatform = typeof GAME_PLATFORMS[number]

/** ANY 表示不区分架构 */
export const GAME_ARCHITECTURES = ['ANY', 'X86', 'X64', 'ARM', 'ARM64'] as const
export type GameArchitecture = typeof GAME_ARCHITECTURES[number]

export function isGamePlatform(value: string): value is GamePlatform {
  return (GAME_PLATFORMS as readonly string[]).includes(value)
}

export function isGameArchitecture(value: string): value is GameArchitecture {
  return (GAME_ARCHITECTURES as readonly string[]).includes(value)
}

/** 与后端 GameContentPreparer 的上限一致 */
export const GAME_LIMITS = {
  releases: 20,
  packagesPerRelease: 20,
  packages: 100,
  linksPerRelease: 10
} as const

/** 文件名里独立的词：前后不是字母或数字。\b 会把下划线算进词里，Game_x64 就认不出来 */
function word(pattern: string): RegExp {
  return new RegExp(`(?:^|[^a-z0-9])(?:${pattern})(?![a-z0-9])`)
}

type InferenceRule<T> = readonly [T, readonly RegExp[]]

/** 按顺序取第一条命中的规则：x86_64 要先于 x86 判成 X64 */
const PLATFORM_RULES: ReadonlyArray<InferenceRule<GamePlatform>> = [
  ['ANDROID', [/android|\.apk$/]],
  ['IOS', [/iphone|ipad|\.ipa$/, word('ios')]],
  ['LINUX', [/linux|appimage|\.deb$/]],
  ['MACOS', [/macos|osx|\.dmg$/, word('mac')]],
  ['WINDOWS', [/windows|\.exe$/, word('win(?:32|64|arm(?:64)?)?|pc')]]
]

const ARCHITECTURE_RULES: ReadonlyArray<InferenceRule<GameArchitecture>> = [
  ['ARM64', [/arm64|aarch64/]],
  ['ARM', [word('(?:win)?arm')]],
  ['X64', [/x86[_-]?64|amd64|win(?:dows)?64|64-?bit|64位/, word('x64')]],
  ['X86', [/win(?:dows)?32|i[3-6]86|32-?bit|32位/, word('x86')]]
]

function infer<T>(rules: ReadonlyArray<InferenceRule<T>>, fileName: string, fallback: T): T {
  const text = fileName.trim().toLowerCase()
  return rules.find(([, patterns]) => patterns.some(pattern => pattern.test(text)))?.[0] ?? fallback
}

/**
 * 从文件名推断平台：老站的包平台一律记作「其他」，文件名里却常写着 Windows64、【Mac】、PC；
 * 投稿时选好文件也先按这个预填，作者再改。只看文件名，不看地址（存储域名会误判）。推断不出就是 OTHER。
 */
export function inferGamePlatform(fileName: string): GamePlatform {
  return infer(PLATFORM_RULES, fileName, 'OTHER')
}

export function inferGameArchitecture(fileName: string): GameArchitecture {
  return infer(ARCHITECTURE_RULES, fileName, 'ANY')
}

/** 老站上传的文件名前面带着上传时间（如 20240105145956227-，有的叠了两层），给读者看时去掉 */
export function readablePackageName(fileName: string): string {
  return fileName.replace(/^(?:\d{14,17}-)+/, '') || fileName
}

/** 常见网盘与发布站的名称：粘贴链接时预填名称，读者看到的也更好认。条目放行自身及子域名。 */
const KNOWN_LINK_HOSTS: ReadonlyArray<readonly [string, string]> = [
  ['pan.baidu.com', '百度网盘'], ['yun.baidu.com', '百度网盘'], ['alipan.com', '阿里云盘'], ['aliyundrive.com', '阿里云盘'],
  ['pan.quark.cn', '夸克网盘'], ['123pan.com', '123 云盘'], ['123pan.cn', '123 云盘'], ['123684.com', '123 云盘'],
  ['123865.com', '123 云盘'], ['123912.com', '123 云盘'], ['lanzoux.com', '蓝奏云'], ['lanzoui.com', '蓝奏云'],
  ['lanzouw.com', '蓝奏云'], ['lanzouo.com', '蓝奏云'], ['lanzoul.com', '蓝奏云'], ['lanzouq.com', '蓝奏云'],
  ['cloud.189.cn', '天翼云盘'], ['pan.xunlei.com', '迅雷云盘'], ['drive.uc.cn', 'UC 网盘'], ['caiyun.139.com', '移动云盘'],
  ['yun.139.com', '移动云盘'], ['share.weiyun.com', '微云'], ['drive.google.com', 'Google Drive'],
  ['onedrive.live.com', 'OneDrive'], ['1drv.ms', 'OneDrive'], ['sharepoint.com', 'OneDrive'], ['dropbox.com', 'Dropbox'],
  ['mega.nz', 'MEGA'], ['github.com', 'GitHub'], ['itch.io', 'itch.io'], ['gamejolt.com', 'Game Jolt'],
  ['modrinth.com', 'Modrinth'], ['gamebanana.com', 'GameBanana'], ['store.steampowered.com', 'Steam']
]

/** 内置的网盘域名白名单，与后端 DownloadLinkHosts.DEFAULTS 一致；站点设置留空时生效 */
export const DEFAULT_LINK_HOSTS: readonly string[] = KNOWN_LINK_HOSTS.map(([host]) => host)

function matchesHost(host: string, entry: string): boolean {
  return host === entry || host.endsWith(`.${entry}`)
}

export function knownLinkHostName(host: string): string {
  const normalized = host.toLowerCase().replace(/\.$/, '')
  return KNOWN_LINK_HOSTS.find(([entry]) => matchesHost(normalized, entry))?.[1] ?? ''
}

/** 白名单为空（站点设置还没取到）时只做 https 校验，放行与否以后端为准 */
export function isAllowedLinkHost(host: string, allowed: readonly string[]): boolean {
  if (!allowed.length) return true
  const normalized = host.toLowerCase().replace(/\.$/, '')
  return allowed.some(entry => matchesHost(normalized, entry))
}

/** 只认 https 且不带用户信息的地址（https://白名单域名@别的站 是常见的钓鱼写法） */
export function linkHost(url: string): string | null {
  let parsed: URL
  try {
    parsed = new URL(url.trim())
  } catch {
    return null
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password || !parsed.hostname) return null
  return parsed.hostname.toLowerCase()
}
