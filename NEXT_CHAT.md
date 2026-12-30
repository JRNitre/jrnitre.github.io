# JRNitre 博客开发交接 Prompt

请用中文继续协助我开发个人技术博客，主要内容是嵌入式开发和 3D 打印。先读取当前项目和适用的 AGENTS.md，核对实际文件。以下是截至 2026-12-12 的背景，待办清单不代表已经授权实施。

## 协作约定

- 只有在我明确要求开始编码、编辑或执行其他写入操作后才能写文件。讨论、评估、询问可行性时只读。超出授权范围先问我。
- 如非必要，不使用 Computer Use 自主调试。已授权开发时可以运行命令行测试和构建，界面交互请给我具体验收步骤。
- 如果涉及 Git 提交，遵守我的 AGENTS.md 格式。标题采用 `feat(scope)：中文摘要` 等形式，正文用“实现内容”列出变更，末尾记录实际 Agent、模型、推理强度。不要猜测或沿用示例模型。
- 保留现有中文界面、深浅主题、移动端和 Swup 导航体验。新增界面文案放入 `src/config/ui.ts`，颜色、间距优先用现有设计变量。

## 项目位置与技术栈

- Windows PowerShell，实际项目根目录为 `C:\Users\jrnitre\Desktop\MAShiroTec\02_Temp\26y1211_Blog\astro-theme-chapter-main`。不要在上一级运行开发脚本。
- Astro 7 + Chapter 主题，静态构建。使用 React、Tailwind、Swup、Expressive Code、MathJax、PhotoSwipe、Pagefind。依赖管理以项目的 pnpm 版本和 `pnpm-lock.yaml` 为准。
- 常用命令为 `npm.cmd run dev`、`npm.cmd run build`、`npm.cmd run preview`。测试可用 `npm.cmd test -- --pool=threads --minWorkers=1 --maxWorkers=1`。避免同时运行会更新 Astro 内容缓存的多个构建或检查命令。
- `src/config/site.ts` 管理站点信息、分类与标签。文章位于 `src/content/blog/`，路由为 `src/pages/post/[...slug].astro`，布局为 `src/layouts/Post.astro`，正文样式在 `src/styles/article-prose.css`。

## 已完成

1. 中文 UI、首页左下角 JRNitre 等宽字样动效、移除暂停按钮与背景竖线动效、放宽文章阅读宽度。时区为 Asia/Shanghai，邮箱使用 mailto，归档分类已修正为 Writing。网站中文字体优先使用设备本地 HarmonyOS Sans SC。
2. Ctrl + K 搜索基于 Pagefind，支持中文、代码、标题与标签、摘要高亮、章节跳转、最近搜索和索引失效回退。开发索引由 `src/lib/pagefind-dev.ts` 生成，生产索引由 `astro.config.mjs` 在构建完成时生成。草稿只在开发环境展示。
3. 本次目标已完成。Markdown 的 `typst` 围栏由 `plugins/remark/typst.mjs` 在构建时调用项目内 Typst CLI 0.15.1，按深浅色分别生成透明 SVG。每块只支持单页，使用内嵌图片、图注、替代文字和 PhotoSwipe 放大。插件按源码在内存中缓存最近 32 组图。浏览器无需加载 Typst。图中的字形是矢量路径，需要检索的说明请写在正文和图注里。

## Typst 使用与维护

示例草稿位于 `src/content/blog/typst-demo.md`。开发时访问 `/post/typst-demo/` 测试主题切换、放大、图注与源码。最小写法如下。

```typst caption="电功率公式" alt="电功率等于电压乘以电流"
#text(fill: accent, size: 18pt)[$P = U dot I$]
```

只想展示源码时使用 `typst source`。每个插图独立编译，预设 `dark`、`ink`、`accent`。主题文件是 `typst/theme.typ`，本地素材路径相对于项目的 `typst/` 目录。修改共享主题或本地依赖后，需重新触发受影响文章的编译，必要时强制刷新 Astro 内容缓存。

已验证 Fletcher 与 CeTZ。第一次引用 Typst Universe 的包时构建机需要联网或事先缓存，内置示例没有外部 Typst 包依赖。构建环境需要安装开发依赖和对应平台的可选原生包。插图在构建机上优先使用 HarmonyOS Sans SC，缺失时使用随项目安装的 Noto 中文字体。

