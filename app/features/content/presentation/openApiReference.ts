import type {
  OpenApiAccessKind,
  OpenApiBodyView,
  OpenApiDomainSection,
  OpenApiEndpointDetail,
  OpenApiEndpointItem,
  OpenApiFieldRow,
  OpenApiHttpMethod,
  OpenApiParameterView,
  OpenApiReferenceCatalog,
  OpenApiResponseView,
  RawOpenApiDocument,
  RawOpenApiOperation,
  RawOpenApiParameter,
  RawOpenApiSchema
} from '../model/openApiReference'

const HTTP_METHODS: readonly Lowercase<OpenApiHttpMethod>[] = ['get', 'post', 'put', 'patch', 'delete']
const SCHEMA_REF_PREFIX = '#/components/schemas/'
const PARAM_ORDER: Record<RawOpenApiParameter['in'], number> = { path: 0, query: 1, header: 2, cookie: 3 }
const MAX_FIELD_DEPTH = 4
const MAX_SAMPLE_DEPTH = 4

interface FallbackDomain {
  key: string
  title: string
  description: string
}

function isEnglishLocale(locale?: string): boolean {
  return Boolean(locale && locale.toLowerCase().startsWith('en'))
}

const FALLBACK_DOMAINS_ZH: readonly FallbackDomain[] = [
  { key: 'oauth', title: '认证与授权协议', description: 'OAuth 2.0 授权码（PKCE）令牌签发、轮换续期、主动吊销及实时连接握手票据。' },
  { key: 'content', title: '内容作品与创作', description: '五大分区内容流、分类词条、作品与章节详情及创作者投稿管理。' },
  { key: 'interaction', title: '互动评论与收藏', description: '作品点赞、评论与楼中楼回复列表、个人默认收藏夹及公开收藏内容查询。' },
  { key: 'discovery', title: '推荐流、动态与搜索', description: '个性化推荐与负反馈调节、兴趣偏好、关注创作者动态流及全站多维搜索。' },
  { key: 'forum', title: '社区论坛与版务', description: '论坛版块、主题帖、投票与评分、回帖互动、话题收藏及版主自治工作台。' },
  { key: 'media', title: '媒体资源与分片上传', description: '受保护媒体与附件预览/下载直连许可、大文件分片上传会话及个人素材库管理。' },
  { key: 'account', title: '用户资料、钱包与装扮', description: '公开用户主页、关注关系、个人资料与隐私、浏览足迹、钱包流水、通行证、签到成长与个性装扮。' },
  { key: 'messages', title: '站内私信与系统通知', description: '私信会话列表、聊天历史、已读回执与系统通知状态同步。' },
  { key: 'commerce', title: '周边商城与买家订单', description: '商城公开橱窗、商品评价、购物车、收货地址、幂等结算、买家订单支付与售后维权。' },
  { key: 'merchant', title: '商户入驻与店铺履约', description: '商户入驻申请、店铺配置、商品与规格库存、促销活动、订单发货、售后处理及结算提现。' },
  { key: 'system', title: '站点配置、文档与治理', description: '站点公开基础设置、媒体跨域源配置、用户帮助文档目录及违规内容举报。' }
]

