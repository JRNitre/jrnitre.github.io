---
title: '本站的排版与语法'
description: '这篇文章本身就是示例：章节目录、代码块、公式、表格、图片对比与 Typst 插图，还有引用、脚注和任务列表。'
pubDate: '2026-12-13'
category: 'Guides'
tags: ['Markdown', 'Code', 'Math']
---

这篇兼作写作参考。下面出现的每一种效果都是真实渲染结果，写新文章时可以直接照抄。

## 章节与目录

每个 `##` 会变成右侧目录里带编号的一项，`###` 挂在所属章节下面。目录里的 `1 / 6` 是当前阅读位置，不是页码；滚动时高亮会跟着走，点一下就能跳过去。

至少两个章节的文章才会出现目录；窄屏时它收在页头下方的一条横栏里，点开就是完整列表。

### 三级标题也会进目录

像这一行，它是三级标题，会在目录里缩进显示在所属章节下面。

## 代码块

代码块由 Expressive Code 渲染：浅色用 GitHub Light，深色用 Tokyo Night。右上角平时显示语言，鼠标移上去淡出，给复制按钮让位；带文件标题的块和终端类语言不显示语言标签。

给代码块加 `title` 会变成编辑器标签页的样子。行号默认开启，写 `showLineNumbers=false` 可以关掉：

```ts title="src/lib/slugify.ts"
export const slugify = (s: string) => s.toLowerCase().replace(/\s+/g, '-');
```

用 `{3}` 高亮某几行，`ins={6}` 和 `del={7}` 标出新增与删除：

```ts {3} ins={6} del={7}
import { getCollection } from 'astro:content';

export async function getPosts() {
  const posts = await getCollection('blog');
  return posts.filter((post) => !post.data.isDraft)
    .sort((a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf());
}
```

整个块是 diff 时，写成 `diff lang="ts"` 就会保留增删配色和语法高亮：

```diff lang="ts"
- return posts;
+ return posts.filter((post) => !post.data.isDraft);
```

长代码可以折叠无关紧要的开头，读者点一下就能展开。这里用 `collapse={1-4}` 收起前四行：

```ts collapse={1-4}
import { getCollection } from 'astro:content';

const posts = await getCollection('blog');

export default posts.map((post) => ({
  url: `/post/${post.id}/`,
  title: post.data.title,
}));
```

命令和输出放在一个块里时用 `shellsession`，行号会自动关掉：

```shellsession
$ npm.cmd run test
Test Files  13 passed (13)
     Tests  79 passed (79)
```

## 公式与表格

行内公式用单个美元符号，比如二分查找的复杂度是 $O(\log n)$，哈希表查找平均是 $O(1)$。独立成行的公式用两个美元符号：

$$
P(A \mid B) = \frac{P(B \mid A)\,P(A)}{P(B \mid A)\,P(A) + P(B \mid \neg A)\,P(\neg A)}
$$

公式在构建时由 MathJax 转成 SVG，读者不会额外下载数学库；过长的公式在自己的框里横向滚动，不会把页面撑破。

GitHub 风格的表格支持列对齐，宽表格同样在自己的框里滚动：

| 结构 | 查找 | 插入 | 有序 |
| :--- | :---: | :---: | ---: |
| 数组 | $O(n)$ | $O(1)$ | 否 |
| 有序数组 | $O(\log n)$ | $O(n)$ | 是 |
| 哈希表 | $O(1)$ | $O(1)$ | 否 |
| 平衡树 | $O(\log n)$ | $O(\log n)$ | 是 |

## 图片与对比

普通图片点击可以打开大图：滚轮或双击缩放，点一下关闭。

![同一段圆弧在 0.08 mm 层高下的分层示意](./figures/layer-008.svg)

要看前后差异时用对比块：以 `> [!compare]` 开头，接两张同尺寸图片，方括号里是替代文字，双引号里是滑块两端的标签。省略标签时默认显示「调整前」和「调整后」。

> [!compare] 同一段圆弧，两种层高下的台阶宽度不同。橙色虚线是设计轮廓。
> ![层高 0.32 mm，圆弧顶部的台阶较宽](./figures/layer-032.svg "0.32 mm")
> ![层高 0.08 mm，台阶更细、更贴近圆弧](./figures/layer-008.svg "0.08 mm")

拖动分界线切换左右；用 Tab 选中滑块后，方向键微调，Home 和 End 直接看整张图。脚本没加载时两张图会上下排列，内容不会丢。

## Typst 插图

Typst 既能写公式，也能画图表和框图。每段围栏独立编译成深浅两套透明 SVG，跟随主题切换，点击同样可以放大；主题预设了正文色 `ink`、强调色 `accent` 和开关 `dark`，图里可以直接引用。

先是最简单的一种，一行公式：

