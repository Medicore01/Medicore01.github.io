---
title: 利用 Mysql Workbench生成EER图
date: 2024-3-26 14:12:00
tags: mysql
category: 学习总结
---

&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;EER图可以较为直观的观察设计出的表相互之间的联系，这里使用 Workbnench 来演示如何生成Mysql中设计的 database 的EER图。

1. 进入 Workbench 选择 Database 下的 Reverse Engineer

![picture](/image/posts/7922d8e7-9fef-4189-9c96-b7f30866a427.webp)

2. 进入后输入相应的端口号，用户名密码等如下图

![](/image/posts/c9a19947-0036-46f1-882d-ca5e491dadfb.webp)

3. 选择想要转换为 EER 图的 database 点击 next

![](/image/posts/fe797c39-6408-4e50-9ba7-65f49863c2ab.webp)

4. 生成结果

![](/image/posts/98dc49f7-66d8-45f2-84a8-5e8c05d48384.webp)

&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;原本是想找到一个能根据 Mysql 中的 database 直接生成 ER 图的工具或者方法，但是到目前为止都没有查到，只能使用 visio 等相关软件自己手动绘制，不过好在 EER 图也很直观，功能大差不差吧
