---
title: 用 MySQL Workbench 从现有数据库生成 EER 图
date: 2024-03-26 14:12:00
updated: 2026-12-16
description: 通过逆向工程导入表结构，用订单和客户两张表示范如何检查图中缺失的外键连线。
categories:
  - 开发笔记
tags:
  - MySQL
---

我最初想把已经建好的 MySQL 表画成关系图，省掉在 Visio 里重新录入字段的工夫。Workbench 的 **Reverse Engineer** 可以直接从数据库读取结构，生成一份可编辑的模型。

## 从现有数据库导入

1. 打开 MySQL Workbench，选择 **Database → Reverse Engineer**。如果手里只有建表脚本，改用 **File → Import → Reverse Engineer MySQL Create Script**。
2. 选择已有连接，核对主机、端口和用户名。只读查看结构时，使用有权读取目标对象定义的账号即可。
3. 在 **Select Schemas** 勾选需要的数据库。进入对象选择页后，只导入关心的表以及它们引用的表。第一次可以先试两张关联表。
4. 勾选 **Place imported objects on a diagram**，执行导入并检查结果。若已生成模型但没有画布，可在模型中选择 **Add Diagram**，从目录拖入表。

## 为什么有表却没有连线

假设每笔订单属于一个客户，一个客户可以暂时没有订单。图中的 `PK` 表示主键，`FK` 表示外键。

<figure class="guide-figure"><figcaption>客户与订单 · 一对多</figcaption><div class="guide-flow relation"><div><b>customers</b>id · PK<br>name</div><span>1 ↔ 0..N</span><div><b>orders</b>id · PK<br>customer_id · FK</div></div></figure>

从左往右读，一个客户可以有零笔或多笔订单。反过来，每笔订单都必须能找到一个客户。先检查订单表的定义。

```sql
SHOW CREATE TABLE orders;
```

在结果里找类似下面的约束。

```sql
FOREIGN KEY (customer_id) REFERENCES customers(id)
```

如果只有一个叫 `customer_id` 的普通字段，或者只建了普通索引，Workbench 无法单凭名字确认关联。也要确认两张表都导入并放到了同一张画布。上图假设外键列为 `NOT NULL`，允许为空时，订单端的业务含义也会变化。

## 用两张空表验证

如果想把上图复现出来，可以把下面的内容保存成一个 `.sql` 文件，走前面提到的脚本导入入口。只导入模型即可，不需要在业务库里执行这些语句。

```sql
CREATE TABLE customers (
    id BIGINT PRIMARY KEY,
    name VARCHAR(100) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE orders (
    id BIGINT PRIMARY KEY,
    customer_id BIGINT NOT NULL,
    CONSTRAINT fk_orders_customer
        FOREIGN KEY (customer_id) REFERENCES customers(id)
) ENGINE=InnoDB;
```

另存一份脚本，删掉 `CONSTRAINT` 和 `FOREIGN KEY` 两行，同时去掉 `customer_id` 那一行末尾的逗号。把它导入另一个空模型，就能对照两张图中连线的变化。

## 整理和导出

使用 **Arrange → Autolayout** 做一次初排，再把关联紧密的表放在一起。表太多时，可以按业务模块建立多张图。先保存 `.mwb` 模型，打开图后再从 **File → Export** 导出 PDF 或 PNG。

如果只是给文档补图，到这里就够了。修改离线模型后，执行同步或正向工程可能改变实际数据库，画图本身无需这一步。

参考 MySQL 手册的[在线数据库逆向工程](https://dev.mysql.com/doc/workbench/en/wb-reverse-engineer-live.html)和[外键关系工具](https://dev.mysql.com/doc/workbench/en/wb-relationship-tools.html)。
