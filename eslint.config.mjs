import withNuxt from './.nuxt/eslint.config.mjs'

const sourceIsolationPatterns = [{
  group: ['**/tests/**', '**/test-results/**', '**/target/**', '**/.tools/**'],
  message: 'Production modules must not import fixtures, diagnostics or generated test output.'
}]
const uiStatePatterns = [{
  group: ['**/composables/**', '**/components/**', '**/stores/**', '**/runtime/**'],
  message: 'Transport and model layers must not depend on UI state. Put pure shared policy in utils.'
}]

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
    'vue/no-multiple-template-root': 'off',
    'vue/no-v-html': 'error',
    'vue/no-mutating-props': ['error', { shallowOnly: true }]
  }
}, {
  // 只约束生产代码：测试为构造替身使用双重断言是正常且无风险的。
  files: ['app/**/*.ts', 'app/**/*.vue'],
  rules: {
    'no-restricted-imports': ['error', { patterns: sourceIsolationPatterns }],
    // `x as unknown as T` 会绕过全部类型检查。确有外部库边界需要时，就地写一行
    // eslint-disable 说明为什么不可避免——让每一次绕过都是被审查过的决定，而不是习惯。
    'no-restricted-syntax': ['error', {
      selector: 'TSAsExpression > TSAsExpression',
      message: '双重断言会绕过类型系统。请改用类型守卫或适配器；确属外部库边界时就地 disable 并说明理由。'
    }]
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
})
