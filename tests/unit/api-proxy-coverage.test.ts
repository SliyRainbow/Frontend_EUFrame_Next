import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'

/**
 * Nitro 的 /api 代理是正面白名单（不能 `/api/**` 一刀切，否则 @nuxt/ui 的
 * /api/_nuxt_icon 会被误送到后端）。代价是**后端加了新顶层路径就必须补一条 routeRule**，
 * 否则浏览器拿到的是 Nuxt 自己的 404（"Page not found: /api/xxx"），
 * 看起来像后端没实现，实际请求压根没出前端——`/api/v1/moderation` 就这么漏过一次。
 *
 * 这里直接从后端源码里的 @RequestMapping 反推应有的前缀，杜绝"靠注释提醒"。
 * 只在同一个工作区里能看到后端源码时才跑；单独 clone 前端时自动跳过。
 */
const BACKEND_ROOT = path.resolve(process.cwd(), '../[Backend]euframe-community')
const REQUEST_MAPPING = /@RequestMapping\(\s*(?:value\s*=\s*)?"(\/api\/[^"]+)"/g

function collectJavaFiles(dir: string, out: string[] = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'target' || entry.name === 'node_modules') continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) collectJavaFiles(full, out)
    else if (entry.name.endsWith('Controller.java')) out.push(full)
  }
  return out
}

/** `/api/v1/moderation/reports` → `/api/v1/moderation`；代理规则是按顶层前缀挂的。 */
function topLevelPrefix(mapping: string): string {
  const [, , segment] = mapping.split('/')
  return `/api/${segment}`
}

describe('nitro api proxy whitelist', () => {
  it.skipIf(!fs.existsSync(BACKEND_ROOT))('covers every backend controller prefix', async () => {
    const prefixes = new Set<string>()
    for (const file of collectJavaFiles(BACKEND_ROOT)) {
      const source = fs.readFileSync(file, 'utf8')
      for (const match of source.matchAll(REQUEST_MAPPING)) {
        if (match[1]) prefixes.add(topLevelPrefix(match[1]))
      }
    }
    expect([...prefixes].sort()).toEqual(['/api/oauth', '/api/v1'])

    vi.stubGlobal('defineNuxtConfig', (config: unknown) => config)
    const nuxtConfig = (await import('../../nuxt.config')).default as unknown as {
      routeRules?: Record<string, { proxy?: string }>
    }
    const proxied = new Set(
      Object.keys(nuxtConfig.routeRules ?? {})
        .filter(rule => rule.startsWith('/api/'))
        .map(rule => rule.replace(/\/\*\*$/, ''))
    )

    // /api/ws 走前端直连 wsBase，不经 nitro
    const missing = [...prefixes].filter(prefix => prefix !== '/api/ws' && !proxied.has(prefix)).sort()
    expect(missing, `后端有这些前缀但 nuxt.config routeRules 没代理：${missing.join(', ')}`).toEqual([])
  })
})
