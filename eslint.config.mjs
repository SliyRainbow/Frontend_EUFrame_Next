import path from 'node:path'
import withNuxt from './.nuxt/eslint.config.mjs'

const PASCAL_VUE_RE = /^[A-Z][a-zA-Z0-9]*(\.(client|server))?\.vue$/
const CAMEL_TS_RE = /^[a-z][a-zA-Z0-9]*(\.(client|server))?\.ts$/
const DARK_PASTEL_BG_RE = /^(?:bg-(?:blue|red|green|amber)-[3-7]00|bg-emerald-[56]00)(?:\/\d+)?$/
const DARK_VARIANT_PASTEL_BG_RE = /^dark:(?:bg-(?:blue|red|green|amber)-[3-7]00|bg-emerald-[56]00)(?:\/\d+)?$/
const HOVER_ERROR_BG_RE = /^hover:bg-\[var\(--md-sys-color-error\)\]$/
const DARK_TEXT_OVERRIDE_RE = /^(?:dark:text-|text-\[var\(--md-(?:sys|custom)-color-on-)/
const HOVER_TEXT_OVERRIDE_RE = /^(?:dark:hover:text-|hover:text-\[var\(--md-(?:sys|custom)-color-on-)/
const PROJECT_ROOT = path.resolve(import.meta.dirname).replaceAll('\\', '/')

function splitClassTokens(value) {
  return typeof value === 'string' ? value.trim().split(/\s+/).filter(Boolean) : []
}

function extractDynamicClassBranches(expr) {
  if (!expr) return []
  switch (expr.type) {
    case 'Literal':
      return typeof expr.value === 'string' ? [splitClassTokens(expr.value)] : []
    case 'TemplateLiteral':
      return [expr.quasis.flatMap(quasi => splitClassTokens(quasi.value.cooked ?? quasi.value.raw))]
    case 'ConditionalExpression':
      return [
        ...extractDynamicClassBranches(expr.consequent),
        ...extractDynamicClassBranches(expr.alternate)
      ]
    case 'LogicalExpression':
      if (expr.operator === '&&') {
        return extractDynamicClassBranches(expr.right)
      }
      return [
        ...extractDynamicClassBranches(expr.left),
        ...extractDynamicClassBranches(expr.right)
      ]
    case 'ObjectExpression': {
      const branches = []
      for (const prop of expr.properties) {
        if (prop.type !== 'Property' || prop.computed) continue
        const keyText = prop.key.type === 'Literal'
          ? String(prop.key.value)
          : prop.key.type === 'Identifier'
            ? prop.key.name
            : null
        if (keyText) branches.push(splitClassTokens(keyText))
      }
      return branches
    }
    case 'ArrayExpression': {
      const shared = []
      const conditionalBranches = []
      for (const item of expr.elements) {
        if (!item || item.type === 'SpreadElement') continue
        if (item.type === 'Literal' && typeof item.value === 'string') {
          shared.push(...splitClassTokens(item.value))
        } else if (item.type === 'TemplateLiteral') {
          shared.push(...item.quasis.flatMap(quasi => splitClassTokens(quasi.value.cooked ?? quasi.value.raw)))
        } else {
          conditionalBranches.push(...extractDynamicClassBranches(item))
        }
      }
      if (!conditionalBranches.length) return [shared]
      return [shared, ...conditionalBranches.map(branch => [...shared, ...branch])]
    }
    default:
      return []
  }
}

function findDarkContrastViolation(tokens) {
  if (!tokens.includes('text-white')) return null
  const pastelBg = tokens.find(token => DARK_PASTEL_BG_RE.test(token))
  if (pastelBg) {
    const hasDarkText = tokens.some(token => DARK_TEXT_OVERRIDE_RE.test(token))
    const hasSafeDarkBg = tokens.some(token => token.startsWith('dark:bg-') && !DARK_VARIANT_PASTEL_BG_RE.test(token))
    if (!hasDarkText && !hasSafeDarkBg) {
      return { messageId: 'unguardedAccentTextWhite', data: { bg: pastelBg } }
    }
  }
  if (tokens.some(token => HOVER_ERROR_BG_RE.test(token))) {
    const hasHoverText = tokens.some(token => HOVER_TEXT_OVERRIDE_RE.test(token))
    if (!hasHoverText) {
      return { messageId: 'unguardedHoverErrorTextWhite', data: {} }
    }
  }
  return null
}

function resolveInternalDomainTarget(importerFile, sourceSpec) {
  if (!sourceSpec) return null
  if (sourceSpec.startsWith('~/') || sourceSpec.startsWith('@/')) {
    return `${PROJECT_ROOT}/app/${sourceSpec.slice(2)}`
  }
  if (sourceSpec.startsWith('~~/') || sourceSpec.startsWith('@@/')) {
    return `${PROJECT_ROOT}/${sourceSpec.slice(3)}`
  }
  if (sourceSpec.startsWith('./') || sourceSpec.startsWith('../')) {
    return path.resolve(path.dirname(importerFile), sourceSpec).replaceAll('\\', '/')
  }
  return null
}

const DECORATIVE_CHILD_TAGS = new Set(['uicon', 'u-icon', 'svg', 'md-ripple', 'input', 'textarea', 'select'])
const LABELED_FIELD_WRAPPERS = new Set(['formfield', 'form-field', 'authfieldshell', 'auth-field-shell'])
const MAIN_LANDMARK_ALLOWLIST = new Set([
  'app/components/layout/AppShell.vue',
  'app/error.vue',
  'app/pages/setup.vue',
  'app/components/system/SiteMaintenanceState.vue'
])

function getStaticAttr(el, attrName) {
  for (const attr of el.startTag?.attributes ?? []) {
    if (!attr.directive && attr.key?.name?.toLowerCase() === attrName) {
      return attr.value?.type === 'VLiteral' ? attr.value.value : ''
    }
  }
  return null
}

function getBoundAttr(el, attrName) {
  for (const attr of el.startTag?.attributes ?? []) {
    if (
      attr.directive
      && attr.key?.name?.name === 'bind'
      && attr.key?.argument?.name?.toLowerCase() === attrName
    ) {
      return attr
    }
  }
  return null
}

function hasNonEmptyAttr(el, attrName) {
  const staticVal = getStaticAttr(el, attrName)
  if (staticVal !== null) return staticVal.trim().length > 0
  const bound = getBoundAttr(el, attrName)
  if (!bound) return false
  const expr = bound.value?.expression
  if (!expr) return false
  if (expr.type === 'Literal') return typeof expr.value === 'string' ? expr.value.trim().length > 0 : Boolean(expr.value)
  return true
}

function isAriaHidden(el) {
  return getStaticAttr(el, 'aria-hidden') === 'true'
}

function hasAccessibleNameAttr(el) {
  return hasNonEmptyAttr(el, 'aria-label') || hasNonEmptyAttr(el, 'aria-labelledby')
}

function isHiddenInput(el) {
  const type = getStaticAttr(el, 'type')?.toLowerCase()
  if (type === 'hidden') return true
  if (type === 'file') {
    const cls = splitClassTokens(getStaticAttr(el, 'class') ?? '')
    if (cls.includes('hidden') || cls.includes('sr-only') || getStaticAttr(el, 'hidden') !== null) {
      return true
    }
  }
  return false
}

function hasVisibleTextOrAlt(el) {
  for (const child of el.children ?? []) {
    if (child.type === 'VText') {
      if (child.value.trim().length > 0) return true
    } else if (child.type === 'VExpressionContainer') {
      if (child.expression) return true
    } else if (child.type === 'VElement') {
      if (isAriaHidden(child)) continue
      const tag = child.name.toLowerCase()
      if (tag === 'slot') return true
      if (tag === 'img') {
        if (hasNonEmptyAttr(child, 'alt')) return true
        continue
      }
      if (DECORATIVE_CHILD_TAGS.has(tag)) continue
      if (hasVisibleTextOrAlt(child)) return true
    }
  }
  return false
}

function findAncestor(el, predicate) {
  let cur = el.parent
  while (cur) {
    if (cur.type === 'VElement' && predicate(cur)) return cur
    cur = cur.parent
  }
  return null
}

function collectLabelForValues(root) {
  const staticFors = new Set()
  let hasDynamicFor = false
  function walk(node) {
    if (!node) return
    if (node.type === 'VElement') {
      if (node.name.toLowerCase() === 'label' && hasVisibleTextOrAlt(node)) {
        const staticFor = getStaticAttr(node, 'for')
        if (staticFor && staticFor.trim()) staticFors.add(staticFor.trim())
        if (getBoundAttr(node, 'for')) hasDynamicFor = true
      }
      for (const child of node.children ?? []) walk(child)
    }
  }
  walk(root)
  return { staticFors, hasDynamicFor }
}

const euframeArchitecturePlugin = {
  rules: {
    'filename-case': {
      meta: {
        type: 'layout',
        docs: {
          description: 'Enforce PascalCase for Vue components and camelCase for non-route TypeScript modules.'
        },
        schema: [{
          type: 'object',
          properties: {
            style: { enum: ['camelCase', 'PascalCase'] }
          },
          additionalProperties: false
        }],
        messages: {
          invalidPascalVue: 'Component filename "{{name}}" must use PascalCase (e.g. ShowcaseVideoPlayer.vue).',
          invalidCamelTs: 'Module filename "{{name}}" must use camelCase without hyphens (e.g. fmp4Session.ts).'
        }
      },
      create(context) {
        const physicalFilename = context.physicalFilename ?? context.filename
        if (!physicalFilename || physicalFilename.startsWith('<')) return {}
        const base = path.basename(physicalFilename)
        const style = context.options[0]?.style
        return {
          Program(node) {
            if (style === 'PascalCase' && !PASCAL_VUE_RE.test(base)) {
              context.report({ node, messageId: 'invalidPascalVue', data: { name: base } })
            } else if (style === 'camelCase' && !CAMEL_TS_RE.test(base)) {
              context.report({ node, messageId: 'invalidCamelTs', data: { name: base } })
            }
          }
        }
      }
    },
    'domain-boundary': {
      meta: {
        type: 'problem',
        docs: {
          description: 'Enforce unidirectional bounded-context isolation between feature slices.'
        },
        schema: [{
          type: 'object',
          properties: {
            forbidDomains: { type: 'array', items: { type: 'string' } },
            reason: { type: 'string' }
          },
          additionalProperties: false
        }],
        messages: {
          forbiddenDomain: '{{reason}}'
        }
      },
      create(context) {
        const physicalFilename = (context.physicalFilename ?? context.filename)?.replaceAll('\\', '/')
        if (!physicalFilename || physicalFilename.startsWith('<')) return {}
        const forbid = new Set(context.options[0]?.forbidDomains ?? [])
        const reason = context.options[0]?.reason ?? 'Cross-domain import violates module boundary.'

        function checkSource(node, spec) {
          const resolved = resolveInternalDomainTarget(physicalFilename, spec)
          if (!resolved) return
          const match = /\/app\/features\/([^/]+)\//.exec(resolved)
          if (match && forbid.has(match[1])) {
            context.report({ node, messageId: 'forbiddenDomain', data: { reason } })
          }
        }

        return {
          ImportDeclaration(node) {
            if (typeof node.source?.value === 'string') checkSource(node, node.source.value)
          },
          ExportNamedDeclaration(node) {
            if (typeof node.source?.value === 'string') checkSource(node, node.source.value)
          },
          ExportAllDeclaration(node) {
            if (typeof node.source?.value === 'string') checkSource(node, node.source.value)
          }
        }
      }
    },
    'dark-accent-contrast': {
      meta: {
        type: 'problem',
        docs: {
          description: 'Disallow pairing literal text-white with dark-mode pastel MD3 accent backgrounds without a paired on-* or dark override.'
        },
        schema: [],
        messages: {
          unguardedAccentTextWhite: 'Avoid pairing "{{bg}}" with "text-white" without a dark-mode foreground/background override; use a paired MD3 primitive (.ui-surface--primary, .ui-surface--success, .ui-surface--error) or explicit dark:text-[var(--md-sys-color-on-*)] token.',
          unguardedHoverErrorTextWhite: 'Pair "hover:bg-[var(--md-sys-color-error)]" on a "text-white" element with "hover:text-[var(--md-sys-color-on-error)]" so dark-mode hover contrast stays >= 4.5:1.'
        }
      },
      create(context) {
        const parserServices = context.sourceCode?.parserServices ?? context.parserServices
        if (!parserServices?.defineTemplateBodyVisitor) return {}

        return parserServices.defineTemplateBodyVisitor({
          VStartTag(node) {
            const staticTokens = []
            const dynamicBranches = []
            let reportNode = node

            for (const attr of node.attributes) {
              if (!attr.directive && attr.key?.name === 'class' && attr.value?.type === 'VLiteral') {
                staticTokens.push(...splitClassTokens(attr.value.value))
                reportNode = attr
              } else if (
                attr.directive
                && attr.key?.name?.name === 'bind'
                && attr.key?.argument?.name === 'class'
                && attr.value?.expression
              ) {
                dynamicBranches.push(...extractDynamicClassBranches(attr.value.expression))
                reportNode = attr
              }
            }

            const candidateSets = dynamicBranches.length
              ? [staticTokens, ...dynamicBranches.map(branch => [...staticTokens, ...branch])]
              : [staticTokens]

            const reported = new Set()
            for (const tokens of candidateSets) {
              const violation = findDarkContrastViolation(tokens)
              if (!violation) continue
              const key = `${violation.messageId}:${violation.data.bg ?? ''}`
              if (reported.has(key)) continue
              reported.add(key)
              context.report({
                node: reportNode,
                messageId: violation.messageId,
                data: violation.data
              })
            }
          }
        })
      }
    },
    'a11y-control-name': {
      meta: {
        type: 'problem',
        docs: {
          description: 'Require programmatic accessible names on form controls (<input>, <textarea>) and icon-only buttons (<button>, <md-icon-button>).'
        },
        schema: [],
        messages: {
          missingFormControlName: 'Form control <{{tag}}> must have a programmatic accessible name via <label>, FormField/AuthFieldShell, aria-label, or aria-labelledby (WCAG 4.1.2 / 1.3.1 / 3.3.2).',
          missingIconButtonName: 'Icon-only <{{tag}}> must have a programmatic accessible name via aria-label or aria-labelledby (WCAG 4.1.2).'
        }
      },
      create(context) {
        const parserServices = context.sourceCode?.parserServices ?? context.parserServices
        if (!parserServices?.defineTemplateBodyVisitor) return {}

        let labelInfo = null
        function getLabelInfo(node) {
          if (labelInfo) return labelInfo
          let root = node
          while (root.parent && root.parent.type === 'VElement') root = root.parent
          labelInfo = collectLabelForValues(root)
          return labelInfo
        }

        return parserServices.defineTemplateBodyVisitor({
          VElement(node) {
            const tag = node.name.toLowerCase()
            if (isAriaHidden(node)) return

            if (tag === 'input' || tag === 'textarea') {
              if (tag === 'input' && isHiddenInput(node)) return
              if (hasAccessibleNameAttr(node)) return

              const wrappingLabel = findAncestor(node, el => el.name.toLowerCase() === 'label')
              if (wrappingLabel && hasVisibleTextOrAlt(wrappingLabel)) return

              const hasId = hasNonEmptyAttr(node, 'id')
              if (hasId) {
                const insideWrapper = findAncestor(node, el => LABELED_FIELD_WRAPPERS.has(el.name.toLowerCase()))
                if (insideWrapper) return
                const { staticFors, hasDynamicFor } = getLabelInfo(node)
                const staticId = getStaticAttr(node, 'id')?.trim()
                if (staticId && staticFors.has(staticId)) return
                if (hasDynamicFor) return
              }

              context.report({
                node: node.startTag,
                messageId: 'missingFormControlName',
                data: { tag }
              })
              return
            }

            if (tag === 'md-icon-button') {
              if (hasAccessibleNameAttr(node)) return
              context.report({
                node: node.startTag,
                messageId: 'missingIconButtonName',
                data: { tag }
              })
              return
            }

            if (tag === 'button') {
              if (hasAccessibleNameAttr(node)) return
              if (hasVisibleTextOrAlt(node)) return
              context.report({
                node: node.startTag,
                messageId: 'missingIconButtonName',
                data: { tag }
              })
            }
          }
        })
      }
    },
    'a11y-landmark-structure': {
      meta: {
        type: 'problem',
        docs: {
          description: 'Forbid nested <main> landmarks outside root shells and require accessible names on visible <nav> and <aside> landmarks.'
        },
        schema: [],
        messages: {
          nestedMainLandmark: 'Do not render <main> outside root shells (AppShell.vue, error.vue, setup.vue, SiteMaintenanceState.vue); use <div> or <section> instead (WCAG 1.3.1 / 2.4.1).',
          missingLandmarkName: 'Visible <{{tag}}> landmark must have an accessible name via aria-label or aria-labelledby (WCAG 1.3.1 / 2.4.1).'
        }
      },
      create(context) {
        const parserServices = context.sourceCode?.parserServices ?? context.parserServices
        if (!parserServices?.defineTemplateBodyVisitor) return {}

        const physicalFilename = context.physicalFilename ?? context.filename
        const relativePath = physicalFilename && !physicalFilename.startsWith('<')
          ? path.relative(PROJECT_ROOT, path.resolve(physicalFilename)).replaceAll('\\', '/')
          : ''
        const allowsMain = MAIN_LANDMARK_ALLOWLIST.has(relativePath)

        return parserServices.defineTemplateBodyVisitor({
          VElement(node) {
            const tag = node.name.toLowerCase()
            if (tag !== 'main' && tag !== 'nav' && tag !== 'aside') return
            if (isAriaHidden(node) || findAncestor(node, isAriaHidden)) return

            if (tag === 'main') {
              if (!allowsMain) {
                context.report({
                  node: node.startTag,
                  messageId: 'nestedMainLandmark'
                })
              }
              return
            }

            if (!hasAccessibleNameAttr(node)) {
              context.report({
                node: node.startTag,
                messageId: 'missingLandmarkName',
                data: { tag }
              })
            }
          }
        })
      }
    }
  }
}

const sourceIsolationPatterns = [{
  group: ['**/tests/**', '**/test-results/**', '**/target/**', '**/.tools/**'],
  message: 'Production modules must not import fixtures, diagnostics or generated test output.'
}]
const uiStatePatterns = [{
  group: ['**/composables/**', '**/components/**', '**/stores/**', '**/runtime/**'],
  message: 'Transport and model layers must not depend on UI state. Put pure shared policy in utils.'
}]
const noDoubleAssertionRule = {
  selector: 'TSAsExpression > TSAsExpression',
  message: '双重断言会绕过类型系统。请改用类型守卫或适配器；确属外部库边界时就地 disable 并说明理由。'
}

export default withNuxt({
  ignores: [
    '.nuxt/**',
    '.euframe-cache/**',
    '.output/**',
    'coverage/**',
    'public/**'
  ],
  rules: {
    'no-debugger': 'error',
    'no-console': ['warn', { allow: ['warn', 'error'] }],
    'no-control-regex': 'off',
    '@typescript-eslint/no-dynamic-delete': 'off',
    // app/ 下当前 0 处 any，提为 error 把干净状态变成不变量
    '@typescript-eslint/no-explicit-any': 'error',
    '@typescript-eslint/no-invalid-void-type': 'off',
    '@typescript-eslint/no-unused-vars': ['error', {
      argsIgnorePattern: '^_',
      caughtErrorsIgnorePattern: '^_',
      varsIgnorePattern: '^_'
    }],
    '@typescript-eslint/unified-signatures': 'off',
    // Existing codebase uses concise single-line callbacks such as `onMounted(() => { void load() })`.
    '@stylistic/max-statements-per-line': 'off',
    // Preserve compact single-line Vue tags and avoid churn against existing template assertions.
    'vue/max-attributes-per-line': 'off',
    'vue/no-multiple-template-root': 'off',
    'vue/no-v-html': 'error',
    'vue/no-mutating-props': ['error', { shallowOnly: true }],
    'vue/no-deprecated-slot-attribute': ['error', { ignoreParents: ['/^md-/'] }]
  }
}, {
  // 只约束生产代码：测试为构造替身使用双重断言是正常且无风险的。
  files: ['app/**/*.ts', 'app/**/*.vue'],
  rules: {
    'no-restricted-imports': ['error', { patterns: sourceIsolationPatterns }],
    // `x as unknown as T` 会绕过全部类型检查。确有外部库边界需要时，就地写一行
    // eslint-disable 说明为什么不可避免——让每一次绕过都是被审查过的决定，而不是习惯。
    'no-restricted-syntax': ['error', noDoubleAssertionRule, {
      selector: 'NewExpression[callee.type="MemberExpression"][callee.object.name="Intl"][callee.property.name="DateTimeFormat"]',
      message: '禁止直接调用 new Intl.DateTimeFormat(...)，请改用 app/utils/dateTime.ts 中的 formatBusinessTimestamp 以固定业务时区 Asia/Shanghai。'
    }]
  }
}, {
  // 业务时区日期时间工具模块内部允许直接使用 Intl.DateTimeFormat，仍保留双重断言约束。
  files: ['app/utils/dateTime.ts', 'app/utils/relativeTime.ts', 'app/utils/messageTime.ts'],
  rules: {
    'no-restricted-syntax': ['error', noDoubleAssertionRule]
  }
}, {
  files: ['server/**/*.ts'],
  rules: {
    'no-restricted-imports': ['error', { patterns: sourceIsolationPatterns }]
  }
}, {
  files: ['app/services/**/*.ts', 'app/features/**/api/**/*.ts', 'app/features/**/model/**/*.ts'],
  rules: {
    'no-restricted-imports': ['error', {
      patterns: [...sourceIsolationPatterns, ...uiStatePatterns]
    }]
  }
}, {
  files: ['app/services/**/*.ts'],
  rules: {
    'no-restricted-imports': ['error', {
      patterns: [...sourceIsolationPatterns, ...uiStatePatterns, {
        group: ['**/features/**'],
        message: 'Shared transport and authentication must not depend on business features.'
      }]
    }]
  }
}, {
  files: ['app/features/**/api/**/*.ts'],
  rules: {
    'no-restricted-imports': ['error', {
      paths: ['vue', 'pinia', '#imports', '#app'],
      patterns: [...sourceIsolationPatterns, ...uiStatePatterns]
    }]
  }
}, {
  files: ['app/features/**/model/**/*.ts'],
  rules: {
    'no-restricted-imports': ['error', {
      paths: ['vue', 'pinia', '#imports', '#app'],
      patterns: [
        ...sourceIsolationPatterns,
        ...uiStatePatterns,
        { group: ['**/api/**', '**/services/**', '**/realtime/**', '**/presentation/**'],
          allowTypeImports: true,
          message: 'Models may share contract types but must not execute transport, presentation or reactive state.' }
      ]
    }]
  }
}, {
  files: ['app/features/media/**/*.ts'],
  plugins: { euframe: euframeArchitecturePlugin },
  rules: {
    'no-restricted-imports': ['error', {
      paths: ['vue', 'pinia', '#imports', '#app'],
      patterns: [...sourceIsolationPatterns, ...uiStatePatterns]
    }],
    'euframe/domain-boundary': ['error', {
      forbidDomains: ['content', 'commerce', 'forum', 'discovery', 'decoration', 'content-pass', 'wallet-pay', 'mascot'],
      reason: 'Horizontal media infrastructure must remain domain-neutral and never depend on vertical business slices.'
    }]
  }
}, {
  files: ['app/features/commerce/**/*.ts'],
  plugins: { euframe: euframeArchitecturePlugin },
  rules: {
    'euframe/domain-boundary': ['error', {
      forbidDomains: ['content', 'forum'],
      reason: 'Commerce domain modules must not depend on content or forum domains; share cross-cutting contracts via features/media or utils.'
    }]
  }
}, {
  files: ['app/features/user/**/*.ts'],
  plugins: { euframe: euframeArchitecturePlugin },
  rules: {
    'euframe/domain-boundary': ['error', {
      forbidDomains: ['commerce', 'content', 'forum', 'discovery'],
      reason: 'User domain modules mirror euframe-user and must not depend on commerce, content, forum or discovery.'
    }]
  }
}, {
  files: ['app/features/wallet-pay/**/*.ts'],
  plugins: { euframe: euframeArchitecturePlugin },
  rules: {
    'euframe/domain-boundary': ['error', {
      forbidDomains: ['decoration', 'content-pass', 'commerce', 'content', 'forum', 'discovery'],
      reason: 'Wallet-pay shared kernel must remain below vertical virtual-goods slices and never depend on decoration, content-pass, commerce, content, forum or discovery.'
    }]
  }
}, {
  files: ['app/features/decoration/**/*.ts'],
  plugins: { euframe: euframeArchitecturePlugin },
  rules: {
    'euframe/domain-boundary': ['error', {
      forbidDomains: ['content-pass', 'commerce', 'content', 'forum', 'discovery'],
      reason: 'Decoration domain must stay isolated from content-pass, commerce, content, forum and discovery; share wallet pricing and listing rules via features/wallet-pay.'
    }]
  }
}, {
  files: ['app/features/content-pass/**/*.ts'],
  plugins: { euframe: euframeArchitecturePlugin },
  rules: {
    'euframe/domain-boundary': ['error', {
      forbidDomains: ['decoration', 'commerce', 'content', 'forum', 'discovery'],
      reason: 'Content-pass domain must stay isolated from decoration, commerce, content, forum and discovery; share wallet pricing and listing rules via features/wallet-pay.'
    }]
  }
}, {
  files: ['app/features/forum/**/*.ts'],
  plugins: { euframe: euframeArchitecturePlugin },
  rules: {
    'euframe/domain-boundary': ['error', {
      forbidDomains: ['commerce', 'discovery', 'decoration', 'content-pass', 'wallet-pay', 'mascot'],
      reason: 'Forum domain modules must remain isolated from commerce, virtual-shop, mascot and discovery slices.'
    }]
  }
}, {
  files: ['app/features/message/**/*.ts'],
  plugins: { euframe: euframeArchitecturePlugin },
  rules: {
    'euframe/domain-boundary': ['error', {
      forbidDomains: ['commerce', 'content', 'forum', 'discovery', 'decoration', 'content-pass', 'wallet-pay', 'mascot'],
      reason: 'Messaging and notification modules must remain isolated from vertical content, forum, commerce and discovery slices.'
    }]
  }
}, {
  files: ['app/features/moderation/**/*.ts'],
  plugins: { euframe: euframeArchitecturePlugin },
  rules: {
    'euframe/domain-boundary': ['error', {
      forbidDomains: ['commerce', 'content', 'forum', 'discovery', 'decoration', 'content-pass', 'wallet-pay', 'mascot'],
      reason: 'Moderation reporting contract must stay domain-neutral and never depend on vertical business slices.'
    }]
  }
}, {
  files: ['app/composables/ui/**/*.ts'],
  rules: {
    'no-restricted-imports': ['error', {
      patterns: [...sourceIsolationPatterns, {
        group: ['**/features/**', '**/stores/**'],
        message: 'Design-system UI composables must remain domain-neutral and never depend on business features or stores.'
      }]
    }]
  }
}, {
  files: ['app/components/ui/**/*.vue', 'app/components/ui/**/*.ts'],
  rules: {
    'no-restricted-imports': ['error', {
      patterns: [...sourceIsolationPatterns, {
        group: ['**/features/**', '**/services/**', '**/stores/**', '**/runtime/**'],
        message: 'Design-system UI primitives must remain domain-neutral and never depend on features, services, stores or runtimes.'
      }]
    }]
  }
}, {
  files: ['app/components/shared/**/*.vue', 'app/components/shared/**/*.ts'],
  plugins: { euframe: euframeArchitecturePlugin },
  rules: {
    'euframe/domain-boundary': ['error', {
      forbidDomains: ['commerce', 'moderation', 'user', 'decoration', 'content-pass', 'wallet-pay', 'forum', 'discovery'],
      reason: 'Shared components must remain cross-domain and never couple to vertical business slices; place domain-specific components in their owning folder.'
    }]
  }
}, {
  files: ['app/**/*.vue'],
  plugins: { euframe: euframeArchitecturePlugin },
  rules: {
    'euframe/dark-accent-contrast': 'error',
    'euframe/a11y-control-name': 'error',
    'euframe/a11y-landmark-structure': 'error'
  }
}, {
  files: ['app/components/**/*.vue'],
  plugins: { euframe: euframeArchitecturePlugin },
  rules: {
    'euframe/filename-case': ['error', { style: 'PascalCase' }]
  }
}, {
  files: [
    'app/composables/**/*.ts',
    'app/features/**/*.ts',
    'app/services/**/*.ts',
    'app/stores/**/*.ts',
    'app/utils/**/*.ts',
    'app/config/**/*.ts',
    'app/runtime/**/*.ts',
    'app/plugins/**/*.ts',
    'app/types/**/*.ts',
    'app/i18n/locales/*/*.ts',
    'server/middleware/**/*.ts',
    'server/plugins/**/*.ts',
    'server/utils/**/*.ts'
  ],
  plugins: { euframe: euframeArchitecturePlugin },
  rules: {
    'euframe/filename-case': ['error', { style: 'camelCase' }]
  }
})