const FALLBACK_DOMAINS_EN: readonly FallbackDomain[] = [
  { key: 'oauth', title: 'Authentication & OAuth', description: 'OAuth 2.0 Authorization Code (PKCE) token issuance, rotation, revocation, and realtime handshake tickets.' },
  { key: 'content', title: 'Content Works & Creation', description: 'Content feeds across all five sections, taxonomy terms, work/chapter details, and creator submission management.' },
  { key: 'interaction', title: 'Interactions, Comments & Collections', description: 'Work likes, threaded comments and replies, personal default collections, and public collection queries.' },
  { key: 'discovery', title: 'Recommendations, Feed & Search', description: 'Personalized recommendations, negative feedback controls, interest preferences, following timeline, and site-wide search.' },
  { key: 'forum', title: 'Community Forum & Moderation', description: 'Forum boards, topics, polls and ratings, replies, topic bookmarks, and moderator workflows.' },
  { key: 'media', title: 'Media Assets & Chunked Uploads', description: 'Protected media preview/download access, resumable chunked upload sessions, and personal asset management.' },
  { key: 'account', title: 'Profiles, Wallet & Decorations', description: 'Public profiles, follow graph, account privacy, view history, wallet ledger, content passes, check-in growth, and decorations.' },
  { key: 'messages', title: 'Private Messages & Notifications', description: 'Direct message conversations, chat history, read receipts, and system notification sync.' },
  { key: 'commerce', title: 'Merch Market & Buyer Orders', description: 'Public storefront, product reviews, shopping cart, addresses, idempotent checkout, order payment, and after-sales.' },
  { key: 'merchant', title: 'Merchant Onboarding & Fulfillment', description: 'Merchant applications, shop settings, products and SKU inventory, promotions, shipping, after-sales, and payouts.' },
  { key: 'system', title: 'Site Settings, Docs & Governance', description: 'Public site configuration, media origin rules, user documentation catalog, and abuse reporting.' }
]

function fallbackDomainsFor(locale = 'zh-CN'): readonly FallbackDomain[] {
  return isEnglishLocale(locale) ? FALLBACK_DOMAINS_EN : FALLBACK_DOMAINS_ZH
}

function inferDomainFromPath(path: string, domains: readonly FallbackDomain[]): FallbackDomain {
  if (path.startsWith('/api/oauth/') || path.startsWith('/api/v1/auth/')) return domains[0]!
  if (path.startsWith('/api/v1/content/documents') || path.startsWith('/api/v1/system/') || path.startsWith('/api/v1/moderation/')) {
    return domains[10]!
  }
  if (path.startsWith('/api/v1/content/')) return domains[1]!
  if (path.startsWith('/api/v1/interaction/') || path.startsWith('/api/v1/collections/')) return domains[2]!
  if (path.startsWith('/api/v1/recommendations') || path.startsWith('/api/v1/feed/') || path.startsWith('/api/v1/search/')) {
    return domains[3]!
  }
  if (path.startsWith('/api/v1/forum/') || path.startsWith('/api/v1/me/favorites/topics')) return domains[4]!
  if (path.startsWith('/api/v1/media')) return domains[5]!
  if (path.startsWith('/api/v1/messages/')) return domains[7]!
  if (path.startsWith('/api/v1/commerce/merchant/') || path.startsWith('/api/v1/commerce/merchants/')) return domains[9]!
  if (path === '/api/v1/checkouts' || path.startsWith('/api/v1/commerce/')) return domains[8]!
  return domains[6]!
}

function classifyAccess(path: string, operation: RawOpenApiOperation): OpenApiAccessKind {
  if (operation['x-api-contract'] === 'protocol' || path.startsWith('/api/oauth/')) return 'PROTOCOL'
  if (operation['x-audience'] === 'merchant' || path.startsWith('/api/v1/commerce/merchant/') || path.startsWith('/api/v1/commerce/merchants/')) {
    return 'MERCHANT'
  }
  const urlAccess = operation['x-url-access']
  if (urlAccess === 'PUBLIC') {
    const hasSecurity = Array.isArray(operation.security) && operation.security.length > 0
    if (!hasSecurity) return 'PUBLIC'
  }
  if (Array.isArray(operation.security) && operation.security.length === 0) return 'PUBLIC'
  return 'USER'
}

function extractRefName(ref: string | undefined): string {
  if (!ref || !ref.startsWith(SCHEMA_REF_PREFIX)) return ''
  return ref.slice(SCHEMA_REF_PREFIX.length)
}

