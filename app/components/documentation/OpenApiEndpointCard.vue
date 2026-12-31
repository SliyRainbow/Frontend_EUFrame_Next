<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { useI18n } from '#imports'
import { useFeedback } from '../../composables/ui/useFeedback'
import type { OpenApiEndpointItem, RawOpenApiSchema } from '../../features/content/model/openApiReference'
import { resolveOpenApiEndpointDetail } from '../../features/content/presentation/openApiReference'

const props = defineProps<{
  endpoint: OpenApiEndpointItem
  schemas: Record<string, RawOpenApiSchema>
}>()

const { t, locale } = useI18n()
const feedback = useFeedback()
const expanded = ref(false)
const headingToken = useId()
const paramsHeadingId = `openapi-params-heading-${headingToken}`
const requestBodyHeadingId = `openapi-request-body-heading-${headingToken}`

/** 仅在卡片展开后惰性计算参数与嵌套 Schema 字段树，避免数百个接口同时挂载深层节点。 */
const detail = computed(() => expanded.value ? resolveOpenApiEndpointDetail(props.endpoint, props.schemas, locale.value) : null)

const pathSegments = computed(() => {
  const parts: Array<{ text: string, param: boolean }> = []
  const pattern = /(\{[^}]+\})/g
  let lastIndex = 0
  for (const match of props.endpoint.path.matchAll(pattern)) {
    const idx = match.index ?? 0
    if (idx > lastIndex) {
      parts.push({ text: props.endpoint.path.slice(lastIndex, idx), param: false })
    }
    parts.push({ text: match[0], param: true })
    lastIndex = idx + match[0].length
  }
  if (lastIndex < props.endpoint.path.length) {
    parts.push({ text: props.endpoint.path.slice(lastIndex), param: false })
  }
  return parts
})

async function copyEndpointPath() {
  if (typeof navigator === 'undefined' || !navigator.clipboard) return
  await navigator.clipboard.writeText(props.endpoint.path)
  feedback.success(t('documentation.apiReference.pathCopied'))
}
</script>

