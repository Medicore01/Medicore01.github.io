(() => {
  const page = document.getElementById('page');
  const emit = () => {
    const section = location.pathname.split('/')[1];
    const active = ({'':'home', categories:'topics', category:'topics', tags:'tag', tag:'tag', news:'news', markets:'markets'})[section] || 'archive';
    for (const link of document.querySelectorAll('[data-nav]')) {
      if (link.dataset.nav === active) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
    document.dispatchEvent(new Event('blog:page'));
  };
  document.getElementById('more-nav').onclick=()=>document.getElementById('sections').showModal();
  emit();
  let request;
  const hashScroll = () => {
    if (!location.hash) return false;
    const el = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (el) el.scrollIntoView();
    return Boolean(el);
  };
  async function visit(url, push, position) {
    request?.abort();
    const controller = request = new AbortController();
    try {
      const response = await fetch(url,{signal:controller.signal});
      if (!response.ok) throw Error('Page unavailable');
      const html = new DOMParser().parseFromString(await response.text(),'text/html');
      const next = html.querySelector('main#page');
      if (!next || next.querySelector('script') || html.querySelector('script[src*="MathJax"]')) throw Error('Full document needed');
      if (controller.signal.aborted) return;
      if (push) {
        history.replaceState({...history.state,y:scrollY},'',location.href);
        history.pushState({blog:true},'',url);
      }
      page.replaceChildren(...next.childNodes);
      if (typeof page.animate==='function' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        page.animate([{opacity:.65,transform:'translateY(5px)'},{opacity:1,transform:'translateY(0)'}],{duration:270,easing:'cubic-bezier(.2,.7,.2,1)'});
      }
      document.title = html.title;
      const meta = 'meta[name="description"]';
      document.querySelector(meta).content = html.querySelector(meta)?.content || '';
      emit();
      page.focus({preventScroll:true});
      if (position != null || !hashScroll()) window.scrollTo(0,position || 0);
    } catch (error) {
      if (!controller.signal.aborted) location.assign(url);
    }
  }
  document.addEventListener('click',event=>{
    const target=event.target;
    if (target.closest('[data-theme]')) {
      const dark=document.body.classList.toggle('dark-theme');
      document.dispatchEvent(new Event('blog:theme'));
      try { localStorage.setItem('theme',dark?'dark':'light'); } catch {}
    }
    if (target.closest('[data-close]')) target.closest('dialog').close();
    const tab=target.closest('[data-filter]');
    if (tab) {
      const filters=tab.parentElement;
      filters.style.setProperty('--selection',100*(Array.from(filters.children).indexOf(tab)+.5)/filters.children.length+'%');
      for (const btn of page.querySelectorAll('[data-filter]')) btn.setAttribute('aria-pressed',String(btn===tab));
      for (const post of page.querySelectorAll('[data-topic]')) post.hidden=tab.dataset.filter!=='全部' && post.dataset.topic!==tab.dataset.filter;
    }
    const a=target.closest('a[href]');
    if (!a || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey ||
        a.target || a.hasAttribute('download') || a.origin!==location.origin || !a.pathname.endsWith('/') ||
        !window.fetch || location.protocol==='file:') return;
    a.closest('dialog')?.close();
    if (a.pathname===location.pathname && a.hash) return;
    event.preventDefault();
    if (a.hasAttribute('data-back') && history.state?.blog) history.back();
    else visit(a.href,true);
  });
  document.addEventListener('keydown',event=>{
    if (event.key==='/' && !event.ctrlKey && !event.metaKey && !event.altKey && !document.querySelector('dialog[open]') && !event.target.matches('input,textarea')) {
      event.preventDefault();document.querySelector('[data-search]').click();
    }
  });
  let shown=location.pathname;
  document.addEventListener('blog:page',()=>{shown=location.pathname;});
  addEventListener('popstate',event=>{
    if (shown===location.pathname) { request?.abort(); return; }
    visit(location.href,false,event.state?.y);
  });
})();
