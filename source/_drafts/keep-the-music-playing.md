---
title: 点开这篇文章，上一页的歌为什么还在放？
date: 2026-12-16 21:32:00
updated: 2026-12-16 21:32:00
description: 一次 Hexo 博客改造。保留播放器，只替换正文，再用浏览器的后退键和一次故意点得很快的跳转检查结果。
categories: [开发笔记]
tags: [网站, JavaScript]
---

可以先做个实验。打开博客的「音乐」，选一首能正常播放的曲子，记住进度条的位置。点进[日常摄影](/2023/09/29/日常摄影/)，看两张照片，再按浏览器的后退键回来。

如果一切正常，你应该还能听到刚才那首歌。这几秒里，播放器一直在原来的地方工作。

做这个博客的时候，我一开始想到的办法是把曲目和播放进度存起来。进下一页，找到同一首歌，跳回刚才的位置，再调一次 `play()`。想了一下，光是「刚才的位置」就不好定义。什么时候存？下一页加载花掉的两秒算不算？换成第三方播放器，连进度都未必读得到。

后来我把问题缩小了一点。点一篇文章，页面上到底有哪些东西需要重新创建？

## 先把播放器搬出去

现在博客的布局，省略掉导航和样式以后大致是这样。

```html
<div class="shell">
  <main id="page">
    <!-- 每次跳转要换掉的标题、正文和页脚 -->
  </main>
  <aside class="side">
    <section id="radio">
      <div id="screen"></div>
    </section>
  </aside>
</div>
```

Hexo 仍然为每篇文章生成完整的 HTML。别人复制一个地址打开，可以直接读到正文。在站内点链接时，脚本去拿同一份 HTML，只把其中 `main#page` 里面的节点搬过来。

播放器在 main 外，连它的父节点都不用动。

## 快速点两篇文章，会先看到哪篇？

假设先点了一篇照片很多的文章 A，紧接着点纯文字的 B。只要 A 的 HTML 恰巧返回得更慢，就有机会在 B 显示以后又把它盖掉。这里说的是两次 HTML 请求的顺序，图片多并不必然意味着 HTML 返回慢。

下面摘出切页的核心逻辑，方便单独看请求和地址栏的关系。调用方已经筛过链接，只传本站自己生成的文章地址。

```js
const page = document.querySelector('main#page');
let pending;

async function visit(url, push = true) {
  pending?.abort();
  const job = pending = new AbortController();

  try {
    const res = await fetch(url, { signal: job.signal });
    if (!res.ok || res.redirected) throw Error('跳转失败');
    const text = await res.text();
    if (job !== pending || job.signal.aborted) return;

    const doc = new DOMParser().parseFromString(text, 'text/html');
    const next = doc.querySelector('main#page');
    if (!next || next.querySelector('script')) {
      throw Error('需要整页加载');
    }

    if (push) history.pushState({ blog: true }, '', url);
    page.replaceChildren(...next.childNodes);
    document.title = doc.title;
    document.dispatchEvent(new Event('blog:page'));
  } catch (error) {
    if (job !== pending || job.signal.aborted) return;
    location.assign(url);
  }
}

window.addEventListener('popstate', () => visit(location.href, false));
```

点 B 时先取消 A。即使旧请求已经拿到响应，提交页面之前还得检查一次，确认自己仍然是最后一次跳转。尤其留意 `catch` 里的判断。要是把取消请求也当作网络故障，浏览器就会老老实实整页跳回 A，连歌也一起停掉。

`popstate` 那里传了 `false`。用户已经按了后退，地址栏也已经变化，这时候再往历史记录里塞一条，下一次后退就有可能又回到原地。

这段代码省略了点击拦截、锚点和滚动位置恢复。实际使用时，右键菜单、按住 Ctrl 打开新标签、下载、外链和页内目录都交给浏览器。解析 HTML 也不会自动清洗内容，这套写法只用于自己控制的页面。新闻区拿到的外部标题只作为文本显示。

## 正文换过来了，按钮为什么点不动？

这个博客有篇[讲海明码的文章](/2024/03/28/海明校验码的生成/)，里面可以点某一位模拟出错。

假如只在 `DOMContentLoaded` 时初始化一次，从首页点进去就有个麻烦。首页加载完成时还没有这组按钮，等按钮出现时，文档早已加载完了。直接刷新文章又能用。这类问题很容易被自己的调试习惯盖过去。

所以我给切页留了一个很小的约定。站点脚本第一次启动、以及之后每次替换正文，都发一次 `blog:page`。海明码、相册和新闻区各自检查新正文里有没有自己的容器。音乐播放器只在最初创建一次。

## 怎么确认它真的没换过

在浏览器控制台里执行下面这句。先确保已经打开了播放器。

```js
window.before = document.querySelector('#screen audio, #screen iframe');
```

正常点击站内文章链接，再执行一次比较。

```js
Boolean(window.before) &&
  window.before === document.querySelector('#screen audio, #screen iframe')
```

得到 `true`，可以确认两次拿到的是同一个节点。还要听一下有没有断音，或者看进度有没有继续走。节点相同也可能被代码主动暂停，光靠这一条断言验收不了声音。

最后再按一下 F5。这时候歌会停。刷新会重建整个文档，我也没有在新页面里偷偷帮你按一次播放。

这次改动最让我满意的地方，是以后给博客添一个新页面时，我只需要想清楚它自己的内容该怎么初始化。至于读这篇文章的时候听什么歌，上一页已经选过了。

相关接口可以查 MDN 的 [History API](https://developer.mozilla.org/zh-CN/docs/Web/API/History_API)、[AbortController](https://developer.mozilla.org/zh-CN/docs/Web/API/AbortController) 和 [DOMParser](https://developer.mozilla.org/zh-CN/docs/Web/API/DOMParser/parseFromString)。
