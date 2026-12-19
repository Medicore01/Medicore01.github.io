---
title: CompletableFuture.orTimeout 返回的还是它自己
date: 2026-12-11 21:14:00
description: 两个地方等同一张缩略图，列表页只肯等 100 毫秒，详情页愿意等久一点。给列表加了超时，详情页也跟着超时了。
categories: [开发笔记]
tags: [Java]
---

```java
var fast = shared.orTimeout(100, MILLISECONDS);
var slow = shared.orTimeout(2, SECONDS);
```

这两行执行完，`fast == slow` 居然是 `true`。

假设有个生成缩略图的服务，同一张原图没必要同时处理两遍。第一个请求来了就开始生成，第二个请求过来，发现还在处理，就拿之前的 `CompletableFuture` 一起等。

列表页等 100 毫秒，等不到先放一张灰底图。详情页愿意等两秒。按上面的写法，如果第一个超时先触发，详情页也等不到图了。

## 不用起线程模拟做图

可以先拿一个空的 `CompletableFuture`，等超时发生以后，再手动把结果填进去。这样不用猜 `Thread.sleep` 里面填多少合适。

把下面这段存成 `TimeoutDemo.java`，用 JDK 17 或更高版本运行 `java TimeoutDemo.java`。

```java
import java.util.concurrent.*;
import static java.util.concurrent.TimeUnit.MILLISECONDS;

public class TimeoutDemo {
    static void test(boolean copy) {
        var shared = new CompletableFuture<String>();
        var list = (copy ? shared.copy() : shared)
                .orTimeout(100, MILLISECONDS);

        System.out.println("same   " + (list == shared));
        try {
            list.join();
        } catch (CompletionException e) {
            System.out.println("list   " + e.getCause().getClass().getSimpleName());
        }

        System.out.println("write  " + shared.complete("cover.webp"));
        System.out.println("detail " + shared.exceptionally(e -> "gray.webp").join());
    }

    public static void main(String[] args) {
        test(false);
        System.out.println("----");
        test(true);
    }
}
```

```text
same   true
list   TimeoutException
write  false
detail gray.webp
----
same   false
list   TimeoutException
write  true
detail cover.webp
```

两次列表页都超时了。值得看的是 `write` 那一行。

第一次返回 `false`，说明图还没做好，`shared` 就已经有结果了。这个结果是个异常。做图的代码随后调用 `complete("cover.webp")`，已经填不进去了。

第二次只改了一个地方，给 `shared.copy()` 加超时。副本先超时，原来那个 `shared` 还空着，当然可以继续往里填。

## 换成默认图试试

如果把开头第一行改成下面这样，问题反而难发现些。

```java
var fast = shared.completeOnTimeout("gray.webp", 100, MILLISECONDS);
```

过了 100 毫秒还没做完，`shared` 会正常完成。详情页拿到灰底图，异常日志里什么也没有。再把这个结果缓存起来，灰底图就有机会多待一阵了。

要让两个页面各等各的，给每个调用方分一份副本。

```java
var fast = shared.copy().completeOnTimeout("gray.webp", 100, MILLISECONDS);
var slow = shared.copy().orTimeout(2, SECONDS);
```

`copy()` 不会再生成一次缩略图。反过来，就算两个页面都等烦了，做图的任务也可能还在跑。要限制任务本身跑多久，得去看实际做图的代码能否响应取消。

翻到 JDK 文档里 [orTimeout](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html#orTimeout(long,java.util.concurrent.TimeUnit)) 的返回值一栏，写的是 `this CompletableFuture`。再往上翻一点，[copy](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html#copy()) 才会给你一个新对象。
