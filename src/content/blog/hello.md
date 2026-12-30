---
title: 本站的排版与语法
category: Guides
tags:
  - Markdown
  - Code
  - Math
pubDate: 2026-12-13
isDraft: false
description: 这篇文章本身就是示例：章节目录、代码块、公式、表格、图片对比与 Typst 插图，还有引用、脚注和任务列表。
createdDate: 2026-12-13
updatedDate: 2026-12-31
revisions:
  - version: "1.0"
    date: 2026-12-13
    changes:
      - 发布本站的排版与语法示例
  - version: "1.1"
    date: 2026-12-30
    changes:
      - 增加文章修订记录的写法
      - 补充桌面和手机上的查看方式
  - version: "1.2"
    date: 2026-12-31
    changes:
      - 修改措辞
aiAssisted: true
---


这篇兼作写作参考。下面出现的每一种效果都是真实渲染结果，写新文章时可以直接照抄。

## 章节与目录

每个 `##` 会变成右侧目录里带编号的一项，`###` 挂在所属章节下面。点击对应的标题即可跳转到对应的位置。

> 至少两个章节的文章才会出现目录

### 三级标题也会进目录

像这一行，它是三级标题，会在目录里缩进显示在所属章节下面。

## 文章修订记录

在文章开头的两行 `---` 之间加入 `revisions`。每次修订在末尾追加一项，版本号用引号包起来，避免 `1.10` 被当作数字读成 `1.1`。

```yaml
revisions:
  - version: '1.0'
    date: '2026-12-13'
    changes:
      - 初次发布
  - version: '1.1'
    date: '2026-12-30'
    changes:
      - 补充接线图
      - 更正示例中的时钟频率
```

页头显示最新版本，更新时间取自最新一条记录，可以省略 `updatedDate`。同一天修订多次时，最后写的排在最上面。每个版本号只能用一次，日期不能早于发布日期。

这篇文章就带有修订记录。在右侧目录下方点「修订记录」可以展开或收起时间线。空间不够时它会自动收起，优先显示章节。手机上先展开顶部目录，再点「修订记录」。不足两个章节时可直接点「修订记录」。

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

## 交互式逻辑分析仪

下面模拟一次 SPI 读取。时钟空闲时为低，数据在上升沿采样。先看 MOSI 上的命令 `0x9F`，再沿着时间轴看 MISO 返回的 `0xEF` 和 `0x40`。

```logic SPI · 读取器件 ID
step = 0.5 us
CS:   1110 0000000000000000 0000000000000000 0000000000000000 0111
SCLK: 0000 0101010101010101 0101010101010101 0101010101010101 0000
MOSI: 0000 1100001111111111 0000000000000000 0000000000000000 0000
MISO: 0000 0000000000000000 1111110011111111 0011000000000000 0000
```

A、B 默认框住第一个字节，8 个周期共 8 µs。要测时钟频率，把两个游标分别拖到相邻的两个上升沿，读数应为 `Δt = 1 µs`、`1/Δt = 1 MHz`。

- 点波形依次放置 A、B，或直接拖动游标。靠近跳变时会吸附，按住 Alt 可自由定位。
- 用加减按钮缩放，按住 Ctrl 或 ⌘ 滚轮缩放可以对准鼠标位置。放大后左右拖动波形，或在下方总览条里快速跳转。总览条显示跳变最多的通道，点击倍率复位。
- 用 Tab 选中波形后，按左右键平移、加减键缩放、Home 复位。选中游标后用左右键微调，按住 Shift 加快。

在 Markdown 里写 `logic` 围栏，第一行的 `step` 表示每个 0 或 1 持续的时间。通道名后接英文冒号，各行采样数相同，空格只用于分组。

```md
~~~logic PWM · 两种脉宽
step = 1 us
PWM: 0 11000000 11110000 10
~~~
```

通道名决定如何解码，大小写不限。其他名称只画波形。

| 通道名 | 解码方式 |
| :--- | :--- |
| SCLK（或 SCK）、MOSI、MISO | SPI 模式 0，高位在前，每组 8 位。可省略一条数据线，CS 或 /CS 为可选的低有效片选 |
| SCL、SDA | I²C，7 位地址、读写方向、数据和 ACK / NACK |
| TX、RX 或 UART | 在 `step` 或 CSV 表头前加一行 `baud = 115200`，按指定波特率解析 8N1 |
| PWM、PWM1 等 | 用相邻两个上升沿计算周期、频率和高电平占空比 |

