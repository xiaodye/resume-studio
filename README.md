# 简历工坊 · Resume Studio

> 把工作项目收敛回工作经历，与个人作品清晰分离——一款面向长期自用的纯前端 A4 简历工作台。

[![Online Demo](https://img.shields.io/badge/在线体验-resume.x--pages.cc.cd-183e59?style=flat-square)](https://resume.x-pages.cc.cd)
[![React 19](https://img.shields.io/badge/React-19-149eca?style=flat-square&logo=react&logoColor=white)](https://react.dev/)
[![TanStack Start](https://img.shields.io/badge/TanStack-Start-ef4444?style=flat-square)](https://tanstack.com/start)
[![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS-v4-38bdf8?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178c6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)

![简历工坊编辑器预览](docs/images/editor-preview.png)

## 为什么要做这个项目？

市面上免费的、收费的简历工具（魔方简历、职徒简历、卡码简历等）我几乎都用过一圈，但写着写着总会遇到两个让人难受的结构问题：

1. **工作经历和项目经历割裂，写起来又啰嗦又重复**：大多数模板把「工作/实习经历」和「项目经历」强行拆成两个平级板块，没法把在某家公司做过的项目直接收拢到对应的工作经历下面。结果同一段工作不得不先在工作经历里概括一遍，再到下面的项目经历里把同一家公司的项目再写一遍，整份简历来回重复、白白浪费版面。
2. **公司实战项目和个人展示作品混作一谈**：很多人除了工作/实习项目，还会放自己的开源项目、独立作品或内容账号。传统排版把公司项目和个人作品全塞进同一个「项目经历」板块里，面试官很难一眼区分哪些是团队业务实战、哪些是个人作品展示。

于是有了 **简历工坊（Resume Studio）**：

- **项目收敛回工作经历**：每段工作/实习经历下直接挂载多个子项目，每个子项目自带独立时间栏、职责范围、项目背景与要点列表，彻底告别重复书写。
- **独立的个人作品 / 项目板块**：底部独立的「项目经历」板块专门留给个人作品、开源仓库或独立实践，视觉风格与工作子项目高度统一，但语义边界一眼分明。
- **内置公司与平台 Logo + 学校强调标签**：工作经历与个人作品支持一键配置公司/平台 Logo，教育背景支持可自定义的学校强调标签（如 `211 / 双一流`），视觉辨识度高而不花哨。
- **苹方字体，舒展不拥挤**：优先采用系统原生 **PingFang SC（苹果苹方）**（Windows 自动回退微软雅黑），并刻意保持系统原生字体渲染而不开启 `antialiased` 字体平滑，避免 macOS 苹方字重发虚变细；配合 `mm` / `pt` 印刷级度量，信息密度高但读起来不局促。
- **自动分页提示 + 原生高清 PDF**：实时测算 A4 纸面高度并提示页数，通过浏览器原生打印自动分页，完整保留矢量文字、系统字体与可点击超链接。
- **100% 本地运行，无需登录**：所有数据仅保存在本地浏览器，不经过任何后端服务器；同时支持干净的结构化 JSON 备份导入导出，方便纳入 Git 或直接交给 AI 按岗位润色后再导回。

---

## 核心特性

### 1. 收敛式经历结构与清晰层次

- **固定高扫读效率的板块顺序**：个人信息 → 教育背景 → 技能与工具 → 工作 / 实习经历 → 项目经历（个人作品），核心技能前置到学历下方；清空任意板块后自动隐藏，不留多余空白。
- **公司经历内置多子项目**：单家公司下可自由增删多个子项目，每个子项目具备独立右对齐起止时间栏、`|` 分隔的职责范围、项目背景与圆点要点列表。
- **自适应公司名列宽**：针对中文长公司名优化网格布局，无论是否展示 Logo，公司名均保持单行显示、不挤压岗位与时间栏。

### 2. Logo、学校标签与可选证件照

- **内置 34 家主流公司 / 平台 Logo**：覆盖腾讯、阿里巴巴、字节跳动、抖音、美团、京东、拼多多、百度、小红书、华为、苹果、谷歌、Meta、英伟达、GitHub、Anthropic 等，支持中英文关键词搜索一键替换。
- **支持自定义本地 Logo**：上传 JPG / PNG / WebP 图片（纯前端本地等比缩放处理），或一键移除 Logo 并自动收起占位列宽。
- **教育背景与证件照**：支持多段学历管理、可自定义的学校强调标签（独立配色，清空即隐藏）；证件照默认隐藏，按投递岗位一键开关。

### 3. A4 所见即所得直编与纯净富文本

- **点哪改哪**：直接在标准 `210mm × 297mm` A4 纸面上编辑，内置中文输入法（IME）组词保护与行内换行处理，清空字段仍保留可点击区域。
- **纯净粘贴引擎**：从飞书文档、Google Docs 或网页复制“正常文字 + 加粗文字 + 链接”的混合内容时，自动剥离外部字体、字号、背景色、假加粗与危险协议，只保留干净的加粗、换行与有效超链接。
- **友好的超链接体验**：支持弹窗插入/编辑/取消链接（自动补全 `https://` 与 `mailto:`），也支持输入或粘贴裸网址失焦自动转链；纸面普通点击正常编辑，按住 `⌘ / Ctrl + 点击` 在新标签页打开验证。
- **分域撤销保护**：支持文字编辑撤销（最多 50 步），以及教育经历、工作/项目经历、子项目、要点的独立删除撤销栈，放心调整结构。

### 4. 精细排版控制与原生打印自动分页

- **实时页数提示与缩放预览**：纸面顶部工具栏实时显示 `A4 · 当前内容适合 1 页` 或 `预计至少 N 页，打印导出时自动分页`，支持「适应屏幕」「100%」「125%」三档预览缩放。
- **所见即所得排版微调**：通过左侧滑块实时调整正文字号（`8.5–12 pt`）、行距（`1.15–1.60`）、要点间距（`0–6 pt`）、左右页边距（`7–16 mm`）、上下页边距（`5–16 mm`）以及主色 / 强调色。
- **零重型依赖的原生打印 PDF**：不引入臃肿的第三方 PDF 字体库，动态同步 `@page` 尺寸与页边距，精调 `@media print` 分页保护（标题不孤立在页尾，单条要点、教育条目与图片尽量不被拦腰截断），自动隐藏工作台 UI 与编辑辅助线，导出高清矢量 PDF。

### 5. 多简历管理与结构化 JSON 备份

![多简历管理工作台预览](docs/images/dashboard-preview.png)

- **多版本简历管理**：管理页提供实时 A4 缩略图预览，支持新建、复制为新简历、重命名、删除，以及编辑器顶部内联改名与下拉快捷切换，轻松维护面向不同岗位的简历版本。
- **本地 IndexedDB 持久化**：所有修改自动防抖写入浏览器 IndexedDB（含存储异常降级提示与旧版 `localStorage` 自动迁移）。
- **轻量 JSON 导入导出**：底层完全采用强类型结构化 JSON（而非脆弱的 `innerHTML`），支持单份简历一键导出/导入 `.json`（带 Zod Schema 严格校验），方便跨设备同步、Git 管理或交由 AI 辅助润色。

---

## 使用小贴士

| 操作                | 快捷键 / 说明                                                                                          |
| ------------------- | ------------------------------------------------------------------------------------------------------ |
| 文字加粗 / 取消加粗 | 选中文字后按 `⌘ + B`（macOS）或 `Ctrl + B`（Windows）                                                  |
| 打开纸面超链接      | 按住 `⌘ + 点击`（macOS）或 `Ctrl + 点击`（Windows）                                                    |
| 快速插入超链接      | 直接输入或粘贴 `https://...` 网址，失焦后自动转为可点击链接                                            |
| 替换 Logo           | 直接点击纸面上的公司/项目 Logo 槽，或通过左侧「公司 / 平台 Logo」面板操作                              |
| 导出最佳效果 PDF    | 点击「导出 PDF / 打印」，在系统打印面板中**取消勾选页眉和页脚**、**勾选背景图形**、缩放保持默认 `100%` |

---

## 技术栈与工程设计

| 维度       | 选型                                                                               |
| ---------- | ---------------------------------------------------------------------------------- |
| 应用框架   | TanStack Start + TanStack Router（纯前端 SPA 预渲染，保留全栈扩展能力）            |
| UI 与样式  | React 19 + TypeScript + HeroUI + Tailwind CSS v4 + Lucide Icons                    |
| 构建与编译 | Vite 8 + React Compiler（Oxc）                                                     |
| 状态与校验 | TanStack Store + Zod v4                                                            |
| 本地存储   | 浏览器 IndexedDB（含内存降级兜底）                                                 |
| 质量保障   | Oxlint + Oxfmt + Vitest + Testing Library + Playwright（无头 Chrome 打印排版 E2E） |
| 托管部署   | Cloudflare Workers / Static Assets（`cf` CLI）                                     |

### 几个关键的工程实现细节

- **结构化行内富文本模型（`InlineNode[]`）**：每个可编辑字段均建模为受 Zod 校验的 `text` / `link` / `break` 节点数组，将 `contenteditable` 浏览器差异收敛在单一受控组件 [InlineRichText.tsx](src/components/InlineRichText.tsx) 中，彻底避免 `innerHTML` 脏 DOM 污染。
- **A4 纸面与 UI 样式严格隔离**：纸面排版与 `@media print` 规则独立维护在 [resume-paper.css](src/styles/resume-paper.css)（非 Tailwind `@layer`，精准覆盖 Preflight 重置），确保工作台样式升级不会破坏 A4 精确尺寸与分页表现。
- **原生字体渲染保留**：全局刻意不启用 `antialiased` 字体平滑，保证 macOS 下苹方（`PingFang SC`）的常规与粗体字重对比清晰、导出 PDF 与屏幕所见一致。

### 目录结构

```text
src/
├── assets/       # 内置 34 家公司 / 平台 Logo 资产与检索逻辑
├── backup/       # 结构化 JSON 备份序列化、Zod 校验与导入导出
├── components/   # 工作台、管理页、A4 纸面、行内富文本与弹窗组件
├── domain/       # 强类型简历 Schema、默认示例模板与不可变领域变更
├── editor/       # 富文本选区上下文与工具栏交互桥接
├── layout/       # A4 纸面缩放计算、溢出分页测算与动态 @page 规则
├── media/        # 本地 Logo / 证件照 Canvas 等比缩放与上传校验
├── rich-text/    # InlineNode 双向转换、剪贴板清洗与 URL 规范化
├── routes/       # TanStack Router 路由（管理页 `/` 与编辑器 `/editor/$resumeId`）
├── store/        # TanStack Store 编辑器状态与 IndexedDB 简历仓库
├── styles/       # 独立隔离的 A4 纸面与打印样式表
└── test/         # 完整应用挂载集成测试与富文本纯函数单测
```

---

## 本地开发

环境要求：**Node.js 22+**、**pnpm**

```bash
# 安装依赖
pnpm install

# 启动本地开发服务器（默认 http://localhost:3000）
pnpm dev
```

### 常用校验与构建命令

```bash
pnpm lint          # Oxlint 静态检查
pnpm format:check  # Oxfmt 格式校验（自动格式化请运行 pnpm format）
pnpm typecheck     # TypeScript 类型检查
pnpm test          # Vitest 单元测试与完整应用集成测试
pnpm build         # 生产构建
pnpm test:e2e      # 无头 Chrome 打印样式与 A4 排版回归检查（需本机安装 Chrome）
```

### 部署

项目已配置 Cloudflare 部署（见 [cloudflare.config.ts](cloudflare.config.ts)），也可直接将构建产物部署到任意静态托管平台：

```bash
pnpm build
pnpm deploy
```

---

## 后续规划

- [ ] 教育背景支持学校 Logo 选择与自定义上传
- [ ] 支持板块与经历条目的拖拽排序
- [ ] 更多排版细节预设与导出体验优化
