---
title: 'Vulkan 学习笔记'
description: '基于 JSBSim 的模拟飞行游戏的技术积累 - Vulkan 图形接口'
heroImage: '/vulkan-logo.svg'
pubDate: '2026-12-14'
category: 'Graphics'
tags: ['Cpp', 'Vulkan']
isDraft: false
---

## Vulkan

Vulkan 是一种底层图形与计算 API，其是一套规范用来定义程序如何访问 GPU 提供的图形与计算能力，从软件架构的角度来看，一个 Vulkan 程序大致包含以下层次：

```typst alt="Application 通过 Vulkan API 调用 Vulkan Loader，调用可经 Vulkan Layers 或直达 ICD（厂商 Vulkan 驱动），再由驱动与 GPU 交互。"
#let teal = if dark { rgb("#62d6c5") } else { rgb("#00796b") }
#let at(x, y, body) = place(top + left, dx: x, dy: y, body)
#let node(x, y, w, name, role, color: accent) = at(x, y, rect(
  width: w, height: 48pt, radius: 7pt, inset: 3pt,
  stroke: 0.9pt + color, fill: color.transparentize(92%),
  align(center + horizon)[
    #text(weight: "bold", fill: color)[#name]
    #v(3pt)
    #text(size: 10pt)[#role]
  ],
))
#let arrow(x, y, length, color: accent) = {
  at(x, y, line(length: length - 5pt, stroke: 1.2pt + color))
  at(x + length - 6pt, y - 3.5pt, polygon(
    fill: color, stroke: none, (0pt, 0pt), (6pt, 3.5pt), (0pt, 7pt),
  ))
}
#block(width: 510pt, height: 132pt, {
  node(0pt, 0pt, 90pt, "Application", "应用程序")
  arrow(90pt, 24pt, 72pt)
  at(90pt, 7pt, block(width: 72pt, align(center, text(size: 10pt)[Vulkan API])))
  node(162pt, 0pt, 110pt, "Vulkan Loader", "加载器")
  arrow(272pt, 24pt, 60pt)
  node(332pt, 0pt, 110pt, "ICD", "厂商 Vulkan 驱动")
  arrow(442pt, 24pt, 16pt)
  node(458pt, 0pt, 52pt, "GPU", "硬件")

  // 启用 Layer 时的调用路径
  node(243pt, 84pt, 118pt, "Vulkan Layers", "可选", color: teal)
  at(217pt, 48pt, line(end: (0pt, 60pt), stroke: 1.2pt + teal))
  arrow(217pt, 108pt, 26pt, color: teal)
  at(361pt, 108pt, line(length: 26pt, stroke: 1.2pt + teal))
  at(387pt, 53pt, line(end: (0pt, 55pt), stroke: 1.2pt + teal))
  at(383.5pt, 48pt, polygon(
    fill: teal, stroke: none, (0pt, 6pt), (3.5pt, 0pt), (7pt, 6pt),
  ))
})
```

## Vulkan Loader

假设计算机中同时存在 Intel 的核显和 NVIDIA 的独立显卡，此时系统中可能存在两套 Vulkan 驱动，Vulkan Loader 负责发现它们 Vulkan Loader 的主要职责包括：

- 发现系统中的 Vulkan 驱动
- 发现和加载 Vulkan Layers
- 管理 Vulkan API 的调用分发
- 支持多个 Vulkan 驱动的并存
- 提供 Vulkan 函数地址查询机制

一般 Vulkan SDK 中存在如下文件：

