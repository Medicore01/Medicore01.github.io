---
title: 多连了一张退款表，收款金额翻了三倍
date: 2026-12-03 20:26:00
description: 一笔订单收了两次 40 元。写 SUM 得到 240，改成 SUM(DISTINCT ...) 又只剩 40。
categories: [开发笔记]
tags: [MySQL]
---

有一种 SQL，拿一笔收款、一笔退款去测，怎么改都对。

多插几行数据就有意思了。订单 101 分两次付清，每次付 40 元。后来分三次退了 5 元、5 元、10 元。旁边再放一笔 102 号订单，一分钱还没付。

先心算一下，101 实收 60 元，102 是 0 元。

## 先别急着 GROUP BY

下面几段在同一个连接里依次执行。用的是临时表，MySQL 8.0 和 SQLite 3 都可以跑。金额单位为元，这里只用整数。

```sql
CREATE TEMPORARY TABLE demo_orders (id INT PRIMARY KEY);
CREATE TEMPORARY TABLE demo_pay (
    id INT PRIMARY KEY, order_id INT, amount INT
);
CREATE TEMPORARY TABLE demo_refund (
    id INT PRIMARY KEY, order_id INT, amount INT
);

INSERT INTO demo_orders VALUES (101), (102);
INSERT INTO demo_pay VALUES (1, 101, 40), (2, 101, 40);
INSERT INTO demo_refund VALUES
    (11, 101, 5), (12, 101, 5), (13, 101, 10);
```

报表上要看收了多少、退了多少，两张流水表都有 `order_id`，直接连上。

```sql
SELECT o.id, p.id AS pay_id, p.amount AS paid,
       r.id AS refund_id, r.amount AS refunded
FROM demo_orders o
LEFT JOIN demo_pay p ON p.order_id = o.id
LEFT JOIN demo_refund r ON r.order_id = o.id
ORDER BY o.id, p.id, r.id;
```

| 订单 | 收款流水 | 收款 | 退款流水 | 退款 |
| ---: | ---: | ---: | ---: | ---: |
| 101 | 1 | 40 | 11 | 5 |
| 101 | 1 | 40 | 12 | 5 |
| 101 | 1 | 40 | 13 | 10 |
| 101 | 2 | 40 | 11 | 5 |
| 101 | 2 | 40 | 12 | 5 |
| 101 | 2 | 40 | 13 | 10 |
| 102 | NULL | NULL | NULL | NULL |

盯着 40 看不太容易看出来。看流水号就清楚了，1 号收款跟每笔退款都见了一面，2 号也一样。

现在再按订单分组，`SUM(p.amount)` 算出来 240，`SUM(r.amount)` 算出来 40。报表上这笔订单居然还剩 200 块钱。

有人可能会想到 `DISTINCT`。巧就巧在，去重以后，收款金额只剩一个 40，退款金额只剩 5 和 10。第二笔真金白银付出去的 40 也被去掉了。

## 一张表先交一行

这张报表只关心订单。收款表自己把 101 的两笔加起来，交出一行 `(101, 80)`。退款表也只交一行 `(101, 20)`。最后再连。

```sql
WITH paid AS (
    SELECT order_id, SUM(amount) AS total
    FROM demo_pay
    GROUP BY order_id
), refunded AS (
    SELECT order_id, SUM(amount) AS total
    FROM demo_refund
    GROUP BY order_id
)
SELECT o.id,
       COALESCE(p.total, 0) AS paid,
       COALESCE(r.total, 0) AS refunded,
       COALESCE(p.total, 0) - COALESCE(r.total, 0) AS net
FROM demo_orders o
LEFT JOIN paid p ON p.order_id = o.id
LEFT JOIN refunded r ON r.order_id = o.id
ORDER BY o.id;
```

| id | paid | refunded | net |
| ---: | ---: | ---: | ---: |
| 101 | 80 | 20 | 60 |
| 102 | 0 | 0 | 0 |

还有个小地方。能不能少写一个 `COALESCE`，把最后一列合成 `COALESCE(p.total - r.total, 0)`？

上面两笔订单测不出来。再执行这一句，然后重跑最后那段查询。

```sql
INSERT INTO demo_pay VALUES (3, 102, 30);
```

102 现在收了 30 元，没退过钱。合起来写的话，先算 `30 - NULL`，结果是 `NULL`，再补成 0。刚付的 30 元又没了。

所以留测试数据的时候，这笔只付没退的订单也得留着。

[MySQL 8.0 文档，SUM 与 DISTINCT](https://dev.mysql.com/doc/refman/8.0/en/aggregate-functions.html#function_sum)
