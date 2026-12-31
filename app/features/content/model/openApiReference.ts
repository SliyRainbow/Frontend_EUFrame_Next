export type OpenApiHttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
export type OpenApiAccessKind = 'PUBLIC' | 'USER' | 'MERCHANT' | 'PROTOCOL'

export interface RawOpenApiSchema {
  $ref?: string
  type?: string
  format?: string
  description?: string
  nullable?: boolean
  enum?: Array<string | number | boolean>
  default?: unknown
  minimum?: number
  maximum?: number
  minLength?: number
  maxLength?: number
  items?: RawOpenApiSchema
  properties?: Record<string, RawOpenApiSchema>
  additionalProperties?: boolean | RawOpenApiSchema
  required?: string[]
  oneOf?: RawOpenApiSchema[]
  anyOf?: RawOpenApiSchema[]
  allOf?: RawOpenApiSchema[]
}

export interface RawOpenApiParameter {
  name: string
  in: 'path' | 'query' | 'header' | 'cookie'
  required?: boolean
  description?: string
  schema?: RawOpenApiSchema
}

export interface RawOpenApiMediaType {
  schema?: RawOpenApiSchema
}

export interface RawOpenApiRequestBody {
  required?: boolean
  description?: string
  content?: Record<string, RawOpenApiMediaType>
}

export interface RawOpenApiResponse {
  description?: string
  headers?: Record<string, { description?: string, schema?: RawOpenApiSchema }>
  content?: Record<string, RawOpenApiMediaType>
}

export interface RawOpenApiOperation {
  'tags'?: string[]
  'summary'?: string
  'description'?: string
  'operationId'?: string
  'parameters'?: RawOpenApiParameter[]
  'requestBody'?: RawOpenApiRequestBody
  'responses'?: Record<string, RawOpenApiResponse>
  'security'?: Array<Record<string, string[]>>
  'x-audience'?: string
  'x-url-access'?: string
  'x-api-contract'?: string
  'x-domain'?: string
}

export interface RawOpenApiTag {
  'name': string
  'description'?: string
  'x-domain'?: string
}

export interface RawOpenApiDocument {
  openapi?: string
  info?: {
    title?: string
    version?: string
    description?: string
  }
  tags?: RawOpenApiTag[]
  paths?: Record<string, Partial<Record<Lowercase<OpenApiHttpMethod>, RawOpenApiOperation>>>
  components?: {
    schemas?: Record<string, RawOpenApiSchema>
  }
}

export interface OpenApiParameterView {
  name: string
  location: 'path' | 'query' | 'header' | 'cookie'
  required: boolean
  typeLabel: string
  constraints: string
}

export interface OpenApiFieldRow {
  path: string
  typeLabel: string
  required: boolean
  constraints: string
  depth: number
}

export interface OpenApiBodyView {
  contentType: string
  required: boolean
  schemaName: string
  fields: OpenApiFieldRow[]
  sampleJson: string
}

export interface OpenApiResponseView {
  status: string
  description: string
  contentType: string
  deliveryKind: 'ENVELOPE' | 'RAW_JSON' | 'BINARY' | 'EMPTY'
  schemaName: string
  fields: OpenApiFieldRow[]
  sampleJson: string
  headers: string[]
}

export interface OpenApiEndpointDetail {
  parameters: OpenApiParameterView[]
  requestBody: OpenApiBodyView | null
  responses: OpenApiResponseView[]
}

export interface OpenApiEndpointItem {
  id: string
  method: OpenApiHttpMethod
  path: string
  summary: string
  description: string
  operationId: string
  domainKey: string
  domainTitle: string
  access: OpenApiAccessKind
  searchIndex: string
  raw: RawOpenApiOperation
}

export interface OpenApiDomainSection {
  key: string
  title: string
  description: string
  endpoints: OpenApiEndpointItem[]
}

export interface OpenApiReferenceCatalog {
  openapiVersion: string
  apiVersion: string
  title: string
  description: string
  totalEndpoints: number
  domains: OpenApiDomainSection[]
  schemas: Record<string, RawOpenApiSchema>
}
