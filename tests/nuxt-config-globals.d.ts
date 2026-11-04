declare function defineNuxtConfig<T>(config: T): T
/** 测试直接引入插件模块时用到；运行期由用例在 vi.hoisted 里放一个恒等函数（见 user-business-lifecycle-plugin.test） */
declare function defineNuxtPlugin<T>(plugin: T): T