<template>
  <div
    :id="`endpoint-${endpoint.id}`"
    data-testid="openapi-endpoint-card"
    class="openapi-card"
    :class="{ 'is-open': expanded }"
  >
    <button
      type="button"
      class="openapi-card__trigger"
      :aria-expanded="expanded"
      @click="expanded = !expanded"
    >
      <span class="openapi-method" :data-method="endpoint.method">{{ endpoint.method }}</span>
      <code class="openapi-path">
        <span
          v-for="(seg, index) in pathSegments"
          :key="index"
          :class="seg.param ? 'openapi-path__param' : ''"
        >{{ seg.text }}</span>
      </code>
      <span class="openapi-summary">{{ endpoint.summary }}</span>
      <span
        class="openapi-access"
        :data-access="endpoint.access"
        :title="t(`documentation.apiReference.accessHint.${endpoint.access}`)"
      >{{ t(`documentation.apiReference.access.${endpoint.access}`) }}</span>
      <UIcon
        name="i-lucide-chevron-down"
        class="openapi-card__chevron size-4 shrink-0"
        :class="{ 'rotate-180': expanded }"
      />
    </button>

    <Transition name="ui-expand">
      <div v-if="expanded && detail" data-testid="openapi-endpoint-detail" class="openapi-card__body">
        <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--md-sys-color-on-surface-variant)]">
          <div class="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span v-if="endpoint.operationId">
              {{ t('documentation.apiReference.operationId') }}：<code class="rounded bg-[var(--md-sys-color-surface-container-high)] px-1.5 py-0.5 font-mono text-[var(--md-sys-color-on-surface)]">{{ endpoint.operationId }}</code>
            </span>
            <span>{{ t(`documentation.apiReference.accessHint.${endpoint.access}`) }}</span>
          </div>
          <button
            type="button"
            data-testid="openapi-copy-path"
            class="inline-flex items-center gap-1 rounded-full bg-[var(--md-sys-color-surface-container-high)] px-3 py-1 font-medium text-[var(--md-sys-color-on-surface)] transition-colors hover:bg-[var(--md-sys-color-secondary-container)] hover:text-[var(--md-sys-color-on-secondary-container)]"
            @click="copyEndpointPath"
          >
            <UIcon name="i-lucide-copy" class="size-3.5" />
            {{ t('documentation.apiReference.copyPath') }}
          </button>
        </div>

        <p v-if="endpoint.description" class="text-sm leading-6 text-[var(--md-sys-color-on-surface-variant)]">
          {{ endpoint.description }}
        </p>

        <!-- Parameters -->
        <section v-if="detail.parameters.length" class="space-y-2">
          <h4 :id="paramsHeadingId" class="text-xs font-semibold tracking-wide text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('documentation.apiReference.parameters') }}
          </h4>
          <div class="openapi-table-wrap">
            <table class="openapi-table" :aria-labelledby="paramsHeadingId">
              <thead>
                <tr>
                  <th scope="col">
                    {{ t('documentation.apiReference.fieldName') }}
                  </th>
                  <th scope="col">
                    {{ t('documentation.apiReference.fieldType') }}
                  </th>
                  <th scope="col">
                    {{ t('documentation.apiReference.fieldRule') }}
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="param in detail.parameters" :key="`${param.location}-${param.name}`">
                  <td class="whitespace-nowrap">
                    <code class="font-mono font-semibold text-[var(--md-sys-color-on-surface)]">{{ param.name }}</code>
                    <span class="ml-1.5 rounded bg-[var(--md-sys-color-surface-container-high)] px-1.5 py-0.5 text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                      {{ t(`documentation.apiReference.paramLocation.${param.location}`) }}
                    </span>
                    <span v-if="param.required" class="openapi-required">{{ t('documentation.apiReference.required') }}</span>
                  </td>
                  <td class="font-mono text-xs text-[var(--md-sys-color-on-surface-variant)]">
                    {{ param.typeLabel }}
                  </td>
                  <td class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                    {{ param.constraints || t('documentation.apiReference.optional') }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <!-- Request Body -->
        <section v-if="detail.requestBody" class="space-y-2">
          <div class="flex flex-wrap items-center gap-2">
            <h4 :id="requestBodyHeadingId" class="text-xs font-semibold tracking-wide text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('documentation.apiReference.requestBody') }}
            </h4>
            <code class="rounded bg-[var(--md-sys-color-surface-container-high)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
              {{ detail.requestBody.contentType }}
            </code>
            <span v-if="detail.requestBody.required" class="openapi-required">{{ t('documentation.apiReference.required') }}</span>
          </div>

          <div v-if="detail.requestBody.fields.length" class="openapi-table-wrap">
            <table class="openapi-table" :aria-labelledby="requestBodyHeadingId">
              <thead>
                <tr>
                  <th scope="col">
                    {{ t('documentation.apiReference.fieldName') }}
                  </th>
                  <th scope="col">
                    {{ t('documentation.apiReference.fieldType') }}
                  </th>
                  <th scope="col">
                    {{ t('documentation.apiReference.fieldRule') }}
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="field in detail.requestBody.fields" :key="field.path">
                  <td>
                    <code class="font-mono text-xs font-medium text-[var(--md-sys-color-on-surface)]" :style="{ paddingInlineStart: `${field.depth * 0.75}rem` }">{{ field.path }}</code>
                    <span v-if="field.required" class="openapi-required">{{ t('documentation.apiReference.required') }}</span>
                  </td>
                  <td class="font-mono text-xs text-[var(--md-sys-color-on-surface-variant)]">
                    {{ field.typeLabel }}
                  </td>
                  <td class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                    {{ field.constraints || '—' }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <details v-if="detail.requestBody.sampleJson" class="openapi-sample">
            <summary>{{ t('documentation.apiReference.viewSampleJson') }}</summary>
            <pre><code>{{ detail.requestBody.sampleJson }}</code></pre>
          </details>
        </section>

        <!-- Responses -->
        <section v-if="detail.responses.length" class="space-y-3">
          <h4 class="text-xs font-semibold tracking-wide text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('documentation.apiReference.responses') }}
          </h4>

          <div v-for="resp in detail.responses" :key="resp.status" class="space-y-2 rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] p-3.5">
            <div class="flex flex-wrap items-center gap-2 text-xs">
              <span class="openapi-status">{{ resp.status }}</span>
              <span v-if="resp.description" class="font-medium text-[var(--md-sys-color-on-surface)]">{{ resp.description }}</span>
              <span v-if="resp.deliveryKind === 'ENVELOPE'" class="rounded-full bg-[var(--md-sys-color-primary-container)] px-2 py-0.5 text-[11px] font-medium text-[var(--md-sys-color-on-primary-container)]">
                {{ t('documentation.apiReference.envelopeBadge') }}
              </span>
              <span v-else-if="resp.deliveryKind === 'RAW_JSON'" class="rounded-full bg-[var(--md-sys-color-secondary-container)] px-2 py-0.5 text-[11px] font-medium text-[var(--md-sys-color-on-secondary-container)]">
                {{ t('documentation.apiReference.rawResponseBadge') }}
              </span>
              <span v-else-if="resp.deliveryKind === 'BINARY'" class="rounded-full bg-[var(--md-sys-color-surface-container-high)] px-2 py-0.5 text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)]">
                {{ t('documentation.apiReference.binaryBadge') }}
              </span>
              <span v-else class="rounded-full bg-[var(--md-sys-color-surface-container-high)] px-2 py-0.5 text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)]">
                {{ t('documentation.apiReference.emptyBodyBadge') }}
              </span>
              <code v-if="resp.contentType" class="font-mono text-[11px] text-[var(--md-sys-color-on-surface-variant)]">{{ resp.contentType }}</code>
            </div>

            <div v-if="resp.fields.length" class="openapi-table-wrap">
              <table
                class="openapi-table"
                :aria-label="`${t('documentation.apiReference.responses')} ${resp.status}`"
              >
                <thead>
                  <tr>
                    <th scope="col">
                      {{ t('documentation.apiReference.fieldName') }}
                    </th>
                    <th scope="col">
                      {{ t('documentation.apiReference.fieldType') }}
                    </th>
                    <th scope="col">
                      {{ t('documentation.apiReference.fieldRule') }}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="field in resp.fields" :key="field.path">
                    <td>
                      <code class="font-mono text-xs font-medium text-[var(--md-sys-color-on-surface)]" :style="{ paddingInlineStart: `${field.depth * 0.75}rem` }">{{ field.path }}</code>
                      <span v-if="field.required" class="openapi-required">{{ t('documentation.apiReference.required') }}</span>
                    </td>
                    <td class="font-mono text-xs text-[var(--md-sys-color-on-surface-variant)]">
                      {{ field.typeLabel }}
                    </td>
                    <td class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                      {{ field.constraints || '—' }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <details v-if="resp.sampleJson" class="openapi-sample">
              <summary>{{ t('documentation.apiReference.viewSampleJson') }}</summary>
              <pre><code>{{ resp.sampleJson }}</code></pre>
            </details>
          </div>
        </section>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.openapi-card {
  overflow: hidden;
  border: 1px solid var(--md-sys-color-outline-variant);
  border-radius: var(--md-sys-shape-large);
  background: var(--md-sys-color-surface-container-low);
  transition: border-color 160ms var(--md-motion-emphasized), background-color 160ms var(--md-motion-emphasized);
}

.openapi-card.is-open {
  border-color: var(--md-sys-color-primary);
  background: var(--md-sys-color-surface-container);
}

.openapi-card__trigger {
  display: flex;
  width: 100%;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.625rem 0.75rem;
  padding: 0.8125rem 1rem;
  text-align: left;
  cursor: pointer;
}

.openapi-card__trigger:hover {
  background: rgba(79, 55, 139, 0.04);
}

:global(.dark) .openapi-card__trigger:hover {
  background: rgba(208, 188, 255, 0.06);
}

.openapi-method {
  display: inline-flex;
  min-width: 3.875rem;
  align-items: center;
  justify-content: center;
  border-radius: var(--md-sys-shape-small);
  padding: 0.1875rem 0.5rem;
  font-family: var(--font-mono);
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.03em;
}

.openapi-method[data-method='GET'] {
  background: rgba(43, 116, 199, 0.12);
  color: #1f64b0;
}
.openapi-method[data-method='POST'] {
  background: rgba(46, 133, 75, 0.13);
  color: #216e3a;
}
.openapi-method[data-method='PUT'],
.openapi-method[data-method='PATCH'] {
  background: rgba(176, 124, 16, 0.14);
  color: #8f6205;
}
.openapi-method[data-method='DELETE'] {
  background: rgba(201, 64, 74, 0.13);
  color: #b42d37;
}

:global(.dark) .openapi-method[data-method='GET'] {
  background: rgba(138, 180, 248, 0.16);
  color: #8ab4f8;
}
:global(.dark) .openapi-method[data-method='POST'] {
  background: rgba(129, 201, 149, 0.16);
  color: #81c995;
}
:global(.dark) .openapi-method[data-method='PUT'],
:global(.dark) .openapi-method[data-method='PATCH'] {
  background: rgba(253, 214, 99, 0.16);
  color: #fdd663;
}
:global(.dark) .openapi-method[data-method='DELETE'] {
  background: rgba(242, 139, 130, 0.16);
  color: #f28b82;
}

.openapi-path {
  min-width: 0;
  font-family: var(--font-mono);
  font-size: 0.84375rem;
  font-weight: 600;
  color: var(--md-sys-color-on-surface);
  overflow-wrap: anywhere;
}

.openapi-path__param {
  color: var(--md-sys-color-primary);
}

.openapi-summary {
  min-width: 10rem;
  flex: 1 1 12rem;
  font-size: 0.875rem;
  color: var(--md-sys-color-on-surface-variant);
}

.openapi-access {
  flex-shrink: 0;
  border-radius: var(--md-sys-shape-full);
  padding: 0.125rem 0.625rem;
  font-size: 0.75rem;
  font-weight: 500;
  background: var(--md-sys-color-surface-container-high);
  color: var(--md-sys-color-on-surface-variant);
}

.openapi-access[data-access='PUBLIC'] {
  background: rgba(46, 133, 75, 0.11);
  color: #216e3a;
}
.openapi-access[data-access='USER'] {
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
}
.openapi-access[data-access='MERCHANT'] {
  background: rgba(134, 82, 191, 0.12);
  color: #7441ad;
}
.openapi-access[data-access='PROTOCOL'] {
  background: var(--md-sys-color-primary-container);
  color: var(--md-sys-color-on-primary-container);
}

:global(.dark) .openapi-access[data-access='PUBLIC'] {
  background: rgba(129, 201, 149, 0.14);
  color: #81c995;
}
:global(.dark) .openapi-access[data-access='MERCHANT'] {
  background: rgba(197, 138, 249, 0.15);
  color: #c58af9;
}

.openapi-card__chevron {
  color: var(--md-sys-color-on-surface-variant);
  transition: transform 200ms var(--md-motion-emphasized);
}

.openapi-card__body {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  border-top: 1px solid var(--md-sys-color-outline-variant);
  background: var(--md-sys-color-surface);
  padding: 1rem 1.125rem 1.125rem;
}

.openapi-table-wrap {
  overflow-x: auto;
  border: 1px solid var(--md-sys-color-outline-variant);
  border-radius: var(--md-sys-shape-medium);
  background: var(--md-sys-color-surface-container-lowest);
}

.openapi-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.8125rem;
  text-align: left;
}

.openapi-table th {
  border-bottom: 1px solid var(--md-sys-color-outline-variant);
  background: var(--md-sys-color-surface-container-low);
  padding: 0.5rem 0.75rem;
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--md-sys-color-on-surface-variant);
  white-space: nowrap;
}

.openapi-table td {
  border-top: 1px solid var(--md-sys-color-outline-variant);
  padding: 0.5rem 0.75rem;
  vertical-align: top;
}

.openapi-table tbody tr:first-child td {
  border-top: 0;
}

.openapi-required {
  margin-inline-start: 0.375rem;
  border-radius: var(--md-sys-shape-full);
  background: var(--md-sys-color-error-container);
  padding: 0.0625rem 0.4375rem;
  font-size: 0.6875rem;
  font-weight: 600;
  color: var(--md-sys-color-on-error-container);
}

.openapi-status {
  display: inline-flex;
  align-items: center;
  border-radius: var(--md-sys-shape-small);
  background: rgba(46, 133, 75, 0.14);
  padding: 0.125rem 0.5rem;
  font-family: var(--font-mono);
  font-weight: 700;
  color: #216e3a;
}

:global(.dark) .openapi-status {
  background: rgba(129, 201, 149, 0.16);
  color: #81c995;
}

.openapi-sample {
  border-radius: var(--md-sys-shape-medium);
  background: var(--md-sys-color-surface-container-low);
  padding: 0.5rem 0.75rem;
}

.openapi-sample summary {
  cursor: pointer;
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--md-sys-color-primary);
  user-select: none;
}

.openapi-sample pre {
  margin-top: 0.5rem;
  max-height: 18rem;
  overflow: auto;
  font-family: var(--font-mono);
  font-size: 0.75rem;
  line-height: 1.55;
  color: var(--md-sys-color-on-surface);
}
</style>
