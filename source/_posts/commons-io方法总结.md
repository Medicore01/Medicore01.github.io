---
title: Apache Commons IO 文件与流操作速查
date: 2023-11-02 19:38:11
updated: 2026-12-16
description: 从复制大文件到提取扩展名，按任务查找 IOUtils、FileUtils 和 FilenameUtils 的用法。
categories:
  - 开发笔记
tags:
  - Java
---

复制一张照片、读一份配置、从路径里拿到扩展名，这三件事常常一起出现。选工具时，先看看手里拿到的是流、文件，还是一个字符串。

| 输入 | 常用工具 | 典型任务 |
| --- | --- | --- |
| `InputStream`、`Reader` | `IOUtils` | 复制、比较、按长度读取 |
| `File` | `FileUtils` | 复制目录、追加文本、遍历 |
| 路径字符串 | `FilenameUtils` | 拆出文件名、主名、扩展名 |

示例使用 Java 17 和 Apache Commons IO 2.16.1。Maven 坐标为 `commons-io:commons-io`。只有简单的文件复制需求时，JDK 自带的 `Files.copy` 就够用。

## IOUtils 处理流

下面把输入流写到一个新文件，返回实际复制的字节数。调用方负责关闭传入的输入流，方法只关闭自己打开的输出流。

```java
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import org.apache.commons.io.IOUtils;

class StreamCopy {
    static long save(InputStream source, Path target) throws IOException {
        try (OutputStream out = Files.newOutputStream(
                target, StandardOpenOption.CREATE_NEW)) {
            return IOUtils.copyLarge(source, out);
        }
    }
}
```

`CREATE_NEW` 会在目标已存在时报错，父目录需事先准备好。复制中途发生异常时，目标可能只写了一部分。如果别的程序会马上读取，先写临时文件，成功后再移动到最终路径。

| 需求 | 方法 | 容易忽略的地方 |
| --- | --- | --- |
| 复制二进制流 | `copy(in, out)` | 返回值是 int，超过其上限时返回 -1；要精确计数用 `copyLarge` |
| 读取小文本 | `toString(in, UTF_8)` | 一次读入内存，明确指定字符集 |
| 尽量读满缓冲区 | `read(in, buffer)` | 返回实际读取量，可能不足 |
| 必须读满 | `readFully(in, buffer)` | 提前到达流末尾时抛出 EOFException |
| 比较内容 | `contentEquals(a, b)` | 从两个流的当前位置开始消费数据 |

处理图片或压缩包时，全程使用字节流。把任意字节先转成字符串再写回去，可能改变原始内容。

## FileUtils 处理文件和目录

下面把文件复制到归档目录，再把文件名追加到清单。源文件和清单要分开放，避免同名文件覆盖清单。

```java
import java.io.File;
import java.io.IOException;
import static java.nio.charset.StandardCharsets.UTF_8;
import org.apache.commons.io.FileUtils;

class ArchiveExample {
    static void archive(File source, File dir, File log) throws IOException {
        FileUtils.forceMkdir(dir);
        FileUtils.copyFileToDirectory(source, dir);
        FileUtils.writeStringToFile(
            log, source.getName() + System.lineSeparator(), UTF_8, true);
    }
}
```

最后一个 `true` 表示追加。省略追加选项时，已有日志可能被覆盖。这里的复制会覆盖目标目录中的同名文件。复制和追加是两次独立操作，清单写入失败时，文件可能已经复制成功。

- `copyDirectory(src, dest)` 把源目录里的内容复制到目标目录。要把源目录本身放到目标目录下面，用 `copyDirectoryToDirectory`。
- `readFileToString(file, UTF_8)` 和 `readLines(file, UTF_8)` 适合小文件。大日志可用 `Files.lines` 放进 try-with-resources 逐行处理。
- `listFiles(dir, new String[]{"jpg", "png"}, true)` 递归查找文件，扩展名不用写点。
- `moveFile` 用于移动文件。`cleanDirectory` 保留目录本身，`deleteDirectory` 连目录一起移除。对用户选择的目录执行清理前，应先确认实际路径和范围。

## FilenameUtils 只解析名字

以 `photos/2024/rain.day.webp` 为例。

| 方法 | 结果 |
| --- | --- |
| `getFullPath` | `photos/2024/` |
| `getName` | `rain.day.webp` |
| `getBaseName` | `rain.day` |
| `getExtension` | `webp` |
| `removeExtension` | `photos/2024/rain.day` |

这些方法不会读取磁盘。即使路径不存在也能拆出名字，扩展名自然也无法证明文件内容真的是图片。

完整重载见 Apache 文档 [IOUtils](https://commons.apache.org/proper/commons-io/apidocs/org/apache/commons/io/IOUtils.html)、[FileUtils](https://commons.apache.org/proper/commons-io/apidocs/org/apache/commons/io/FileUtils.html) 和 [FilenameUtils](https://commons.apache.org/proper/commons-io/apidocs/org/apache/commons/io/FilenameUtils.html)。