也可以直接把 CSV 放进围栏。首列用 `Time [s]`、`Time [ms]`、`Time [us]` 或 `Time [ns]`，时间严格递增。首行采样作为零点，最后一行标记结束时间。每次跳变记录一次各通道电平即可。

```logic PWM · 10 kHz 调光
Time [us],PWM
0,0
10,1
35,0
110,1
160,0
210,1
285,0
310,1
320,0
```

试着用 CSV 按钮载入本机文件，数据只在浏览器里处理。文件使用逗号分隔，最多 16 个数字通道、2 MiB。点击回转箭头可返回文章示例。

## 寄存器位域表

上面的 SPI 波形里，时钟空闲时为低，数据在第一个边沿采样。点下面的 `CPOL` 和 `CPHA`，可以看到这两个条件分别由哪一位控制。

```register SPI_CR1 SPI 控制寄存器 1
width = 16
offset = 0x00
reset = 0x0000
focus = BR

15 BIDIMODE rw | 选择 SPI 数据线的连接方式。
  0 = 双线，收发各用一根线
  1 = 单线，收发共用一根线
14 BIDIOE rw | 在单线双向模式下控制引脚方向。
  0 = 接收
  1 = 发送
13 CRCEN rw | 控制硬件 CRC 计算。修改前需停用 SPI。
  0 = 关闭
  1 = 开启
12 CRCNEXT rw | 指定接下来的传输是否进入 CRC 阶段。
  0 = 传输数据
  1 = 传输 CRC
11 DFF rw | 指定每帧包含的位数。修改前需停用 SPI。
  0 = 8 位
  1 = 16 位
10 RXONLY rw | 双线模式下，可关闭发送端，仅接收数据。
  0 = 全双工
  1 = 只接收
9 SSM rw | 决定片选信号 NSS 由外部引脚提供，还是由软件通过 SSI 指定。
  0 = 硬件管理
  1 = 软件管理
8 SSI rw | 当 SSM 为 1 时，这一位决定内部 NSS 信号的电平。
  0 = 低电平
  1 = 高电平
7 LSBFIRST rw | 选择一帧内首个移出的数据位。
  0 = 最高位在前
  1 = 最低位在前
6 SPE rw | 控制 SPI 外设的启用状态。
  0 = 停用
  1 = 启用
5:3 BR rw | 主机通过分频产生串行时钟。假设外设时钟为 48 MHz，选择 010 后，SCK 为 6 MHz。
  000 = PCLK ÷ 2
  001 = PCLK ÷ 4
  010 = PCLK ÷ 8
  011 = PCLK ÷ 16
  100 = PCLK ÷ 32
  101 = PCLK ÷ 64
  110 = PCLK ÷ 128
  111 = PCLK ÷ 256
2 MSTR rw | 选择本设备在 SPI 总线中的角色。
  0 = 从机
  1 = 主机
1 CPOL rw | 决定没有数据传输时 SCK 的电平。
  0 = 空闲时为低电平
  1 = 空闲时为高电平
0 CPHA rw | 指定每个时钟周期中用于采样数据的边沿。
  0 = 第一个边沿
  1 = 第二个边沿
```

试算时先点「复位」，将 `BR` 选为 `010`，再将 `MSTR` 选为 `1`。此时第 4 位和第 2 位为 1，合起来是 `0x0014`。点字段名只会切换说明，选编码才会改变试算值。也可以用左右方向键切换位域。

