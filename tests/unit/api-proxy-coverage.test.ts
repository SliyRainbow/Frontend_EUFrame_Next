import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { API_PROXY_PREFIXES, isWhitelistedApiPath } from '../../server/utils/apiProxy'

/**
 * Nitro 运行时 API 代理采用正面白名单（不能 `/api/**` 一刀切，否则 `/api/_nuxt_icon` 等
 * Nuxt 内部接口会被误送到后端）。后端若新增顶层 API 前缀，必须同步登记至
 * `server/utils/apiProxy.ts` 的 `API_PROXY_PREFIXES`。
 *
 * 本测试直接从后端源码的 `@RequestMapping` 反推应覆盖的前缀；
 * 仅在同一工作区存在后端源码时执行，单独拉取前端仓库时自动跳过。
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

/** 提取 `/api/<segment>` 顶层前缀，与运行时白名单粒度对齐。 */
function topLevelPrefix(mapping: string): string {
  const [, , segment] = mapping.split('/')
  return `/api/${segment}`
}

describe('nitro api proxy whitelist', () => {
  it.skipIf(!fs.existsSync(BACKEND_ROOT))('covers every backend controller prefix', () => {
    const prefixes = new Set<string>()
    for (const file of collectJavaFiles(BACKEND_ROOT)) {
      const source = fs.readFileSync(file, 'utf8')
      for (const match of source.matchAll(REQUEST_MAPPING)) {
        if (match[1]) prefixes.add(topLevelPrefix(match[1]))
      }
    }
    expect([...prefixes].sort()).toEqual(['/api/oauth', '/api/v1'])

    const proxied = new Set<string>(API_PROXY_PREFIXES)
    // /api/ws 走前端独立 wsBase 通道，不经过 Nitro HTTP 代理
    const missing = [...prefixes]
      .filter(prefix => prefix !== '/api/ws' && (!proxied.has(prefix) || !isWhitelistedApiPath(`${prefix}/health`)))
      .sort()
    expect(missing, `后端存在未登记到 server/utils/apiProxy.ts 的前缀：${missing.join(', ')}`).toEqual([])
  })
})
