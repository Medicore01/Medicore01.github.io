// Cache only explicitly selected, redistributable files. Never fetch visitor imports.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const dir = path.join(hexo.base_dir, '.media-cache');

// Hexo's generated route streams omit Content-Length and ignore Range on local MP3s.
// Serve this dedicated media folder first so seeking works during preview, too.
hexo.extend.filter.register('server_middleware', function(app) {
  const serve = require('serve-static');
  app.use('/audio/selection/', serve(path.join(this.source_dir,'audio','selection'), {
    index:false, redirect:false, dotfiles:'ignore'
  }));
}, 4);

function assets(item) {
  if (item.cache !== true) return [];
  return ['url','poster','video'].flatMap(field => {
    const url = item[field];
    if (!url || !/^https:\/\/.+\.(mp3|mp4|jpg)$/.test(url)) return [];
    const ext = path.extname(url);
    const name = createHash('sha256').update(url).digest('hex').slice(0,20) + ext;
    const urls = [url];
    if (field === 'url' && item.backup?.startsWith('https://')) urls.push(item.backup);
    return [{urls,ext,key:field==='poster'?'poster':'local',file:path.join(dir,name),route:'media/'+name}];
  });
}
hexo.extend.helper.register('with_media_cache', function(item) {
  const entry = {...item};
  for (const asset of assets(item)) {
    if (fs.existsSync(asset.file)) entry[asset.key] = '/' + asset.route;
  }
  return entry;
});
hexo.extend.generator.register('cached-media', function() {
  const {music,channels,tv_enabled} = this.theme.config;
  return [...music,...(tv_enabled ? channels : [])].flatMap(assets).filter(a=>fs.existsSync(a.file))
    .map(a=>({path:a.route,data:()=>fs.createReadStream(a.file)}));
});

function valid(data,ext) {
  if (data.length < 1024) return false;
  if (ext === '.jpg') return data.readUInt16BE(0) === 0xffd8;
  if (ext === '.mp4') return data.toString('ascii',4,8) === 'ftyp';
  return data.toString('ascii',0,3) === 'ID3' || (data.readUInt16BE(0) & 0xffe0) === 0xffe0;
}
async function cache({file,urls,ext,route}) {
  if (fs.existsSync(file)) return;
  for (const url of urls) {
    try {
      const response = await fetch(url,{signal:AbortSignal.timeout(60000)});
      const limit = 48*1024*1024;
      if (response.status !== 200 || Number(response.headers.get('content-length')) > limit) {
        await response.body?.cancel();
        throw Error('HTTP '+response.status+' or file too large');
      }
      const chunks = [];
      let size = 0;
      for await (const chunk of response.body) {
        size += chunk.length;
        if (size > limit) throw Error('File too large');
        chunks.push(chunk);
      }
      const data = Buffer.concat(chunks);
      if (!valid(data,ext)) throw Error('Invalid media format');
      fs.writeFileSync(file+'.part',data);
      fs.renameSync(file+'.part',file);
      hexo.log.info('Cached '+route);
      return;
    } catch (err) {
      hexo.log.warn(new URL(url).host+' '+(err.cause?.code || err.message));
    }
  }
  hexo.log.warn('Using remote media for '+route);
}
hexo.extend.console.register('cache-media','Cache the selected music and film before publishing',async function() {
  const {music,channels,tv_enabled} = await this.render.render({path:path.join(this.theme_dir,'_config.yml')});
  fs.mkdirSync(dir,{recursive:true});
  await Promise.all([...music,...(tv_enabled ? channels : [])].flatMap(assets).map(cache));
});
