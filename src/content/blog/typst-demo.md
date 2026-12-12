---
title: '在 Markdown 中绘制 Typst 插图'
description: '用 Typst 绘制二极管伏安特性曲线、两路温度传感器的时间曲线和数据采集框图。'
pubDate: '2026-12-12'
category: 'Writing'
tags: ['Markdown', 'Images', 'Drafts']
isDraft: true
---

下面两张图分别用公式和采样数组生成，数据均为模拟值。点击图表可以放大查看，切换博客主题可以对比深浅色效果。

## 二极管与电阻的伏安特性

把两端电压从 0.60 V 提高到 0.75 V，100 Ω 电阻的电流从 6.00 mA 增至 7.50 mA。相同的电压变化下，示例二极管的电流却从约 1.00 mA 增至 20.09 mA。

```typst caption="图 1　同一电压范围内，电阻的伏安曲线为直线，二极管的正向电流呈指数增长。" alt="横轴为电压，纵轴为电流。二极管蓝色实线在 0.60 V 后快速上升，并在接近 0.70 V 时超过电阻橙色虚线。"
// 电压单位 V，电流单位 mA
#let diode(u) = calc.exp((u - 0.60) / 0.05) - calc.exp(-12)
#let resistor(u) = 1000 * u / 100
#let voltage = range(151).map(i => i / 200)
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
#let x(u) = 38pt + (u / 0.75) * 450pt
#let y(i) = 244pt - (i / 22) * 198pt
#block(width: 510pt, height: 299pt, {
  at(6pt, 13pt, strong[电流 I / mA], anchor: 0%)
  rule((292pt, 13pt), (314pt, 13pt), stroke: 2pt + accent)
  at(321pt, 13pt, [二极管], anchor: 0%)
  let dashed = (paint: orange, thickness: 1.8pt, dash: "dashed")
  rule((397pt, 13pt), (419pt, 13pt), stroke: dashed)
  at(426pt, 13pt, [100 Ω 电阻], anchor: 0%)

  for i in range(0, 21, step: 5) {
    rule((x(0), y(i)), (x(0.75), y(i)))
    at(28pt, y(i), text(fill: muted, str(i)), anchor: -100%)
  }
  for u in (0, 0.15, 0.30, 0.45, 0.60, 0.75) {
    rule((x(u), y(0)), (x(u), y(22)))
    at(x(u), 260pt, text(fill: muted, if u in (0.3, 0.6) { str(u) + "0" } else { str(u) }))
  }
  at(263pt, 285pt, [电压 U / V])

  trace(voltage.map(u => (x(u), y(resistor(u)))), dashed)
  trace(voltage.map(u => (x(u), y(diode(u)))), 2.2pt + accent)
  for (u, label, dy) in ((0.6, [0.60 V · 1.00 mA], -16pt), (0.75, [0.75 V · 20.09 mA], -13pt)) {
    let v = y(diode(u))
    rule((x(u), v), (x(u) - 26pt, v + dy), stroke: 0.8pt + accent)
    at(x(u), v, circle(radius: 3.4pt, fill: accent, stroke: none))
    at(x(u) - 33pt, v + dy, text(fill: accent, weight: "bold", label), anchor: -100%)
  }
})
```

这张图的横轴从 0 V 到 0.75 V，每隔 5 mV 计算一次电流。蓝线使用简化的指数模型，只用于展示曲线形状。要换成自己的模型，可以直接修改代码块开头的 `diode(u)` 和 `resistor(u)`。

## 两路温度传感器的时间曲线

假设在加热块表面和外壳内壁各放置一个温度传感器，每 2 分钟记录一次，持续 30 分钟。图中浅蓝色区域表示加热阶段，圆点表示各次采样，虚线和实线用于区分两路传感器。