function derefSchema(
  schema: RawOpenApiSchema | undefined,
  schemas: Record<string, RawOpenApiSchema>
): { resolved: RawOpenApiSchema | undefined, refName: string } {
  if (!schema) return { resolved: undefined, refName: '' }
  const refName = extractRefName(schema.$ref)
  if (!refName) return { resolved: schema, refName: '' }
  return { resolved: schemas[refName] ?? schema, refName }
}

function formatSchemaType(schema: RawOpenApiSchema | undefined, schemas: Record<string, RawOpenApiSchema>): string {
  if (!schema) return 'any'
  const { resolved, refName } = derefSchema(schema, schemas)
  if (!resolved) return refName || 'object'
  if (resolved.type === 'array') {
    return `array<${formatSchemaType(resolved.items, schemas)}>`
  }
  if (resolved.enum?.length) {
    return `${resolved.type ?? 'string'} (enum)`
  }
  const base = resolved.type ?? (resolved.properties ? 'object' : refName || 'any')
  return resolved.format ? `${base} (${resolved.format})` : base
}

function formatConstraints(
  schema: RawOpenApiSchema | undefined,
  schemas: Record<string, RawOpenApiSchema>,
  locale = 'zh-CN'
): string {
  const { resolved } = derefSchema(schema, schemas)
  if (!resolved) return ''
  const isEn = isEnglishLocale(locale)
  const notes: string[] = []
  if (resolved.description) notes.push(resolved.description)
  if (resolved.enum?.length) notes.push(`${isEn ? 'Allowed' : '可选值'}: ${resolved.enum.join(' | ')}`)
  if (resolved.minimum !== undefined) notes.push(`>= ${resolved.minimum}`)
  if (resolved.maximum !== undefined) notes.push(`<= ${resolved.maximum}`)
  if (resolved.minLength !== undefined || resolved.maxLength !== undefined) {
    const min = resolved.minLength ?? 0
    const max = resolved.maxLength !== undefined ? String(resolved.maxLength) : '∞'
    notes.push(`${isEn ? 'Length' : '长度'} ${min}..${max}`)
  }
  if (resolved.default !== undefined) notes.push(`${isEn ? 'Default' : '默认'}: ${String(resolved.default)}`)
  if (resolved.nullable) notes.push(isEn ? 'Nullable' : '可为 null')
  return notes.join(' · ')
}

function collectSchemaFields(
  schema: RawOpenApiSchema | undefined,
  schemas: Record<string, RawOpenApiSchema>,
  prefix = '',
  depth = 0,
  visited = new Set<string>(),
  locale = 'zh-CN'
): OpenApiFieldRow[] {
  if (!schema || depth > MAX_FIELD_DEPTH) return []
  const { resolved, refName } = derefSchema(schema, schemas)
  if (!resolved) return []
  if (refName && visited.has(refName)) return []
  const nextVisited = refName ? new Set([...visited, refName]) : visited

  if (resolved.type === 'array' && resolved.items) {
    const itemRef = derefSchema(resolved.items, schemas)
    if (itemRef.resolved?.properties) {
      return collectSchemaFields(resolved.items, schemas, prefix ? `${prefix}[]` : '[]', depth, nextVisited, locale)
    }
    return [{
      path: prefix || '[]',
      typeLabel: formatSchemaType(resolved, schemas),
      required: true,
      constraints: formatConstraints(resolved.items, schemas, locale),
      depth
    }]
  }

  const composed = resolved.allOf ?? resolved.oneOf ?? resolved.anyOf
  if (!resolved.properties && composed?.length) {
    return composed.flatMap(branch => collectSchemaFields(branch, schemas, prefix, depth, nextVisited, locale))
  }

  if (!resolved.properties) {
    if (!prefix) return []
    return [{
      path: prefix,
      typeLabel: formatSchemaType(resolved, schemas),
      required: false,
      constraints: formatConstraints(resolved, schemas, locale),
      depth
    }]
  }

  const requiredSet = new Set(resolved.required ?? [])
  const rows: OpenApiFieldRow[] = []
  for (const [propName, propSchema] of Object.entries(resolved.properties)) {
    const fullPath = prefix ? `${prefix}.${propName}` : propName
    const { resolved: propResolved } = derefSchema(propSchema, schemas)
    rows.push({
      path: fullPath,
      typeLabel: formatSchemaType(propSchema, schemas),
      required: requiredSet.has(propName),
      constraints: formatConstraints(propSchema, schemas, locale),
      depth
    })
    if (depth < MAX_FIELD_DEPTH - 1) {
      if (propResolved?.properties) {
        rows.push(...collectSchemaFields(propSchema, schemas, fullPath, depth + 1, nextVisited, locale))
      } else if (propResolved?.type === 'array' && propResolved.items) {
        const arrayItem = derefSchema(propResolved.items, schemas)
        if (arrayItem.resolved?.properties) {
          rows.push(...collectSchemaFields(propResolved.items, schemas, `${fullPath}[]`, depth + 1, nextVisited, locale))
        }
      }
    }
  }
  return rows
}

