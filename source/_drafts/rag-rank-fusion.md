---
title: RAG 笔记｜拿四条泳馆公告算一遍 RRF
date: 2026-11-22 20:48:00
updated: 2026-12-19
description: 晚上八点四十到游泳馆，九点半闭馆。看起来还够游两个来回，可惜八点半就不让进了。
categories: [开发笔记]
tags: [Java, RAG]
---

用一家虚构的游泳馆试试 RAG。先给问答机器人出道题。

> 今晚八点四十到，还能进去游一会儿吗？

馆里一共贴了四张纸。

| 编号 | 公告 |
| --- | --- |
| A | 每日开放时间为 7:00 至 21:30。 |
| B | 晚上 20:30 起停止入场。 |
| C | 晚场票限当日使用。 |
| D | 21:15 开始清场，请提前离开泳池。 |

回答“可以，还有五十分钟”的话，连减法都是对的。

## 先把搜索引擎拿掉

直接写死两份搜索结果，左边的排在前面。先约定最后只能给模型看两张纸。

```text
关键词    A  C  B
向量      B  D  A
```

假设用 Java，`keyword` 和 `vector` 分别存上面两组编号。要凑出两条不重复的结果，顺手就能写出这么一行。

```java
Stream.concat(keyword.stream(), vector.stream()).distinct().limit(2)
```

结果是 A、C。这里有个比漏掉 B 更麻烦的问题。只要第一路能凑够两个不同的结果，第二路排第一的是哪张纸都无所谓，根本轮不到它。

把两路交换一下就成了 B、D。这回倒是答得出来了，可这件事让两行代码的先后顺序来决定，总觉得有点随意。

## 按名次加分

倒数排名融合（Reciprocal Rank Fusion，简称 RRF）的算法很短。某张纸排第 `r` 名，就记 `1 / (k + r)` 分。两份结果分别算，再把同一张纸的分数加起来。没出现的那一路记零分。

名次从 1 开始，`k` 暂取 60。算到第二行就会发现有点巧。

| 公告 | 关键词 | 向量 | 合计 |
| --- | ---: | ---: | ---: |
| A | 1/61 | 1/63 | 0.03227 |
| B | 1/63 | 1/61 | 0.03227 |
| C | 1/62 | 0 | 0.01613 |
| D | 0 | 1/62 | 0.01613 |

A 和 B 正好打平。把 60 改成 10，甚至改成 1，都分不出胜负。这两张纸的第一名和第三名刚好对调了。

下面的程序同分时按字母排。存成 `RankFusion.java`，用 JDK 17 或更高版本执行 `java RankFusion.java`。

```java
import java.util.*;

public class RankFusion {
    static List<String> fuse(List<List<String>> lists, int limit) {
        var scores = new HashMap<String, Double>();
        for (var list : lists) {
            int rank = 0;
            for (String id : new LinkedHashSet<>(list)) {
                scores.merge(id, 1.0 / (60 + ++rank), Double::sum);
            }
        }
        return scores.entrySet().stream()
            .sorted(Map.Entry.<String, Double>comparingByValue()
                .reversed().thenComparing(Map.Entry::getKey))
            .limit(limit)
            .map(Map.Entry::getKey)
            .toList();
    }

    public static void main(String[] args) {
        var keyword = List.of("A", "C", "B");
        var vector = List.of("B", "D", "A");
        System.out.println(fuse(List.of(keyword, vector), 2));
        System.out.println(fuse(List.of(keyword, vector), 1));
        System.out.println(fuse(List.of(keyword, vector, vector), 1));
    }
}
```

三次调用各打印一行。

```text
[A, B]
[A]
[B]
```

第三行故意把同一份向量结果传了两次。没多搜到一张纸，第一名换了。

`LinkedHashSet` 在循环里面，只管一份结果中同一个 ID 出现好几次的情况。外面要是把同一个请求重试了一次，两个响应都追加进来，它管不着。重试的结果可以按请求标识覆盖。两次独立检索恰好排出相同的顺序，又得另当别论。

回到泳馆。只剩一个位置的时候，把同分规则改成 B 优先就能通过这道题。可要是下一位问的是“早上六点半开门了吗”，这条规则就又坏了。

这两句问话倒是很适合放在一起做回归测试。固定上面两份排名，第一问检查最终材料里有没有 B，第二问检查有没有 A。只看搜索结果里有没有这两个 ID，两道题从一开始就都能过。

[Elasticsearch 的 RRF 算例和参数说明](https://www.elastic.co/docs/reference/elasticsearch/rest-apis/reciprocal-rank-fusion)
