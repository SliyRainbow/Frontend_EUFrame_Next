import { describe, expect, it, vi } from 'vitest'
import { fetchOpenApiSpecification, type RawJsonFetcher } from '../../app/features/content/api/openApiSpecification'
import type { RawOpenApiDocument } from '../../app/features/content/model/openApiReference'
import {
  buildOpenApiReferenceCatalog,
  resolveOpenApiEndpointDetail
} from '../../app/features/content/presentation/openApiReference'

const sampleSpec: RawOpenApiDocument = {
  openapi: '3.0.1',
  info: {
    title: 'EUFrame Community Open API',
    version: '1.1.0',
    description: '开放接口规范'
  },
  tags: [
    { 'name': '认证与授权协议', 'description': 'OAuth 2.0 协议', 'x-domain': 'oauth' },
    { 'name': '内容作品与创作', 'description': '作品流与详情', 'x-domain': 'content' }
  ],
  paths: {
    '/api/oauth/token': {
      post: {
        'tags': ['认证与授权协议'],
        'summary': '签发或轮换刷新 OAuth 2.0 访问令牌',
        'operationId': 'OAuth_token',
        'x-api-contract': 'protocol',
        'x-url-access': 'PROTOCOL_ENTRY',
        'x-domain': 'oauth',
        'requestBody': {
          required: true,
          content: {
            'application/x-www-form-urlencoded': {
              schema: {
                type: 'object',
                required: ['grant_type'],
                properties: {
                  grant_type: { type: 'string', enum: ['authorization_code', 'refresh_token'] },
                  code: { type: 'string' }
                }
              }
            }
          }
        },
        'responses': {
          200: {
            description: 'OK',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    access_token: { type: 'string' },
                    expires_in: { type: 'integer' }
                  }
                }
              }
            }
          }
        }
      }
    },
    '/api/v1/content/articles/{articleId}': {
      get: {
        'tags': ['内容作品与创作'],
        'summary': '获取已发布作品完整详情',
        'operationId': 'ContentArticle_getDetail',
        'x-url-access': 'PUBLIC',
        'x-domain': 'content',
        'security': [],
        'parameters': [
          { name: 'includeDraft', in: 'query', required: false, schema: { type: 'boolean', default: false } },
          { name: 'articleId', in: 'path', required: true, schema: { type: 'integer', format: 'int64' } }
        ],
        'responses': {
          200: {
            description: 'OK',
            content: {
              'application/json': {
                schema: { $ref: '#/components/schemas/ApiDataArticleDetail' }
              }
            }
          },
          default: {
            description: 'Unsuccessful request'
          }
        }
      },
      delete: {
        'tags': ['内容作品与创作'],
        'summary': '删除本人作品稿件',
        'operationId': 'ContentArticleEdit_delete',
        'x-url-access': 'USER',
        'x-domain': 'content',
        'security': [{ bearerAuth: [] }],
        'parameters': [
          { name: 'articleId', in: 'path', required: true, schema: { type: 'integer', format: 'int64' } }
        ],
        'responses': {
          204: { description: 'No Content' }
        }
      }
    }
  },
  components: {
    schemas: {
      ApiDataArticleDetail: {
        type: 'object',
        properties: {
          data: { $ref: '#/components/schemas/ArticleDetailNode' }
        }
      },
      ArticleDetailNode: {
        type: 'object',
        required: ['id', 'title'],
        properties: {
          id: { type: 'string' },
          title: { type: 'string', maxLength: 120 },
          parent: { $ref: '#/components/schemas/ArticleDetailNode' }
        }
      }
    }
  }
}

describe('OpenAPI reference normalizer and API client', () => {
  it('fetches the raw OpenAPI 3 specification directly without unwrapping a data envelope', async () => {
    const fetcher = vi.fn().mockResolvedValue(sampleSpec) as unknown as RawJsonFetcher
    const result = await fetchOpenApiSpecification({ fetcher })
    expect(result.openapi).toBe('3.0.1')
    expect(fetcher).toHaveBeenCalledWith('/api/v1/openapi.json', expect.objectContaining({ method: 'GET' }))
  })

  it('groups operations by canonical domain tags and classifies access contracts accurately', () => {
    const catalog = buildOpenApiReferenceCatalog(sampleSpec)
    expect(catalog.totalEndpoints).toBe(3)
    expect(catalog.domains.map(item => item.key)).toEqual(['oauth', 'content'])
    expect(catalog.domains[0]?.endpoints[0]?.access).toBe('PROTOCOL')
    expect(catalog.domains[1]?.endpoints.map(item => [item.method, item.access])).toEqual([
      ['GET', 'PUBLIC'],
      ['DELETE', 'USER']
    ])
  })

  it('unwraps ApiData response envelopes, sorts parameters, and terminates safely on recursive schemas', () => {
    const catalog = buildOpenApiReferenceCatalog(sampleSpec)
    const oauthOp = catalog.domains[0]!.endpoints[0]!
    const oauthDetail = resolveOpenApiEndpointDetail(oauthOp, catalog.schemas)
    expect(oauthDetail.requestBody?.contentType).toBe('application/x-www-form-urlencoded')
    expect(oauthDetail.requestBody?.fields[0]).toMatchObject({ path: 'grant_type', required: true })
    expect(oauthDetail.responses[0]?.deliveryKind).toBe('RAW_JSON')

    const getArticle = catalog.domains[1]!.endpoints[0]!
    const articleDetail = resolveOpenApiEndpointDetail(getArticle, catalog.schemas)
    expect(articleDetail.parameters.map(item => item.name)).toEqual(['articleId', 'includeDraft'])
    expect(articleDetail.responses[0]?.deliveryKind).toBe('ENVELOPE')
    expect(articleDetail.responses[0]?.fields.map(item => item.path)).toContain('title')
    expect(JSON.parse(articleDetail.responses[0]!.sampleJson)).toHaveProperty('data.title')

    const deleteArticle = catalog.domains[1]!.endpoints[1]!
    const deleteDetail = resolveOpenApiEndpointDetail(deleteArticle, catalog.schemas)
    expect(deleteDetail.responses[0]).toMatchObject({ status: '204', deliveryKind: 'EMPTY' })
  })
})