```typst caption="电功率与电压、电流的关系" alt="电功率 P 等于电压 U 乘以电流 I"
#text(size: 16pt)[$P = U dot I$]
```

坐标轴、刻度和图例都要自己画，但也不长。下面用 51 个采样点画两条电阻的伏安特性曲线，100 Ω 的线更陡，1 kΩ 的更平缓：

```typst caption="两个阻值的伏安特性曲线" alt="横轴电压 0 到 5 V，纵轴电流 0 到 50 mA。100 Ω 的实线从原点升到 50 mA，1 kΩ 的虚线只升到 5 mA。"
// 电压单位 V，电流单位 mA
#let current(u, r) = 1000 * u / r
#let voltage = range(51).map(i => i / 10)
#set text(size: 11pt)
#let orange = if dark { rgb("#ffb86b") } else { rgb("#bd540d") }
#let muted = ink.transparentize(23%)
#let gridline = 0.55pt + ink.transparentize(83%)
#let at(x, y, body, anchor: -50%) = context {
  let d = measure(body)
  place(top + left, dx: x + anchor * d.width, dy: y - d.height / 2, body)
}
#let rule(a, b, stroke: gridline) = place(top + left, line(start: a, end: b, stroke: stroke))
#let trace(points, stroke) = place(top + left, curve(
  curve.move(points.first()), ..points.slice(1).map(curve.line), stroke: stroke,
))
#let x(u) = 38pt + (u / 5) * 430pt
#let y(i) = 244pt - (i / 50) * 190pt
#block(width: 500pt, height: 299pt, {
  at(6pt, 13pt, strong[电流 I / mA], anchor: 0%)
  rule((287pt, 13pt), (309pt, 13pt), stroke: 2pt + accent)
  at(316pt, 13pt, [100 Ω], anchor: 0%)
  let dashed = (paint: orange, thickness: 1.8pt, dash: "dashed")
  rule((386pt, 13pt), (408pt, 13pt), stroke: dashed)
  at(415pt, 13pt, [1 kΩ], anchor: 0%)

  for i in range(0, 51, step: 10) {
    rule((x(0), y(i)), (x(5), y(i)))
    at(28pt, y(i), text(fill: muted, str(i)), anchor: -100%)
  }
  for u in range(0, 6) {
    rule((x(u), y(0)), (x(u), y(50)))
    at(x(u), 260pt, text(fill: muted, str(u)))
  }
  at(250pt, 285pt, [电压 U / V])

  trace(voltage.map(u => (x(u), y(current(u, 100)))), 2.2pt + accent)
  trace(voltage.map(u => (x(u), y(current(u, 1000)))), dashed)
})
```

框图用 `grid` 和 `rect` 就够了，不必画坐标轴：

```typst caption="从传感器采集到 OLED 显示" alt="BME280 经 I²C 连接 ESP32-S3，再经 SPI 连接 OLED，中间箭头表示数据方向。"
#let chip(name, role) = rect(
  width: 108pt, inset: 12pt, radius: 6pt,
  stroke: 0.8pt + accent,
  fill: accent.transparentize(92%),
  align(center)[
    #text(weight: "bold")[#name]
    #v(3pt)
    #text(size: 9pt)[#role]
  ],
)

#grid(
  columns: (auto, 64pt, auto, 64pt, auto),
  align: center + horizon,
  chip("BME280", "温湿度采集"),
  text(fill: accent)[I²C →],
  chip("ESP32-S3", "数据处理"),
  text(fill: accent)[SPI →],
  chip("OLED", "状态显示"),
)
```

只想展示源码时，在围栏后加 `source`，它会当成普通代码块渲染：

```typst source
#text(size: 16pt)[$P = U dot I$]
```

每段围栏只编译单页。图注写在 `caption` 里，画面描述写在 `alt` 里，两者都会出现在 HTML 中；图里的文字是矢量路径，搜索和复制都拿不到，所以需要被检索的说明要写在正文或图注里。引用 Typst Universe 的包（比如 Fletcher）时，构建机需要联网或事先缓存。

## 其他常用写法

引用：

> 程序首先是写给人读的，只是顺便让机器执行。
>
> —— Harold Abelson 与 Gerald Jay Sussman

脚注适合放补充说明，会统一收在文章末尾并保留返回原位的链接。[^1]

[^1]: 脚注按被引用的顺序编号，而不是按定义的顺序。

任务列表适合教程里的检查项：

- [x] 写好正文
- [x] 补上图注和替代文字
- [ ] 把 `isDraft` 改成 `false`

有序列表里也能嵌代码：

1. 本地预览：

   ```sh
   npm.cmd run dev
   ```

2. 构建并检查 `dist/` 的产物。

新文章用 `npm run new` 生成，frontmatter 会自动填好并标成草稿；正文里用 `##` 分章，最后把 `isDraft` 改掉就是发布。
