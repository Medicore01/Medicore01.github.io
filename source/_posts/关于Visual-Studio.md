---
title: 用 Visual Studio 刷题时遇到的两个 C++ 问题
date: 2023-10-13 18:38:34
updated: 2026-12-16
description: MSVC 找不到万能头文件，或者遇到 scanf 的 C4996 提示时，如何在项目内解决。
categories:
  - 开发笔记
tags:
  - C++
---

刷题时，把一段能在在线评测里通过的代码复制到 Visual Studio，常常还没运行就卡在第一行。先看报错出在哪里，再决定改头文件还是改输入方式。

## 找不到 bits/stdc++.h

`bits/stdc++.h` 是 GNU libstdc++ 提供的实现文件。Visual Studio 默认使用的 MSVC 工具链通常没有这个文件。即便两边都选了 C++17，标准库的实现仍然可能不同。

以前我会去找 Visual Studio 的安装目录，手动补一份头文件。现在写一道题，只要看代码里用到了哪些名字就行。

| 代码里用到的名字 | 应包含的标准头文件 |
| --- | --- |
| `std::cin`、`std::cout` | `<iostream>` |
| `std::vector` | `<vector>` |
| `std::sort`、`std::max` | `<algorithm>` |
| `std::string`、`std::getline` | `<string>` |
| `std::priority_queue` | `<queue>` |

比如，读入三个整数并按升序输出，只需要前三行对应的头文件。

```cpp
#include <algorithm>
#include <iostream>
#include <vector>

int main() {
    std::vector<int> a(3);
    for (int& x : a) {
        if (!(std::cin >> x)) return 1;
    }
    std::sort(a.begin(), a.end());
    for (int x : a) std::cout << x << ' ';
    std::cout << '\n';
}
```

输入 `7 2 5`，应当看到 `2 5 7`。如果连 `<iostream>` 都找不到，再检查安装器里的“使用 C++ 的桌面开发”工作负载和项目选用的平台工具集。

## scanf 触发 C4996

C4996 是 MSVC 的弃用警告。开启“将警告视为错误”时，它会阻止编译。先看提示里点名的是哪个函数，其他 API 也可能触发相同编号。

- **写 C++ 练习**时，用上面示例的 `std::cin`，读取失败时检查流状态。
- **按课程要求写标准 C** 时，检查转换结果。用 `%s` 读字符串还要限定宽度，给结尾的空字符留出空间。
- **维护 MSVC 专用项目**时，可以考虑 `scanf_s`。它读取字符串等类型时需要额外的缓冲区大小参数，直接批量替换函数名可能引入新问题。

```c
#include <stdio.h>

int main(void) {
    char name[32];
    if (scanf("%31s", name) != 1) return 1;
    puts(name);
    return 0;
}
```

这段代码只读取一个无空格的单词，过长的部分会留在输入流里。若项目确实需要保留标准 C 接口，可以在当前项目的 **属性 → C/C++ → 预处理器 → 预处理器定义** 中加入 `_CRT_SECURE_NO_WARNINGS`。它只影响对应警告，无法替你检查缓冲区。无需改动全局的新建文件模板。

参考 [微软的 C4996 说明](https://learn.microsoft.com/en-us/cpp/error-messages/compiler-warnings/compiler-warning-level-3-c4996) 和 [GCC 的 stdc++.h 源文件](https://github.com/gcc-mirror/gcc/blob/master/libstdc%2B%2B-v3/include/precompiled/stdc%2B%2B.h)。