```typst alt="编译时通过 Include/vulkan/vulkan.h 引入声明，链接时通过 Lib/vulkan-1.lib 导入 Loader 函数。运行时由 vulkan-1.dll 发现驱动并分发调用，应用程序无需直接链接厂商驱动。"
#let teal = if dark { rgb("#62d6c5") } else { rgb("#00796b") }
#let guide = 0.9pt + ink.transparentize(62%)
#let at(x, y, body) = place(top + left, dx: x, dy: y, body)
#let branch(x, y, h) = {
  at(x, y, line(end: (0pt, h), stroke: guide))
  at(x, y + h, line(length: 14pt, stroke: guide))
}
#let entry(x, y, name, color: accent) = at(x, y,
  text(fill: color, weight: "bold")[#name])
#let note(y, stage, detail) = {
  at(160pt, y + 5pt, line(length: 24pt, stroke: guide))
  at(194pt, y, text(size: 11pt)[#text(fill: teal, weight: "bold")[#stage] #h(5pt) #detail])
}
#block(width: 460pt, height: 154pt, {
  entry(0pt, 0pt, "VulkanSDK/")
  branch(6pt, 16pt, 16pt)
  entry(24pt, 27pt, "Include/")
  branch(30pt, 43pt, 16pt)
  entry(48pt, 54pt, "vulkan/")
  branch(54pt, 70pt, 16pt)
  entry(72pt, 81pt, "vulkan.h", color: teal)
  note(81pt, "编译时", "引入函数、结构体和枚举等声明")
  branch(6pt, 32pt, 81pt)
  entry(24pt, 108pt, "Lib/")
  branch(30pt, 124pt, 16pt)
  entry(48pt, 135pt, "vulkan-1.lib", color: teal)
  note(135pt, "链接时", "为链接器提供 vulkan-1.dll 的导入信息")
})
#v(6pt)
#block(width: 460pt, inset: 12pt, radius: 7pt, fill: accent.transparentize(94%), {
  text(fill: accent, weight: "bold")[运行时（Windows）]
  v(10pt)
  grid(
    columns: (1fr, 32pt, 1.6fr, 32pt, 1fr), align: center + horizon,
    [应用程序], text(fill: accent, size: 18pt)[→],
    text(fill: teal, weight: "bold")[vulkan-1.dll (Loader)],
    text(fill: accent, size: 18pt)[→], [厂商驱动],
  )
  v(9pt)
  align(center, text(size: 10.5pt)[Loader 发现驱动并分发 Vulkan API 调用，应用程序无需直接链接厂商驱动。])
})
```

## Vulkan Instance

Vulkan Instance 是 Vulkan 对象体系中的顶层对象之一，是应用程序使用 Vulkan 的入口，可以将其理解为一个应用程序级别的上下文，通过 Instance 我们可以进行物理设备枚举、使用已启用的实例拓展、配置验证层等操作。

### 不透明句柄

`VkInstance` 是一个不透明句柄，其定义形式如下：

```c++
typedef struct VkInstance_T* VkInstance;
```

应用程序仅持有句柄而不需要了解 `VkInstance_T` 的内部结构，这既避免了应用程序直接修改对象内部数据，也使 Vulkan 的内部实现与用户代码解耦。

由于应用程序不依赖内部结构体的大小及成员布局，内部实现的修改也不必直接影响 ABI（Application Binary Interface，应用程序二进制接口）。C++ 中的 PImpl 惯用法也有类似的设计目的。

### 创建 Vulkan Instance

创建 Instance 涉及到三个 API 数据类型：
1. `VkApplicationInfo` 描述应用程序信息
2. `VkInstanceCreateInfo` 描述 Instance 创建参数
3. `VkInstance` 接收创建完成的实例句柄

首先就是 VkApplicationInfo 这个结构体

```
typedef struct VkApplicationInfo {
    VkStructureType    sType; // 标识当前结构体的类型
    const void*        pNext; // 指向拓展结构体链
    const char*        pApplicationName; // 应用程序名称
    uint32_t           applicationVersion; // 应用程序版本
    const char*        pEngineName; // 引擎名称
    uint32_t           engineVersion; // 引擎版本
    uint32_t           apiVersion; // 应用程序目标 Vulkan API 版本
} VkApplicationInfo;
```

然后就是在 C++ 中初始化：
```c++
const VkApplicationInfo appInfo{
    .sType = VK_STRUCTURE_TYPE_APPLICATION_INFO,
    .pNext = nullptr,
    .pApplicationName = "FlySim",
    .applicationVersion = VK_MAKE_API_VERSION(0, 0, 0, 1),
    .pEngineName = "VulkanLab",
    .engineVersion = VK_MAKE_API_VERSION(0, 0, 0, 1),
    .apiVersion = VK_API_VERSION_1_3
};
```

### sType 与 pNext

`sType` 用于标识当前结构体的类型，`pNext` 则用于指向下一个拓展结构体。Vulkan 可以在运行时通过 `sType` 判断结构体类型并沿 `pNext` 遍历整个结构体链。

