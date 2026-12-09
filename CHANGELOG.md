# 版本更新清单（CHANGELOG）

> 规则：每次更新版本（如递增 `sw.js` 中的 `CACHE_NAME` 版本号）**之前**，必须先在本清单中记录新版本号、日期与主要变更内容，方便后续查阅与回溯。

| 版本号 (`CACHE_NAME`) | 日期 | Commit | 主要变更说明 |
| :--- | :--- | :--- | :--- |
| `fitpulse-v1-shell-20` | 2026-12-09 | — | 全面体验与工程优化：Toast 升级 Top-Layer `popover="manual"` 彻底解决弹窗遮挡并支持删除「撤销」；替换原生 `window.confirm` 为内置底部确认弹窗；PWA 启动页配色同步浅色主题并新增 `.assetsignore` 过滤非运行部署文件；训练页新增「分化模板」、一键「同上周」与防后台休眠「组间休息倒计时」；周期页新增 7/30/90 天体重趋势、动作渐进超负荷/1RM 曲线、可点击跳转图表、7 天本地备份提醒与版本号/手动检查更新；周历条支持左右滑动切周；清理遗留无用 CSS、拆分 `charts.js`/`timer.js` 并加入按日索引缓存 |
| `fitpulse-v1-shell-19` | 2026-12-07 | `af9e87f` | 修复 iOS 独立 PWA 底部导航栏被裁切问题：移除 `html, body` 上导致 `black-translucent` 物理全屏高度被 `innerHeight` 截断的 `position: fixed; inset: 0; overflow: hidden`，恢复 `min-height: var(--app-height, 100dvh)` 布局流；改用非滚动区域 `touchmove` 拦截防整页橡皮筋回弹，并为 `.main-content` 补齐底部安全区留白 |
| `fitpulse-v1-shell-18` | 2026-12-07 | `65b3c42` | 全面消除移动端网页感与拖动放大问题：锁定视口防双指/双击缩放（含 iOS `gesture*` 与多指触控拦截）、全局禁用长按文本选中放大镜与系统菜单（保留输入框可选）、固定外壳防整页橡皮筋回弹、隐藏网页滚动条、底部弹窗标题栏同步支持下滑关闭、Tab 切换平滑微动效及日期选择器 16px 防自动放大 |
| `fitpulse-v1-shell-17` | 2026-12-06 | `96b8189` | 采用 Style A（Apple Health 极简 Bento）重设计：7 天周历条、核心热量圆环 + 三大营养素整合卡片、Bento 微型趋势图、悬浮毛玻璃底栏 + 快捷记录 FAB、默认浅色主题 |
| `fitpulse-v1-shell-16` | 2026-12-04 | `54e9d34` | 原生应用感 UI 优化：精简标签、胶囊选择器、横向套餐卡片、点击整行编辑与弹窗内删除、数量步进器、SVG 图标、弹窗拖拽条与下滑关闭 |
| `fitpulse-v1-shell-15` | 2026-12-04 | `c4ab21d` | 新增显式睡眠日期选择器、RFM+BMI 体脂估算、每周围度面板与清爽浅色主题 |
| `fitpulse-v1-shell-14` | 2026-12-04 | `95fa568` | 完成 11 项 UX、计算精度、合并去重、图表与 PWA 可靠性审计优化 |
| `fitpulse-v1-shell-13` | 2026-12-04 | `03a4868` | 扩充内置食物库至 383 条去重条目，新增 16 套常用套餐、零食分类与多词搜索 |
| `fitpulse-v1-shell-12` | 2026-12-04 | `cfb0a43` | 参照 Keep 数据校准中式菜肴、外卖与常见饮品热量及营养素 |
| `fitpulse-v1-shell-11` | 2026-12-04 | `e7aa4ee` | 扩充内置食物库至 185 条校验条目，补充中式家常菜、去重与常见可食部换算 |
| `fitpulse-v1-shell-10` | 2026-12-04 | `9084bd6` | 通过全高 flex 外壳与物理视口高度同步修复 iOS 独立 PWA 底部留白问题 |
| `fitpulse-v1-shell-9` | 2026-12-04 | `47a7422` | 有氧动作库新增呼啦圈及对应单元测试 |
| `fitpulse-v1-shell-8` | 2026-12-04 | `b12cb08` | 强制校验有氧坡度范围、真实日历日期、进行中周期截断、体重/变化量边界及左右侧围度 |
| `fitpulse-v1-shell-7` | 2026-12-04 | `bbd89d1` | 新增 Service Worker 自动检查更新与无感刷新机制 |
| `fitpulse-v1-shell-6` | 2026-12-04 | `f62085a` | 修复 iOS 独立 PWA 首次启动底部标签栏间隙问题 |
| `fitpulse-v1-shell-5` | 2026-12-04 | `7be0483` | 新增睡眠时段重叠防护、记录编辑流程、自定义套餐、档案边界校验与嵌套备份校验 |
| `fitpulse-v1-shell-4` | 2026-12-04 | `c11d56d` | 阻止 iOS Safari 输入框自动放大并优化原生触控体验 |
| `fitpulse-v1-shell-3` | 2026-12-04 | `f534470` | 修复 iOS 独立 PWA 顶部安全区重叠问题 |
| `fitpulse-v1-shell-2` | 2026-12-04 | `b64ffb0` | 新增 iOS 180px 与 512px PNG PWA 图标并更新离线缓存清单 |
| `fitpulse-v1-shell-1` | 2026-12-04 | `90565c1` | 实现 FitPulse V1 离线 PWA：IndexedDB 持久化、扩充食物/动作库、ACSM 有氧代谢计算与无限 7 天周期 |