位定义参考 [STM32F407 参考手册 RM0090 第 28.5.1 节](https://www.st.com/resource/en/reference_manual/rm0090-stm32f407-advanced-armbased-32bit-mcus-stmicroelectronics.pdf#page=919)。试算只演示位组合，不会连接硬件，也不模拟外设状态。

在文章里用 `register` 围栏，后面写寄存器名和可选的中文标题。下面是一个虚构的 8 位寄存器示例。

```md
~~~register CTRL 控制寄存器
width = 8
offset = 0x04
reset = 0x00
focus = MODE
7 READY r | 数据准备完成后由硬件置位。
2:1 MODE rw | 选择工作模式。
  00 = 待机
  01 = 单次
  10 = 连续
0 EN rw | 模块使能。
  0 = 关闭
  1 = 开启
~~~
```

`width` 可取 8、16、32，默认 32。每行按「高位:低位 名称 访问属性 | 说明」填写，单个位只写位号，空缺处自动标为保留位。编码按位宽补齐前导零。`focus` 指定初始选中的字段，省略时选中最先写的字段。

填写 `reset` 后可以试算。读写位 `rw` 和只写位 `w` 可以选编码，没有列出编码时直接输入十进制值。只读位 `r` 和其他特殊访问属性仅供查阅。

## 3D 打印切片参数

分享图纸时，可以把用到的工艺参数附在正文里。下面用一个 0.16 mm 预设演示排版，数值仅作示例。切到「支撑」就能看到关闭支撑后仍然可用的选项。

```slicer 0.16mm High Quality @BBL X2D
[质量]
# 层高
层高 = 0.16 mm
首层层高 = 0.2 mm
混色子层 = [ ]

# 线宽
默认 = 0.42 mm
首层 = 0.5 mm
首层填充 = 0.5 mm
外墙 = 0.42 mm
内墙 = 0.45 mm
顶面 = 0.42 mm
稀疏填充 = 0.45 mm
内部实心填充 = 0.42 mm
支撑 = 0.42 mm

# 接缝
接缝位置 = 对齐
接缝远离悬垂点放置（实验） = [ ]
接缝间隔 = 15 %
智能应用斜拼接缝 = [x]
斜拼角度阈值 = ^ 155 °
围绕整个围墙 = [ ]
斜拼段数 = ^ 10
应用斜拼于内墙 = [x]
覆盖材料的斜拼接缝参数 = [ ]

[强度]
# 墙
墙层数 = ^ 3
交错额外内墙 = [ ]
# 顶部和底部
顶面图案 = 单调线
顶部壳体层数 = ^ 5
底部壳体层数 = ^ 4
# 稀疏填充
稀疏填充密度 = 15 %
稀疏填充图案 = 螺旋体

[速度]
# 首层速度
首层 = 50 mm/s
首层填充 = 105 mm/s
# 其他层速度
外墙 = 120 mm/s
内墙 = 180 mm/s
顶面 = 100 mm/s
# 空驶速度
空驶 = 500 mm/s

[支撑]
# 支撑
开启支撑 = [ ]
!类型 = 树状(自动)
!样式 = 默认
!阈值角度 = ^ 25 °
!仅在打印板生成 = [ ]
!移除小悬空 = [x]

# 筏层
筏层 = ^ 0 层

# 支撑耗材
!支撑/筏层主体 = 默认
!支撑/筏层界面 = 默认

# 支撑熨烫
!启用支撑界面熨烫 = [ ]

# 高级
首层密度 = 90 %
首层扩展 = -1 mm
支撑外墙层数 = ^ -1
!顶部Z距离 = 0.16 mm
!底部Z距离 = 0.16 mm
!支撑主体图案 = 默认
!主体图案线距 = 2.5 mm
!顶部界面层数 = ^ 2 层
!底部界面层数 = ^ 2 层

[其他]
# 热床粘附
裙边圈数 = ^ 0
围边类型 = 自动
围边宽度 = 5 mm
# 特殊模式
打印顺序 = 按层
花瓶模式 = [ ]
```

点预设名收起或展开，点放大镜可以跨页搜索，按 Esc 返回原来的分页。软盘按钮保存整张表的 Markdown 源码。表里的数值和勾选状态只供查阅，下载的文件不能直接导入切片软件。

写文章时只列出想分享的参数即可。下面这段可以直接复制。

```md
~~~slicer 0.16mm High Quality @BBL X2D
[质量]
# 层高
层高 = 0.16 mm
首层层高 = 0.2 mm
# 接缝
接缝位置 = 对齐
智能应用斜拼接缝 = [x]

[支撑]
开启支撑 = [ ]
!类型 = 树状(自动)
!阈值角度 = ^ 25 °
~~~
```

用 `[分页名]` 切换分页，用 `# 分组名` 添加带图标的分隔线。省略分组时沿用分页名。每行写 `参数名 = 值`，数字后面可跟单位，文字显示为下拉项。`[x]` 表示勾选，`[ ]` 表示未勾选。数值前加 `^` 显示上下箭头，参数名前加 `!` 让该项变灰。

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
