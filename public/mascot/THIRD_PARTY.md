# 第三方来源与模型归属

网页包包含以下运行库。原始代码与许可声明保留在对应目录中，自有组件的 MIT 许可不改变第三方许可或素材归属。

| 内容                             | 来源及许可说明                                                                                                                                                                                                           |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `vendor/live2dcubismcore.min.js` | 工作区已有的 Live2D Cubism Core 5.0.0，逐字节沿用。许可声明见 `vendor/Core-NOTICE.md` 及 [Live2D 许可原文](https://www.live2d.com/eula/live2d-proprietary-software-license-agreement_en.html)。                          |
| `vendor/playback.js`             | 基于 Cubism Web Framework 提交 `d4da0aa07e47d2c1e4f5fa7ea6047861ea5e5d0b` 的 22 个模块和本项目参数适配器。许可见 `vendor/Cubism-LICENSE.md`，上游为 [CubismWebFramework](https://github.com/Live2D/CubismWebFramework)。 |
| SG1 原画、纹理和模型             | 权利归原作者或相应权利人。自有代码许可不授予角色素材的再分发或商业使用授权。                                                                                                                                             |

源码包另保留 Umamo 提交 `f9a2dc0eeb744337fbb50daa6614bfa839b3eddf` 的导出修复：`source/umamo-color-counts.patch` 修正 CountInfo 的颜色池数量，适用随附的 GPL-3.0-only 许可。该修复用于导出模型，不在网页中运行。`source/bundle-playback.cjs` 记录播放模块的构建方式。

开发检查工具只用于本地维护，不随网页运行包加载。历史插件实验和 PHP 测试不属于当前网页交付。
