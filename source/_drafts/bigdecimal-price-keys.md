---
title: BigDecimal 当 Map 的 key，取值的时候注意下小数位
date: 2026-12-04 21:09:00
updated: 2026-12-17
description: map 里明明有个 19.90，拿 19.9 去 get，返回 null。
categories: [开发笔记]
tags: [Java]
---

记个容易忽略的地方。平时比较两个 `BigDecimal`，基本上都知道用 `compareTo`。换成下面这种写法就很容易漏掉了。

```java
var map = new HashMap<BigDecimal, String>();
map.put(new BigDecimal("19.90"), "有货");

System.out.println(map.get(new BigDecimal("19.9"))); // null
```

比如价格是从数据库查出来的，字段定义的 `decimal(10, 2)`，查出来是 `19.90`。前端传个 `19.9` 过来，直接拿去查这个 map 就可能取不到。打断点的时候这两个数看着还挺像，尤其是 map 里有一大堆数据的时候。

这里两个值都是用字符串构造的，跟 double 精度没关系。看一下 `scale()` 就知道了，一个是 2，一个是 1。`HashMap` 查找的时候用到了 `hashCode` 和 `equals`，这两个方法都把 scale 算进去了。

有个比较好玩的现象，换成 TreeSet 试一下。

```java
var a = new BigDecimal("19.9");
var b = new BigDecimal("19.90");

System.out.println(new HashSet<>(List.of(a, b)).size()); // 2
System.out.println(new TreeSet<>(List.of(a, b)));         // [19.9]
System.out.println(new TreeSet<>(List.of(b, a)));         // [19.90]
```

TreeSet 默认用自然排序，`a.compareTo(b)` 等于 0，第二个就加不进去了。所以谁先放进去，最后打印出来的就是谁。指望它帮忙把价格统一成两位小数也不太行。

如果这里的金额约定精确到分，我会把 key 单独处理一下。

```java
static BigDecimal key(BigDecimal amount) {
    return amount.setScale(2, RoundingMode.UNNECESSARY);
}
```

`put` 和 `get` 的时候都调一遍。传 `19.900` 可以，传 `19.901` 会抛 `ArithmeticException`。第三位是个 0 的话，去掉它也不用舍入。

顺便提一句，下面这行代码写了等于没写。

```java
amount.setScale(2, RoundingMode.UNNECESSARY);
```

得接一下返回值，原来的 amount 没变。上面说的“等于没写”还不太严谨，该抛的异常它照样抛。

[BigDecimal 的 equals 方法](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/math/BigDecimal.html#equals(java.lang.Object))
