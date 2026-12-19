---
title: 把一个「站」字拆开，试试 SSE 客户端
date: 2026-12-18 20:53:00
description: 把「到站了」切成两块，前四个字节给第一次 read()，剩下五个给第二次。连服务器都不用开。
categories: [开发笔记]
tags: [JavaScript, SSE]
---

```js
const bytes = new TextEncoder().encode("到站了");
console.log(bytes);
```

在 Node.js 里能看到九个字节。按十六进制写出来，正好三个一组。

```text
到        站        了
e5 88 b0  e7 ab 99  e4 ba 86
```

假如第一次读了四个字节。多出来那个 `e7` 怎么办？

```js
const a = bytes.slice(0, 4);
const b = bytes.slice(4);
const decoder = new TextDecoder();
console.log(decoder.decode(a) + decoder.decode(b));
// 到���了
```

第一次解码，`e7` 后面还缺两个字节。第二次，`ab 99` 又找不到开头。等两个字符串拼到一起，原来的三个字节已经各自变成了替换字符。

同一个 `decoder`，改一下第一处调用就行。

```js
console.log(decoder.decode(a, { stream: true }) + decoder.decode(b));
// 到站了
```

这里知道 `b` 就是最后一块。实际读流时更方便的写法是每块都带上 `stream: true`，读完再调一次不带参数的 `decoder.decode()`，把剩下的内容取完。

## 中文好了，消息还会断

假设收到一条到站通知。为了看清换行，下面把回车和换行都写出来。

```text
data: 到站了\r\n
data: 请从左侧下车\r\n
\r\n
```

这是一条 SSE 消息，里面有两行正文。

如果正好在第二个 `data:` 中间断开，前一块末尾是 `da`，下一块开头是 `ta:`。单独拿任意一块去找 `data:`，第二行都会丢。还有，哪怕一次就读完了，这串内容里也找不到连续两个 `\n`。

## 把每个位置都切一遍

这类问题用浏览器调限速挺费劲。昨天断在汉字中间，今天可能又没断在那里。干脆把一条消息编码好，挨个试。

下面这段单独存成 `sse.mjs`，用 Node.js 18 或更高版本执行 `node sse.mjs`。只提取 `data` 的内容，省去了事件名、重连和事件 ID。

```js
import assert from "node:assert/strict";

function* textChunks(chunks) {
  const decoder = new TextDecoder();
  for (const chunk of chunks) {
    yield decoder.decode(chunk, { stream: true });
  }
  yield decoder.decode();
}

function* messages(chunks) {
  let line = "";
  let data = [];
  let afterCR = false;

  for (const text of textChunks(chunks)) {
    for (const ch of text) {
      const skip = afterCR && ch === "\n";
      afterCR = ch === "\r";
      if (skip) continue;

      if (ch !== "\r" && ch !== "\n") {
        line += ch;
        continue;
      }

      if (line === "") {
        if (data.length) yield data.join("\n");
        data = [];
      } else if (line === "data") {
        data.push("");
      } else if (line.startsWith("data:")) {
        data.push(line.slice(5).replace(/^ /, ""));
      }
      line = "";
    }
  }
}

const input = new TextEncoder().encode(
  ": ping\r\ndata: 到站了\r\ndata: 请从左侧下车\r\n\r\n" +
  "data: 下一站\n\n" +
  "data: 还没写完"
);
const expected = ["到站了\n请从左侧下车", "下一站"];
for (let i = 0; i <= input.length; i++) {
  const parts = [input.slice(0, i), input.slice(i)];
  assert.deepEqual([...messages(parts)], expected, "切在字节 " + i);
}
const oneByOne = Array.from(input, b => Uint8Array.of(b));
assert.deepEqual([...messages(oneByOne)], expected);
console.log("ok");
```

这段输入共 88 个字节，连头尾一共试了 89 个切法，最后又试了一次每次只读一个字节。全部通过，只打印一行 `ok`。

把 `stream: true` 改成 `stream: false` 再跑，第一次报错是在 `i = 15`。前面那串英文和回车换行占 14 个字节，第 15 个刚好是「到」的第一个字节 `e5`。

`afterCR` 是专门留给 `\r\n` 的。遇到 `\r` 就先处理一行，紧跟着的 `\n` 跳过。这个变量放在外层循环外面，因为 `\n` 可能要到下一块才来。

最后那句“还没写完”是故意留下来的。调试时如果看到最后一句话已经到了，页面却迟迟没显示，可以先检查服务端结尾有没有发空行。连接关了也补不上这个空行。

[WHATWG 的 SSE 解析规则](https://html.spec.whatwg.org/multipage/server-sent-events.html#parsing-an-event-stream)。