function buildSampleValue(
  schema: RawOpenApiSchema | undefined,
  schemas: Record<string, RawOpenApiSchema>,
  fieldName = '',
  depth = 0,
  visited = new Set<string>()
): unknown {
  if (!schema || depth > MAX_SAMPLE_DEPTH) return null
  const { resolved, refName } = derefSchema(schema, schemas)
  if (!resolved) return {}
  if (refName && visited.has(refName)) return {}
  const nextVisited = refName ? new Set([...visited, refName]) : visited

  if (resolved.default !== undefined) return resolved.default
  if (resolved.enum?.length) return resolved.enum[0]

  const composed = resolved.allOf ?? resolved.oneOf ?? resolved.anyOf
  if (!resolved.properties && composed?.length) {
    return buildSampleValue(composed[0], schemas, fieldName, depth, nextVisited)
  }

  if (resolved.type === 'array') {
    if (!resolved.items || depth >= MAX_SAMPLE_DEPTH) return []
    return [buildSampleValue(resolved.items, schemas, fieldName, depth + 1, nextVisited)]
  }

  if (resolved.properties) {
    const obj: Record<string, unknown> = {}
    for (const [key, prop] of Object.entries(resolved.properties)) {
      obj[key] = buildSampleValue(prop, schemas, key, depth + 1, nextVisited)
    }
    return obj
  }

  if (resolved.type === 'object' || resolved.additionalProperties) {
    return {}
  }

  switch (resolved.type) {
    case 'boolean':
      return true
    case 'integer':
    case 'number':
      if (/id$/i.test(fieldName)) return 1024
      if (/page/i.test(fieldName)) return 1
      if (/size|limit/i.test(fieldName)) return 20
      return resolved.minimum ?? 0
    case 'string':
      if (resolved.format === 'date-time') return '2026-12-15T08:00:00Z'
      if (resolved.format === 'date') return '2026-12-15'
      if (resolved.format === 'uuid') return '550e8400-e29b-41d4-a716-446655440000'
      if (resolved.format === 'uri' || /url$/i.test(fieldName)) return 'https://api.example.com/resource'
      if (/id$/i.test(fieldName)) return '1024'
      return 'string'
    default:
      return 'string'
  }
}

function unwrapApiDataEnvelope(
  schema: RawOpenApiSchema | undefined,
  schemas: Record<string, RawOpenApiSchema>
): { unwrapped: RawOpenApiSchema | undefined, schemaName: string, isEnvelope: boolean } {
  const { resolved, refName } = derefSchema(schema, schemas)
  if (resolved?.properties && 'data' in resolved.properties && (refName.startsWith('ApiData') || Object.keys(resolved.properties).length === 1)) {
    const inner = resolved.properties.data
    const innerDeref = derefSchema(inner, schemas)
    return {
      unwrapped: inner,
      schemaName: innerDeref.refName || formatSchemaType(inner, schemas),
      isEnvelope: true
    }
  }
  return {
    unwrapped: schema,
    schemaName: refName || formatSchemaType(schema, schemas),
    isEnvelope: false
  }
}

