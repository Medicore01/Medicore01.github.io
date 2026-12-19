// Offline tests with controlled feeds. No market data is fabricated in the site.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
const collect=require('./snapshot-news.cjs');
const read=name=>fs.readFileSync('public/'+name,'utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const xml='<rss><channel><item><title>第一条 &amp; 更新</title><description><![CDATA[<p>新闻摘要</p><script>bad()</script><img src="x">]]></description><link>https://www.bbc.com/zhongwen/a</link><pubDate>2026-01-02T03:00:00Z</pubDate></item><item><title>bad</title><link>https://www.bbc.com.evil.test/b</link><pubDate>2026-01-01T03:00:00Z</pubDate></item></channel></rss>';
async function run() {
  const root='https://medicore01.github.io/';
  const dom=new JSDOM(read('news/index.html'),{url:root+'news/',runScripts:'outside-only'});
  const w=dom.window,d=w.document;
  const get=s=>d.querySelector(s);
  const count=s=>d.querySelectorAll(s).length;
  const errors=[];
  w.addEventListener('error',e=>errors.push(e.message));
  w.scrollTo=w.HTMLElement.prototype.scrollIntoView=()=>{};
  w.matchMedia=()=>({matches:false});
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  w.HTMLDialogElement.prototype.close=function(){this.open=false;};
  let offline=false,bbcCount=0;
  const reply=text=>({ok:true,text:async()=>text});
  w.fetch=async path=>{
    const url=new URL(path,root);
    if(url.origin===w.location.origin) {
      if(url.pathname==='/news/backup.json') return reply(JSON.stringify({un:[
        {link:'https://news.un.org/zh/a',title:'存档',pubDate:'2026-01-01T00:00:00Z'}]}));
      return reply(read(url.pathname.slice(1)+'index.html'));
    }
    if(offline) throw Error('offline');
    if(url.hostname==='www.bbc.com') {bbcCount++;return reply(xml);}
    if(url.hostname==='api.rss2json.com' && url.searchParams.get('rss_url').includes('voachinese.com')) {
      const item={link:'https://www.voachinese.com/item',title:'<img src=x>标题',pubDate:'2026-01-02 04:00:00'};
      return reply(JSON.stringify({items:[item,item]}));
    }
    throw Error('unavailable');
  };
  const original=global.fetch;
  try {
    global.fetch=async()=>reply(xml);
    const bbc=JSON.parse(get('.bulletin').dataset.sources)[0];
    const snapshot=await collect(bbc);
    assert.equal(snapshot.length,1);
    assert.equal(snapshot[0].description,'新闻摘要');
    assert.equal(snapshot[0].title,'第一条 & 更新');
  } finally {global.fetch=original;}
  for (const script of d.querySelectorAll('script[defer]')) w.eval(read(script.getAttribute('src').slice(1)));
  await tick();
  assert.equal(count('#headlines a'),3);
  assert.equal(count('#headlines img'),0);
  assert.equal(get('#headlines a').hostname,'www.voachinese.com');
  assert.equal(get('#headlines time').dateTime,'2026-01-02T04:00:00.000Z');
  assert.equal(count('.meridian time'),3);
  assert.match(get('#news-state').textContent,/缓存/);
  get('[data-source=bbc]').click();
  assert.equal(count('#headlines a'),1);
  assert.match(get('#headlines').textContent,/第一条/);
  get('#headlines a').click();
  assert(get('#news-detail').open);
  assert.equal(get('#news-detail p').textContent,'新闻摘要');
  assert(!get('#news-detail img, #news-detail script'));
  assert.equal(get('#news-detail a').hostname,'www.bbc.com');
  get('#news-detail [data-close]').click();
  assert(!get('#news-detail').open);
  offline=true;
  get('.reload').click();await tick();
  assert.match(get('#headlines').textContent,/缓存/);
  offline=false;
  get('[data-nav=markets]').click();await tick();
  assert(get('[data-nav=markets][aria-current]'));
  assert.equal(count('.benchmarks a'),6);
  get('#brief a').click();
  assert(get('#news-detail').open);
  assert.match(get('#news-detail p').textContent,/未提供/);
  get('#news-detail [data-close]').click();
  get('.benchmarks a').click();
  assert(get('#asset-details').open);
  get('#asset-details [data-close]').click();
  assert(!get('#asset-details').open);
  const widget=()=>get('#quotes script');
  assert.equal(new URL(widget().src).hostname,'s3.tradingview.com');
  assert.equal(JSON.parse(widget().textContent).tabs.length,4);
  widget().dispatchEvent(new w.Event('error'));
  assert.match(get('#market-state').textContent,/暂时无法加载/);
  get('[data-theme]').click();
  assert.equal(JSON.parse(widget().textContent).colorTheme,'dark');
  const frame=d.createElement('iframe');
  get('#quotes .tradingview-widget-container__widget').append(frame);
  await tick();
  frame.dispatchEvent(new w.Event('load'));
  assert.equal(get('#market-state').textContent,'');
  get('[data-nav=news]').click();await tick();
  assert.equal(bbcCount,2);
  assert.equal(count('#quotes iframe'),0);
  assert.equal(count('#headlines a'),3);
  get('#more-nav').click();
  assert(get('#sections').open);
  assert.deepEqual(errors,[]);
  dom.window.close();
  console.log('News feeds, snapshot, filtering, refresh, offline state, markets, navigation and theme passed.');
}
run().catch(error=>{console.error(error);process.exitCode=1;});
