// GitHub Pages has no runtime server. Keep a small fallback from the official feeds.
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
async function collect(source) {
  const response=await fetch(source.rss,{signal:AbortSignal.timeout(12000)});
  if(!response.ok) throw Error('HTTP '+response.status);
  const dom=new JSDOM(await response.text(),{contentType:'text/xml'});
  const items=[];
  for(const entry of dom.window.document.querySelectorAll('item,entry')) {
    const text=name=>entry.querySelector(name)?.textContent.trim();
    const title=text('title');
    const stamp=Date.parse(text('pubDate')||text('published')||text('updated'));
    if(!title || !Number.isFinite(stamp)) continue;
    try {
      const link=new URL(entry.querySelector('link')?.getAttribute('href')||text('link'));
      if(!['https:','http:'].includes(link.protocol) || link.username || link.password ||
        !source.domains.some(host=>link.hostname===host || link.hostname.endsWith('.'+host))) continue;
      link.protocol='https:';
      const html=text('description')||text('summary')||'';
      const fragment=JSDOM.fragment(html.slice(0,6000));
      fragment.querySelectorAll('script,style,noscript,iframe,svg').forEach(node=>node.remove());
      const description=fragment.textContent.replace(/\s+/g,' ').trim().slice(0,321);
      items.push({title:title.slice(0,220),description,pubDate:new Date(stamp).toISOString(),link:link.href});
    } catch {continue;}
    if(items.length===8) break;
  }
  dom.window.close();
  if(!items.length) throw Error('No usable entries');
  return items;
}
async function snapshot() {
  const doc=new JSDOM(fs.readFileSync('public/index.html','utf8'));
  const sources=JSON.parse(doc.window.document.querySelector('.bulletin').dataset.sources);
  doc.window.close();
  const backup={};
  await Promise.all(sources.map(async source=>{
    try {
      backup[source.key]=await collect(source);
      console.log(source.name,backup[source.key].length);
    } catch(err) {console.warn(source.name,'未取得快照，将在访问时更新',err.cause?.code||err.message);}
  }));
  fs.writeFileSync('public/news/backup.json',JSON.stringify(backup));
}
if(require.main===module) snapshot().catch(err=>{console.error(err);process.exitCode=1;});
module.exports=collect;
