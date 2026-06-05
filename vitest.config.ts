import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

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
    environment: 'happy-dom',
    globals: true,
    setupFiles: ['./tests/setup.ts']
  }
})
