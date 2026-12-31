declare module '*.vue' {
  import type { DefineComponent } from 'vue'

  const component: DefineComponent<Record<string, unknown>, Record<string, unknown>, unknown>
  export default component
}

declare module '*.vue?raw' {
  const source: string
  export default source
}

// 组件里的样式副作用导入（如裁剪器的 style.css）：测试的 tsconfig 不带 vite/client 的类型
declare module '*.css'
