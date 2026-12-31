import { DANMAKU_MAX_LENGTH } from './danmakuText'

export type DanmakuMode = 0 | 1 | 2
export type DanmakuDisplayArea = 25 | 50 | 75 | 100

export interface DanmakuShieldRules {
  allowScroll: boolean
  allowTop: boolean
  allowBottom: boolean
  keywords: string[]
  regexes: string[]
}

export interface DanmakuDisplaySettings {
  opacity: number
  speed: number
  fontSize: number
  displayArea: DanmakuDisplayArea
}

export interface DanmakuPreferences {
  shield: DanmakuShieldRules
  display: DanmakuDisplaySettings
}

export type DanmakuRegexErrorCode = 'empty' | 'too_long' | 'unsafe' | 'invalid'

export type DanmakuRegexValidationResult
  = | { ok: true, pattern: string, regex: RegExp }
    | { ok: false, error: DanmakuRegexErrorCode }

export const DANMAKU_MAX_KEYWORD_LENGTH = 50
export const DANMAKU_MAX_KEYWORDS = 50
export const DANMAKU_MAX_REGEX_LENGTH = 80
export const DANMAKU_MAX_REGEXES = 20

export const DANMAKU_OPACITY_RANGE = { min: 0.1, max: 1, step: 0.05 } as const
export const DANMAKU_SPEED_RANGE = { min: 1, max: 10, step: 1 } as const
export const DANMAKU_FONT_SIZE_RANGE = { min: 14, max: 36, step: 2 } as const
export const DANMAKU_DISPLAY_AREA_OPTIONS: readonly DanmakuDisplayArea[] = [25, 50, 75, 100]

export const DEFAULT_DANMAKU_PREFERENCES: Readonly<DanmakuPreferences> = {
  shield: {
    allowScroll: true,
    allowTop: true,
    allowBottom: true,
    keywords: [],
    regexes: []
  },
  display: {
    opacity: 1,
    speed: 5,
    fontSize: 22,
    displayArea: 100
  }
}

export function createDefaultDanmakuPreferences(): DanmakuPreferences {
  return {
    shield: {
      allowScroll: DEFAULT_DANMAKU_PREFERENCES.shield.allowScroll,
      allowTop: DEFAULT_DANMAKU_PREFERENCES.shield.allowTop,
      allowBottom: DEFAULT_DANMAKU_PREFERENCES.shield.allowBottom,
      keywords: [],
      regexes: []
    },
    display: {
      opacity: DEFAULT_DANMAKU_PREFERENCES.display.opacity,
      speed: DEFAULT_DANMAKU_PREFERENCES.display.speed,
      fontSize: DEFAULT_DANMAKU_PREFERENCES.display.fontSize,
      displayArea: DEFAULT_DANMAKU_PREFERENCES.display.displayArea
    }
  }
}

/**
 * Heuristic check for common ReDoS / catastrophic backtracking patterns before constructing RegExp.
 * Rejects nested quantifiers (e.g. `(a+)+`, `(a*)*`, `([a-z]+){2,}`), backreferences (`\1`),
 * and overly large repetition bounds (e.g. `{100,}`).
 */
function hasUnsafeRegexConstruct(pattern: string): boolean {
  // Reject backreferences like \1 .. \9 which can trigger exponential backtracking.
  if (/\\[1-9]/.test(pattern)) return true

  // Reject huge explicit repetition counts like {50} or {10,100}.
  const braceQuantifier = /\{(\d+)(?:,(\d*))?\}/g
  for (const match of pattern.matchAll(braceQuantifier)) {
    const min = Number(match[1])
    const max = match[2] ? Number(match[2]) : min
    if (min > 20 || max > 20) return true
  }

  // Track group stack to detect a quantified group that itself contains a quantifier or alternation with quantifier.
  const groupHasQuantifier: boolean[] = []
  let inCharClass = false
  let escaped = false
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i]!
    if (escaped) {
      escaped = false
      continue
    }
    if (ch === '\\') {
      escaped = true
      continue
    }
    if (ch === '[' && !inCharClass) {
      inCharClass = true
      continue
    }
    if (ch === ']' && inCharClass) {
      inCharClass = false
      continue
    }
    if (inCharClass) continue

    if (ch === '(') {
      groupHasQuantifier.push(false)
      continue
    }
    if (ch === ')') {
      const innerHadQuantifier = groupHasQuantifier.pop() ?? false
      const next = pattern[i + 1]
      const groupQuantified = next === '+' || next === '*' || next === '?' || next === '{'
      if (groupQuantified && innerHadQuantifier) {
        return true
      }
      if ((groupQuantified || innerHadQuantifier) && groupHasQuantifier.length > 0) {
        groupHasQuantifier[groupHasQuantifier.length - 1] = true
      }
      continue
    }
    if (ch === '+' || ch === '*' || ch === '{') {
      if (groupHasQuantifier.length > 0) {
        groupHasQuantifier[groupHasQuantifier.length - 1] = true
      }
      // Adjacent quantifiers outside lazy `?` (e.g. `a++`, `a*+`) are invalid/unsafe.
      const prev = pattern[i - 1]
      if (prev === '+' || prev === '*') return true
    }
  }

  return false
}

