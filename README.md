# Rorschach’s Blog

Hexo 博客源码。文章在 `source/_posts/`，主题在 `themes/hexo-theme-Chic/`。修改源码后重新生成，`public/` 和 `db.json` 都可以由 Hexo 重建。

## 本地预览和检查

首次安装依赖用 `npm ci`，日常预览用 `npm run server`。发布前执行 `npm run check`，它会生成站点，检查本地链接、页内目录、图片说明和搜索索引。删文、改路径或调整生成器后，先运行 `npm run clean` 清除旧输出。检查不会发布网站，也不会访问外部网站。

## 写文章

用 `npx hexo new "文章名"` 建稿。标题可以调整，已有文章的文件名、发布日期和显式永久链接尽量保留，避免旧书签失效。

```yaml
---
title: 用一个请求看懂 Spring MVC
date: 2026-12-16 09:30:00
description: 对照请求路径和响应状态，定位参数转换失败的位置。
categories: [开发笔记]
tags: [Java, Spring Boot]
---
```

- 一篇选一个主分类。开发原理和代码放在「开发笔记」，软件问题和网站书签放在「工具与收藏」，旅行、摄影和游戏相册放在「生活记录」。
- 优先复用现有标签。每个标签表达一个具体主题，如 `Java`、`MySQL`、`摄影`。写 `C++` 时沿用站点配置里的 `cpp` 路径。
- 正文从二级标题开始，代码块注明语言，示例给出适用版本和预期结果。修订时可补 `updated: YYYY-MM-DD`，保留原发布日期。
- 普通配图放在 `source/image/`。相册使用 `gallery: true`，把 WebP 文件放在 `source/image/posts/`，文件名使用字母、数字、连字符或下划线，图片单独成段，如 `![雨夜的路口](/image/posts/rain.webp)`。连续的图片会自动成组，桌面端每行最多两张。
- `_oss_originals/` 为本地备份目录，不参与构建，也不进入 Git。个人照片的原片需另行备份。

## 保存历史

检查完成后，用 `git status --short` 和 `git diff` 核对正文、图片和主题改动，再将需要的文件加入 Git 并提交。提交源码与向 GitHub Pages 发布是两个独立操作。