```typst caption="ESP32-S3 通过 SPI 驱动 OLED"
#import "@preview/fletcher:0.6.0" as fletcher: *
#diagram(
  node((0,0), [ESP32-S3]),
  node((2,0), [OLED]),
  edge((0,0), (2,0), "->", [SPI]),
)
```

本轮验证通过 42 项测试，生产构建收录 10 篇文章，开发环境包含两篇草稿。没有做浏览器交互验收。文章数量后续会变化。

## 后续功能计划（本轮确认）

- [ ] 专业提示块。支持注意事项、实验说明、故障和解决方案。
- [x] 交互式逻辑分析仪。已实现 Markdown 波形、CSV 导入、缩放平移、双游标测量和基础协议标注，待界面验收。写法和预览见 `src/content/blog/hello.md` 的「交互式逻辑分析仪」一节。
- [x] 寄存器位域表。支持点击查看字段说明、访问属性、掩码、编码及数值试算，待界面验收。示例见 `src/content/blog/hello.md` 的「寄存器位域表」一节。
- [ ] 技术术语悬浮解释。复用全站术语库，兼顾键盘和触屏。
- [x] 文章修订记录。示例见 `src/content/blog/hello.md` 的 Frontmatter 和「文章修订记录」一节。已完成命令行验证，待界面验收。
- [ ] i18n 英文独立 URL 切换（已挂起）。以 About 为例，中文保留 `/about/`，英文使用 `/en/about/`，分别加载 `src/content/about.md` 和 `src/content/about.en.md`。语言菜单可在两版间切换，直接打开或分享链接时以 URL 指定的语言为准。

### 文章修订记录

- 在文章的 `revisions` 数组里追加 `version`（带引号的版本号）、`date`（YYYY-MM-DD）和 `changes`（非空说明列表）。按日期倒序显示，同一天后写的在前。最新记录决定页头版本号和更新时间，以及 SEO 修改日期。没有记录时沿用 `updatedDate`。
- 桌面端在右侧章节列表下方显示时间线。优先保留章节空间，放不下完整时间线时折叠，手动选择保持到切换文章。移动端展开目录后可查看默认收起的修订记录。少于两个章节时独立显示修订记录。
- 界面验收时访问 `/post/hello/`，先改变窗口高度验证自动折叠，再手动展开或收起，检查窄屏、深浅主题和切换文章后的状态。用 `/post/vulkan/` 对照无修订记录的布局。

其余待办等待明确的开发指令。

## 早期计划（历史记录，以当前代码为准）

按我的原计划保留下列顺序。每项开始前以新对话中明确提出的目标为准。

1. 图片对比滑块。建议优先考虑打印效果前后对比、鼠标与触屏拖动、键盘操作、与 PhotoSwipe 的事件冲突。
2. GitHub 仓库卡片。讨论仓库地址输入方式、展示字段、静态构建时的缓存与网络失败回退。
3. 参数表格。等我补充具体需求，暂不展开。
4. 短记。讨论独立入口、内容格式、与文章归档及搜索的关系。
5. 站点统计。先区分静态内容统计和需要访客数据的访问统计，再确定范围。
6. 全站写作字数统计

## 额外研究方向，尚未实施

我希望可以同时用 Markdown 和独立的 `.typ` 文件写文章。这与当前 Markdown 插图是两个层次。请先评估，不要直接改动文章系统。

- 本机已用同一个 Typst 引擎在内存中试验 HTML 导出，中文标题、段落、列表、数学公式可输出 HTML 和 MathML。官方仍将 HTML 导出列为实验功能，复杂页面布局不能保证与 PDF 一致。
- 可考虑用 Astro 自定义内容加载器读入 `.typ`，与 Markdown 共享文章字段、排序和路由。先明确元数据格式、同名 slug 冲突、草稿和资源路径。正文保留语义化 HTML，精确布局图形局部使用 SVG，需要印刷排版时可额外生成 PDF。
- 接入时检查章节锚点、阅读进度、Pagefind 开发与生产索引、分类、标签、RSS、移动端和主题切换。先做一个隔离原型，保留普通 Markdown 的兼容性。

参考 [Typst HTML 导出](https://typst.app/docs/reference/html/)、[Astro Content Loader API](https://docs.astro.build/en/reference/content-loader-reference/)。

请先简要核对已完成状态。如果我只发送本交接内容，先给出下一项的方案并等待明确开发指令。