```typst caption="图 2　第 12 分钟停止加热，外壳内壁在第 16 分钟才达到峰值。" alt="加热块表面在第 12 分钟达到 55.1 °C，外壳内壁在第 16 分钟达到 38.0 °C，之后两路温度逐渐下降。"
// 两路温度，每 2 min 采样一次，单位为 °C
#let interval = 2
#let surface = (23.0, 31.6, 39.8, 46.2, 50.5, 53.2, 55.1, 48.6, 43.0, 38.1, 34.3, 31.4, 29.2, 27.6, 26.4, 25.5)
#let casing  = (23.0, 23.6, 25.0, 27.5, 30.2, 33.1, 35.6, 37.3, 38.0, 37.5, 36.4, 35.1, 33.7, 32.3, 31.0, 29.9)
#let stop = 12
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
#let x(t) = 38pt + t * 15pt
#let y(v) = 244pt - (v - 20) * 5pt
#block(width: 510pt, height: 299pt, {
  at(6pt, 13pt, strong[温度 T / °C], anchor: 0%)
  rule((275pt, 13pt), (297pt, 13pt), stroke: 2pt + accent)
  at(304pt, 13pt, [加热块表面], anchor: 0%)
  let dashed = (paint: orange, thickness: 1.8pt, dash: "dashed")
  rule((394pt, 13pt), (416pt, 13pt), stroke: dashed)
  at(423pt, 13pt, [外壳内壁], anchor: 0%)

  place(top + left, dx: x(0), dy: y(60), rect(
    width: x(stop) - x(0), height: 200pt, fill: accent.transparentize(93%), stroke: none,
  ))
  for v in range(20, 61, step: 10) {
    rule((x(0), y(v)), (x(30), y(v)))
    at(28pt, y(v), text(fill: muted, str(v)), anchor: -100%)
  }
  for t in range(0, 31, step: 6) {
    rule((x(t), y(20)), (x(t), y(60)))
    at(x(t), 260pt, text(fill: muted, str(t)))
  }
  at(263pt, 285pt, [时间 t / min])
  rule((x(stop), y(60)), (x(stop), y(20)), stroke: (paint: muted, dash: "dotted"))
  at(x(stop) + 8pt, y(57), text(fill: muted)[停止加热], anchor: 0%)

  for (data, paint, pen) in ((surface, accent, 2pt + accent), (casing, orange, dashed)) {
    let points = data.enumerate().map(((k, v)) => (x(k * interval), y(v)))
    trace(points, pen)
    for (px, py) in points {
      at(px, py, circle(radius: 2.4pt, fill: paint, stroke: none))
    }
    let peak = calc.max(..data)
    let t = data.position(v => v == peak) * interval
    let label = text(fill: paint, weight: "bold")[#t min · #peak °C]
    if t == stop {
      at(x(t) - 10pt, y(peak) - 11pt, label, anchor: -100%)
    } else {
      rule((x(t), y(peak)), (x(t), y(peak) + 14pt), stroke: 0.8pt + paint)
      at(x(t), y(peak) + 23pt, label)
    }
  }
})
```

第 12 分钟到第 16 分钟之间，加热块表面从 **55.1 °C** 降至 **43.0 °C**，外壳内壁却从 **35.6 °C** 升至 **38.0 °C**。只看第一条曲线，就会错过这 4 分钟的温升。

如果采样间隔和量程相同，可以直接替换 `surface` 和 `casing` 两组数组。图中的峰值及其出现时间会随数据重新计算。

## 传感器数据流

BME280 通过 I²C 将温湿度数据传给 ESP32-S3，主控处理后通过 SPI 更新 OLED。点击下图可放大查看。

```typst caption="从传感器采集到 OLED 显示" alt="BME280 经 I²C 连接 ESP32-S3，再经 SPI 连接 OLED"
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

## 插图与源码

用 `typst` 围栏渲染插图。主题预设了正文色 `ink`、强调色 `accent` 和深色模式开关 `dark`。

```typst caption="电功率与电压、电流的关系"
#text(fill: accent, size: 18pt)[$P = U dot I$]
```

如果文章需要展示 Typst 写法，在围栏的语言名后加上 `source` 就能保留代码。

```typst source
#text(fill: accent, size: 18pt)[$P = U dot I$]
```