Vulkan 可以将符合要求的拓展结构体串联起来：
```typst alt="Base Structure 的 pNext 指向扩展结构体 A，A 的 pNext 指向扩展结构体 B，B 的 pNext 为 nullptr。每个结构体都有自己的 sType。"
#let teal = if dark { rgb("#62d6c5") } else { rgb("#00796b") }
#let at(x, y, body) = place(top + left, dx: x, dy: y, body)
#let structure(x, y, title, last: false) = {
  at(x, y, block(width: 144pt, height: 102pt, radius: 6pt,
    stroke: 0.9pt + accent, inset: 0pt, clip: true, {
      block(width: 100%, height: 30pt, fill: accent.transparentize(88%),
        align(center + horizon, text(size: 11pt, weight: "bold", fill: accent)[#title]))
      for field in ("sType", if last { "pNext = nullptr" } else { "pNext" }, "…") {
        let pointer = field.starts-with("pNext")
        block(width: 100%, height: 24pt, inset: (left: 12pt),
          fill: if pointer { teal.transparentize(91%) },
          align(left + horizon, text(fill: if pointer { teal } else { ink },
            weight: if pointer { "bold" } else { "regular" })[#field]))
      }
    }))
  if not last {
    at(x + 63pt, y + 63pt, circle(radius: 3pt, fill: teal, stroke: none))
    at(x + 66pt, y + 66pt, line(length: 99pt, stroke: 1.3pt + teal))
    at(x + 164pt, y + 62pt, polygon(fill: teal, stroke: none,
      (0pt, 0pt), (8pt, 4pt), (0pt, 8pt)))
  }
}
#set block(spacing: 0pt)
#block(width: 488pt, height: 204pt, {
  structure(0pt, 0pt, "Base Structure")
  structure(172pt, 51pt, "Extension Structure A")
  structure(344pt, 102pt, "Extension Structure B", last: true)
})
```

这种设计对于需要长期维护的 C API 很有参考价值。一般情况下，如果需要为一个 API 增加新的配置项，可能需要直接修改原有结构体的定义，而这会改变结构体的大小及成员布局，进而影响已有程序的 ABI 兼容性。

借助 `sType` 和 `pNext`，可以将新增的配置项定义为独立的拓展结构体，在不修改原有结构体布局和函数签名的情况下拓展 API 的功能。旧程序仍然可以使用原有的结构体，新程序则可以按需接入拓展结构体。

这种方式的代价是需要在运行时识别结构体类型并检查结构体链的合法性，且 `void*` 本身缺乏编译期类型安全。并非任意结构体都可以接入 `pNext`，具体允许的组合由 API 规范定义。

### Instance 创建参数

其次是 `VkInstanceCreateInfo`，用于描述 Instance 的创建参数

```c++
const VkInstanceCreateInfo createInfo{
    .sType = VK_STRUCTURE_TYPE_INSTANCE_CREATE_INFO,
    .pNext = nullptr,
    .flags = 0,
    .pApplicationInfo = &appInfo,
    .enabledLayerCount = 0,
    .ppEnabledLayerNames = nullptr,
    .enabledExtensionCount = 0,
    .ppEnabledExtensionNames = nullptr
};
```

### Instance 的创建与销毁

然后通过 `vkCreateInstance` 创建 Instance
```c++
VkResult vkCreateInstance(
    const VkInstanceCreateInfo* pCreateInfo, // Instance 创建参数
    const VkAllocationCallbacks* pAllocator, // 自定义主机内存分配回调
    VkInstance* pInstance // 用于接收 Instance 句柄的输出参数
);
```
返回值 `VkResult` 为 Vulkan 操作结果，而创建完成的 Instance 则通过 `pInstance` 输出。

这种 C API 的设计方式值得参考：将用于接收对象的变量地址作为参数传入函数，由函数通过指针写入对象句柄，从而将函数返回值留给错误信息或操作状态。相比直接返回句柄，这种方式不必仅通过空句柄判断失败，还可以区分内存不足、驱动不兼容、拓展不受支持等不同错误。

```c++
VkInstance instance = VK_NULL_HANDLE;
const VkResult result = vkCreateInstance(&createInfo, nullptr, &instance);

if (result != VK_SUCCESS) {
    // 根据 result 处理错误
    return 1;
}

vkDestroyInstance(instance, nullptr);
instance = VK_NULL_HANDLE;
```