function collectOperationSearchTerms(path: string, summary: string, operation: RawOpenApiOperation): string {
  const tokens: string[] = [path, summary, operation.operationId ?? '', operation.description ?? '']
  for (const param of operation.parameters ?? []) {
    tokens.push(param.name)
  }
  const reqContent = operation.requestBody?.content
  if (reqContent) {
    for (const media of Object.values(reqContent)) {
      const refName = extractRefName(media.schema?.$ref)
      if (refName) tokens.push(refName)
    }
  }
  for (const resp of Object.values(operation.responses ?? {})) {
    for (const media of Object.values(resp.content ?? {})) {
      const refName = extractRefName(media.schema?.$ref)
      if (refName) tokens.push(refName)
    }
  }
  return tokens.join(' ').toLowerCase()
}

/**
 * 将原始 OpenAPI 3 JSON 归一化为按业务域组织的轻量目录模型。
 * 字段级 Schema 展开延迟至单个接口卡片展开时按需计算，确保数百个接口首屏渲染零卡顿。
 */
export function buildOpenApiReferenceCatalog(raw: RawOpenApiDocument, locale = 'zh-CN'): OpenApiReferenceCatalog {
  const schemas = raw.components?.schemas ?? {}
  const fallbackDomains = fallbackDomainsFor(locale)
  const declaredTags = raw.tags ?? []
  const isLegacyControllerTags = declaredTags.length === 0
    || declaredTags.every(tag => tag.name.endsWith('-controller'))

  const domainMap = new Map<string, OpenApiDomainSection>()
  const tagNameToDomainKey = new Map<string, string>()

  if (!isLegacyControllerTags) {
    for (const tag of declaredTags) {
      const key = tag['x-domain'] || tag.name
      domainMap.set(key, {
        key,
        title: tag.name,
        description: tag.description ?? '',
        endpoints: []
      })
      tagNameToDomainKey.set(tag.name, key)
    }
  } else {
    for (const domain of fallbackDomains) {
      domainMap.set(domain.key, {
        key: domain.key,
        title: domain.title,
        description: domain.description,
        endpoints: []
      })
    }
  }

  let totalEndpoints = 0
  const sortedPaths = Object.keys(raw.paths ?? {}).sort((a, b) => a.localeCompare(b))

  for (const path of sortedPaths) {
    const pathItem = raw.paths?.[path]
    if (!pathItem) continue
    for (const lowerMethod of HTTP_METHODS) {
      const operation = pathItem[lowerMethod]
      if (!operation) continue
      const method = lowerMethod.toUpperCase() as OpenApiHttpMethod
      const fallbackDomain = inferDomainFromPath(path, fallbackDomains)
      const firstTag = operation.tags?.[0] ?? ''
      const domainKey = (!isLegacyControllerTags && (operation['x-domain'] || tagNameToDomainKey.get(firstTag)))
        || fallbackDomain.key

      let section = domainMap.get(domainKey)
      if (!section) {
        section = {
          key: domainKey,
          title: (!isLegacyControllerTags && firstTag) || fallbackDomain.title,
          description: fallbackDomain.description,
          endpoints: []
        }
        domainMap.set(domainKey, section)
      }

      const summary = operation.summary?.trim()
        || operation.operationId?.replace(/_/g, ' · ')
        || `${method} ${path}`

      section.endpoints.push({
        id: `${method}-${path}`,
        method,
        path,
        summary,
        description: operation.description?.trim() ?? '',
        operationId: operation.operationId ?? '',
        domainKey: section.key,
        domainTitle: section.title,
        access: classifyAccess(path, operation),
        searchIndex: collectOperationSearchTerms(path, summary, operation),
        raw: operation
      })
      totalEndpoints++
    }
  }

  const domains = [...domainMap.values()].filter(section => section.endpoints.length > 0)

  return {
    openapiVersion: raw.openapi ?? '3.0.1',
    apiVersion: raw.info?.version ?? '1.0.0',
    title: raw.info?.title ?? 'EUFrame Community Open API',
    description: raw.info?.description ?? '',
    totalEndpoints,
    domains,
    schemas
  }
}

