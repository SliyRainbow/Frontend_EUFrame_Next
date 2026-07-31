import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { configDefaults, defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [
    // @vitejs/plugin-vue 默认会把 <img src="/foo.png"> 当成需要 import 的静态
    // 资源去解析，单测环境下会被当作 file:///foo.png 然后让 vite 报错。Nuxt
    // runtime 用的是 public 目录原样下发，不需要这种转换——直接关掉。
    vue({
      template: {
        transformAssetUrls: {
          includeAbsolute: false,
          img: []
        }
      }
    })
  ],
  resolve: {
    alias: {
      '#imports': fileURLToPath(new URL('./tests/mocks/nuxt-imports.ts', import.meta.url))
    }
  },
  test: {
    exclude: [...configDefaults.exclude, 'tests/e2e/**'],
    environment: 'happy-dom',
    environmentOptions: {
      happyDOM: {
        settings: {
          navigation: {
            disableMainFrameNavigation: true,
            disableChildFrameNavigation: true,
            disableChildPageNavigation: true,
            disableFallbackToSetURL: true
          }
        }
      }
    },
    globals: true,
    setupFiles: ['./tests/setup.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary', 'html', 'lcov'],
      reportsDirectory: './coverage',
      include: ['app/**/*.{ts,vue}'],
      exclude: [
        'app/**/*.d.ts',
        'app/app.vue',
        'app/error.vue',
        'app/layouts/**',
        'app/pages/**'
      ],
      thresholds: {
        // Full-source baseline (not only files touched by tests). Raise monotonically as legacy views gain tests.
        statements: 60,
        branches: 55,
        functions: 60,
        lines: 65
      }
    }
  }
})