export function validateDanmakuRegex(rawPattern: string): DanmakuRegexValidationResult {
  const pattern = rawPattern.trim()
  if (!pattern) return { ok: false, error: 'empty' }
  if (pattern.length > DANMAKU_MAX_REGEX_LENGTH) return { ok: false, error: 'too_long' }
  if (hasUnsafeRegexConstruct(pattern)) return { ok: false, error: 'unsafe' }

  try {
    const regex = new RegExp(pattern, 'i')
    return { ok: true, pattern, regex }
  } catch {
    return { ok: false, error: 'invalid' }
  }
}

export function compileDanmakuRegexes(patterns: readonly string[]): RegExp[] {
  const compiled: RegExp[] = []
  for (const pattern of patterns) {
    const result = validateDanmakuRegex(pattern)
    if (result.ok) compiled.push(result.regex)
  }
  return compiled
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.min(max, Math.max(min, value))
}

function normalizeDisplayArea(value: unknown): DanmakuDisplayArea {
  if (value === 25 || value === 50 || value === 75 || value === 100) return value
  return DEFAULT_DANMAKU_PREFERENCES.display.displayArea
}

function normalizeKeywordList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const result: string[] = []
  for (const item of raw) {
    if (typeof item !== 'string') continue
    const trimmed = item.trim().slice(0, DANMAKU_MAX_KEYWORD_LENGTH)
    if (!trimmed) continue
    const key = trimmed.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(trimmed)
    if (result.length >= DANMAKU_MAX_KEYWORDS) break
  }
  return result
}

function normalizeRegexList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const result: string[] = []
  for (const item of raw) {
    if (typeof item !== 'string') continue
    const validated = validateDanmakuRegex(item)
    if (!validated.ok || seen.has(validated.pattern)) continue
    seen.add(validated.pattern)
    result.push(validated.pattern)
    if (result.length >= DANMAKU_MAX_REGEXES) break
  }
  return result
}

export function normalizeDanmakuPreferences(raw: unknown): DanmakuPreferences {
  const defaults = createDefaultDanmakuPreferences()
  if (!raw || typeof raw !== 'object') return defaults
  const obj = raw as Record<string, unknown>
  const rawShield = (obj.shield && typeof obj.shield === 'object') ? obj.shield as Record<string, unknown> : {}
  const rawDisplay = (obj.display && typeof obj.display === 'object') ? obj.display as Record<string, unknown> : {}

  return {
    shield: {
      allowScroll: typeof rawShield.allowScroll === 'boolean' ? rawShield.allowScroll : defaults.shield.allowScroll,
      allowTop: typeof rawShield.allowTop === 'boolean' ? rawShield.allowTop : defaults.shield.allowTop,
      allowBottom: typeof rawShield.allowBottom === 'boolean' ? rawShield.allowBottom : defaults.shield.allowBottom,
      keywords: normalizeKeywordList(rawShield.keywords),
      regexes: normalizeRegexList(rawShield.regexes)
    },
    display: {
      opacity: Math.round(clampNumber(rawDisplay.opacity, DANMAKU_OPACITY_RANGE.min, DANMAKU_OPACITY_RANGE.max, defaults.display.opacity) * 100) / 100,
      speed: Math.round(clampNumber(rawDisplay.speed, DANMAKU_SPEED_RANGE.min, DANMAKU_SPEED_RANGE.max, defaults.display.speed)),
      fontSize: Math.round(clampNumber(rawDisplay.fontSize, DANMAKU_FONT_SIZE_RANGE.min, DANMAKU_FONT_SIZE_RANGE.max, defaults.display.fontSize)),
      displayArea: normalizeDisplayArea(rawDisplay.displayArea)
    }
  }
}

export function getAllowedDanmakuModes(shield: DanmakuShieldRules): DanmakuMode[] {
  const modes: DanmakuMode[] = []
  if (shield.allowScroll) modes.push(0)
  if (shield.allowTop) modes.push(1)
  if (shield.allowBottom) modes.push(2)
  return modes
}

export function displayAreaToMargin(displayArea: DanmakuDisplayArea): [number, `${number}%`] {
  switch (displayArea) {
    case 25: return [10, '75%']
    case 50: return [10, '50%']
    case 75: return [10, '25%']
    case 100:
    default: return [10, '10%']
  }
}

export function shouldAllowDanmaku(
  danmaku: { text?: string, mode?: number },
  preferences: DanmakuPreferences,
  compiledRegexes?: readonly RegExp[]
): boolean {
  const mode = danmaku.mode === 1 ? 1 : danmaku.mode === 2 ? 2 : 0
  if (mode === 0 && !preferences.shield.allowScroll) return false
  if (mode === 1 && !preferences.shield.allowTop) return false
  if (mode === 2 && !preferences.shield.allowBottom) return false

  const text = typeof danmaku.text === 'string' ? danmaku.text.slice(0, DANMAKU_MAX_LENGTH * 2) : ''
  if (!text) return true

  if (preferences.shield.keywords.length > 0) {
    const lower = text.toLowerCase()
    for (const keyword of preferences.shield.keywords) {
      if (keyword && lower.includes(keyword.toLowerCase())) return false
    }
  }

  const regexList = compiledRegexes ?? compileDanmakuRegexes(preferences.shield.regexes)
  for (const regex of regexList) {
    try {
      if (regex.test(text)) return false
    } catch {
      // Defensive guard: ignore malformed or interrupted regex execution.
    }
  }

  return true
}

export function formatDanmakuTime(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0
  const hours = Math.floor(safe / 3600)
  const minutes = Math.floor((safe % 3600) / 60)
  const secs = safe % 60
  const mm = String(minutes).padStart(2, '0')
  const ss = String(secs).padStart(2, '0')
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`
}
