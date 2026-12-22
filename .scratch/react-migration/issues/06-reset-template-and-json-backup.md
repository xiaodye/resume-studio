# 06: 还原原始模板与 JSON 备份导入导出

**What to build:** 给单份简历补上「重置起点」和「文件级备份」的闭环：用户可以随时把简历内容还原成初始示例模板（保留当前排版设置），也可以一键把整个工作区导出成 `.json` 文件，或者导入之前导出的 `.json` 来恢复。同时把数据模型里预埋的三箱存档字段删掉，工作区只保留一份草稿。

**Blocked by:** 01: TanStack Start 脚手架与可编辑 A4 简历最小闭环

**Status:** done

## 决策摘要（2026-12-23 grilling）

- 三箱存档和旧版 3.0 HTML 迁移（原 07）都不做了，见 spec 的 Out of Scope。
- 数据模型：`workspaceStoreSchema` 删掉 `activeSlot` / `slots`，只剩 `{ schemaVersion: 1, draft: { document, settings, updatedAt } }`。存储 key 继续用 `resume-studio:workspace:v1`；Zod `z.object` 默认会剥掉未知字段，线上已有的带 `slots` 的旧数据可以直接读出，不需要写迁移函数。`getActiveSnapshot` / `updateActiveSnapshot` 简化成直接读写 `draft`。
- 导出格式：和 `localStorage` 里存的结构一样（整个 `WorkspaceStore`），导入时用同一个 `workspaceStoreSchema` 校验。
- 入口：顶部栏「导出 PDF / 打印」左边放一个 HeroUI Dropdown「数据」，三项：导出 JSON 备份 / 导入 JSON 备份 / 还原原始模板（危险色）。
- 反馈：引入 HeroUI Toast（`ToastProvider` + `addToast`）。成功用 success Toast，失败用 danger Toast 并写明原因。
- 后悔药：不提供撤销。二次确认弹窗就是唯一的保护，弹窗里提示「建议先导出 JSON 备份」，并放一个顺手的导出按钮。

## Acceptance criteria

- [x] **数据模型精简**：删除 `activeSlot`、`slots`、`ActiveSlot` 类型以及 store 里的三箱分支；默认工作区工厂相应简化。把一份带 `activeSlot` / `slots` 的旧版 v1 数据写进 `localStorage` 后刷新，应用能正常恢复草稿，不会降级成默认模板。
- [x] **还原原始模板**：点「数据 → 还原原始模板」弹出 HeroUI 确认弹窗（带「建议先导出备份」提示和导出按钮）。确认后只把 `document` 换成初始示例简历（证件照、自定义 Logo 一起清掉），**保留当前 `settings`**（字号、行高、边距、配色、照片开关）。同时递增 `revision`，清空所有撤销栈，重置选中状态，立即落盘，弹出成功 Toast。点取消则什么都不变。预览缩放是视图状态，不受影响。
- [x] **导出 JSON 备份**：先把待保存的修改刷盘，再下载格式化的 JSON（2 空格缩进）。文件名是 `{姓名}-简历备份-YYYYMMDD-HHmm.json`：姓名取 header.name 的纯文本，为空时用「未命名」，文件名里的非法字符（`/\:*?"<>|` 和空白）替换成 `-`。导出成功弹 Toast。
- [x] **导入 JSON 备份**：选文件（`accept=".json,application/json"`）后先解析和校验：
  - 不是合法 JSON → danger Toast「文件不是有效的 JSON」；
  - Schema 校验失败 → danger Toast，写明第一个出错字段的路径（例如「缺少或非法字段：draft.document.header」）；`schemaVersion` 不是 1 时提示版本不兼容；
  - 以上两种情况都不改动当前工作区和 `localStorage`。
  - 校验通过 → 弹 HeroUI 确认弹窗，显示备份里的姓名和更新时间，带「建议先导出当前备份」提示和导出按钮。确认后整个替换工作区（内容和排版设置都换），递增 `revision`，清空撤销栈和选中状态，立即落盘，弹成功 Toast。取消则什么都不变。
  - 同一个文件可以连续导入两次（每次选完都重置 input 的 value）。
- [x] **测试**：在完整应用交互接缝下覆盖以下场景：还原模板后内容恢复但排版设置保留、撤销栈清空、取消不生效；导出文件名和内容正确（拦截下载）；导出 → 修改 → 导入能无损恢复；非 JSON、缺字段、类型错误、版本不符都会被拦下，且原数据不变；旧版带 `slots` 的 `localStorage` 能兼容读取。