其中 `pAllocator` 传入 `nullptr` 表示使用默认的主机内存分配机制。

`vkDestroyInstance` 通过值传递接收句柄，因此销毁 Instance 后不会修改调用者的句柄变量。资源的生命周期与句柄变量的生命周期是相互独立的，即使将当前句柄置空，也不会使其他持有同一资源的句柄自动失效为 null。销毁 Instance 前还需要按 Vulkan 的要求销毁依赖于它的子对象。

如果只创建 Instance 而不销毁，就可能造成资源泄漏，其中不仅包括主机内存，也包括 Loader、Layer 和驱动内部的资源。

### C++ 中的资源所有权

后续可以通过 RAII 将 Instance 的创建与销毁绑定到 C++ 对象的生命周期中。对于独占 Instance 所有权的包装类，应禁止拷贝，否则两个包装对象可能持有同一个句柄并在析构时重复销毁资源。

```c++
Instance(const Instance&) = delete;
Instance& operator=(const Instance&) = delete;
```

可以通过移动构造和移动赋值实现资源所有权的转移，移动后的源对象不再负责销毁该资源。这与 `std::unique_ptr` 的设计思想类似。需要注意，禁止拷贝的是拥有资源销毁责任的包装类，而非 Vulkan 句柄本身。

## 相关资料

### Vulkan 综合资料

- [Vulkan Documentation](https://docs.vulkan.org/)
- [Vulkan Specification](https://docs.vulkan.org/spec/latest/index.html)
- [Vulkan Guide](https://docs.vulkan.org/guide/latest/index.html)
- [Vulkan Tutorial](https://docs.vulkan.org/tutorial/latest/00_Introduction.html)
- [Vulkan Samples](https://github.com/KhronosGroup/Vulkan-Samples)
- [Vulkan Headers](https://github.com/KhronosGroup/Vulkan-Headers)

### Loader 与 Instance

- [Vulkan Loader Interface Architecture](https://github.com/KhronosGroup/Vulkan-Loader/blob/main/docs/LoaderInterfaceArchitecture.md)
- [Vulkan Loader 源码](https://github.com/KhronosGroup/Vulkan-Loader)
- [pNext and sType](https://docs.vulkan.org/guide/latest/pnext_and_stype.html)
- [VkInstance](https://docs.vulkan.org/refpages/latest/refpages/source/VkInstance.html)
- [VkApplicationInfo](https://docs.vulkan.org/refpages/latest/refpages/source/VkApplicationInfo.html)
- [VkInstanceCreateInfo](https://docs.vulkan.org/refpages/latest/refpages/source/VkInstanceCreateInfo.html)
- [vkCreateInstance](https://docs.vulkan.org/refpages/latest/refpages/source/vkCreateInstance.html)
- [vkDestroyInstance](https://docs.vulkan.org/refpages/latest/refpages/source/vkDestroyInstance.html)
- [vkEnumerateInstanceVersion](https://docs.vulkan.org/refpages/latest/refpages/source/vkEnumerateInstanceVersion.html)
- [VkResult](https://docs.vulkan.org/refpages/latest/refpages/source/VkResult.html)
- [VkAllocationCallbacks](https://docs.vulkan.org/refpages/latest/refpages/source/VkAllocationCallbacks.html)

### C++ 相关资料

- [RAII](https://en.cppreference.com/w/cpp/language/raii.html)
- [PImpl](https://en.cppreference.com/w/cpp/language/pimpl.html)
- [Rule of Three/Five/Zero](https://en.cppreference.com/w/cpp/language/rule_of_three.html)
- [Move Constructor](https://en.cppreference.com/w/cpp/language/move_constructor.html)
- [Move Assignment Operator](https://en.cppreference.com/w/cpp/language/move_assignment.html)
- [std::unique_ptr](https://en.cppreference.com/w/cpp/memory/unique_ptr.html)
- [Aggregate Initialization](https://en.cppreference.com/w/cpp/language/aggregate_initialization.html)
- [C++ Core Guidelines](https://isocpp.github.io/CppCoreGuidelines/CppCoreGuidelines)