/**
 * 按需解析单个接口的参数表、请求体字段树与响应契约示例。
 */
export function resolveOpenApiEndpointDetail(
  endpoint: OpenApiEndpointItem,
  schemas: Record<string, RawOpenApiSchema>,
  locale = 'zh-CN'
): OpenApiEndpointDetail {
  const parameters: OpenApiParameterView[] = [...(endpoint.raw.parameters ?? [])]
    .sort((a, b) => (PARAM_ORDER[a.in] ?? 9) - (PARAM_ORDER[b.in] ?? 9))
    .map(param => ({
      name: param.name,
      location: param.in,
      required: Boolean(param.required || param.in === 'path'),
      typeLabel: formatSchemaType(param.schema, schemas),
      constraints: [param.description, formatConstraints(param.schema, schemas, locale)].filter(Boolean).join(' · ')
    }))

  let requestBody: OpenApiBodyView | null = null
  const rawBody = endpoint.raw.requestBody
  if (rawBody?.content) {
    const [contentType, media] = Object.entries(rawBody.content)[0] ?? []
    if (contentType && media) {
      const { refName } = derefSchema(media.schema, schemas)
      const fields = collectSchemaFields(media.schema, schemas, '', 0, new Set<string>(), locale)
      const sample = buildSampleValue(media.schema, schemas)
      requestBody = {
        contentType,
        required: Boolean(rawBody.required),
        schemaName: refName || formatSchemaType(media.schema, schemas),
        fields,
        sampleJson: contentType.includes('json') ? JSON.stringify(sample, null, 2) : ''
      }
    }
  }

  const responses: OpenApiResponseView[] = []
  const rawResponses = endpoint.raw.responses ?? {}
  const statusCodes = Object.keys(rawResponses)
    .filter(code => code !== 'default')
    .sort((a, b) => a.localeCompare(b))

  for (const status of statusCodes) {
    const resp = rawResponses[status]
    if (!resp) continue
    const headers = Object.keys(resp.headers ?? {})
    const entries = Object.entries(resp.content ?? {})
    if (!entries.length) {
      responses.push({
        status,
        description: resp.description ?? '',
        contentType: '',
        deliveryKind: status === '302' || status === '307' ? 'BINARY' : 'EMPTY',
        schemaName: '',
        fields: [],
        sampleJson: '',
        headers
      })
      continue
    }

    const [contentType, media] = entries[0]!
    if (!contentType.includes('json')) {
      responses.push({
        status,
        description: resp.description ?? '',
        contentType,
        deliveryKind: 'BINARY',
        schemaName: formatSchemaType(media.schema, schemas),
        fields: [],
        sampleJson: '',
        headers
      })
      continue
    }

    const { unwrapped, schemaName, isEnvelope } = unwrapApiDataEnvelope(media.schema, schemas)
    const fields = collectSchemaFields(unwrapped, schemas, '', 0, new Set<string>(), locale)
    const innerSample = buildSampleValue(unwrapped, schemas)
    const fullSample = isEnvelope ? { data: innerSample } : innerSample

    responses.push({
      status,
      description: resp.description ?? '',
      contentType,
      deliveryKind: isEnvelope ? 'ENVELOPE' : 'RAW_JSON',
      schemaName,
      fields,
      sampleJson: JSON.stringify(fullSample, null, 2),
      headers
    })
  }

  return { parameters, requestBody, responses }
}
