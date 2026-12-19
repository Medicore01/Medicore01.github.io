(() => {
  const el = id => document.getElementById(id);
  const radio=el('radio'), screen=el('screen'), tv=el('television'), broadcast=el('broadcast');
  const stations=tv ? JSON.parse(tv.dataset.channels) : [];
  const poster=document.querySelector('.preview img');
  if (poster) {
    poster.onerror=()=>{poster.hidden=true;};
    if (poster.complete && !poster.naturalWidth) poster.hidden=true;
  }
  const storage='rorschach.music.v2';
  const compact=matchMedia('(max-width: 1030px)');
  function parse(raw) {
    const link=raw.match(/https?:\/\/[^\s，。）》】]+/i)?.[0] || raw;
    const url=new URL(link,location.origin);
    if (url.protocol!=='https:' && !(url.origin===location.origin && url.protocol==='http:')) throw Error('请使用 HTTPS 链接。');
    if (['music.163.com','y.music.163.com','m.music.163.com','163cn.tv'].includes(url.hostname)) {
      const route=url.hash.startsWith('#/') ? new URL(url.hash.slice(1),url.origin) : url;
      const match=route.pathname.match(/^\/(?:m\/)?(song|playlist)(?:\/(\d+))?\/?$/);
      const id=match?.[2] || route.searchParams.get('id');
      if (!match || !/^[1-9]\d{0,19}$/.test(id || '')) throw Error('请先打开分享链接，再复制含歌曲或歌单 ID 的网易云网页地址。');
      const list=match[1]==='playlist';
      return {id,list,artist:list?'网易云歌单':'网易云音乐',url:'https://music.163.com/'+match[1]+'?id='+id};
    }
    if (!/\.(ogg|opus|mp3|aac|wav|flac|m4a|webm)$/i.test(url.pathname)) throw Error('请使用网易云单曲、歌单或 HTTPS 音频直链。');
    return {audio:true,url:url.href,artist:'在线音频'};
  }
  const songs=[];
  function add(song, custom=false) {
    const meta=parse(song.url);
    const known=songs.find(s=>s.url===meta.url);
    if (known) {
      if (custom && known.custom && song.title) known.title=song.title;
      return known;
    }
    const track={...meta,title:song.title || (meta.id ? (meta.list?'歌单 ':'单曲 ')+meta.id : '在线音频'),artist:custom?meta.artist:song.artist||meta.artist,custom};
    if (!custom) track.credit=song;
    songs.push(track);
    return track;
  }
  for (const song of JSON.parse(radio.dataset.songs)) add(song);
  try {
    for (const song of JSON.parse(localStorage.getItem(storage)||'[]')) {
      try { add(song,true); } catch { /* Skip unsupported entries from older versions. */ }
    }
  } catch { /* Storage unavailable. */ }
  let current=songs[0], station=0, timer;
  function persist() {
    try {
      localStorage.setItem(storage,JSON.stringify(songs.filter(s=>s.custom&&!s.file).map(({url,title})=>({url,title}))));
    } catch { el('warning').textContent='当前浏览器无法保存歌单。'; }
  }
  function button(text,action) {
    const b=document.createElement('button');
    b.textContent=text; b.onclick=action;
    return b;
  }
  function credit(box, meta) {
    box.replaceChildren();
    box.hidden=!meta?.license;
    if (box.hidden) return;
    const license=document.createElement('a');
    license.href=meta.license_url;
    license.target='_blank';
    license.rel='noopener';
    license.textContent=meta.license;
    if (meta.credit) box.append(meta.credit, ' · ');
    else box.append('曲目授权 · ');
    box.append(license);
  }
  const direct=songs.find(song=>song.audio);
  el('direct-song').onclick=()=>{if(direct)playSong(direct);};
  const seek=el('seek'), cover=el('cover');
  const audio=()=>screen.querySelector('audio');
  const pad=n=>String(n).padStart(2,'0');
  const time=n=>Math.floor(n/60)+':'+pad(Math.floor(n%60));
  const enabled=id=>el(id).getAttribute('aria-pressed')==='true';
  function playing(on){
    radio.classList.toggle('playing',on);
    el('start').setAttribute('aria-label',on?'暂停':'播放');
    el('start').title=on?'暂停':'播放';
  }
  function progress(){
    const media=audio();
    const ready=Number.isFinite(media?.duration)&&media.duration>0;
    const duration=ready?media.duration:current.credit?.duration||0;
    const position=media?.currentTime||0;
    seek.disabled=!ready;
    seek.max=duration||1;
    seek.value=position;
    seek.style.setProperty('--played',(100*position/(duration||1))+'%');
    seek.setAttribute('aria-valuetext',time(position)+' / '+time(duration));
    el('elapsed').textContent=time(position);
    el('length').textContent=duration?time(duration):'–:––';
  }
  seek.oninput=()=>{
    const media=audio();
    if(media&&Number.isFinite(media.duration))media.currentTime=seek.valueAsNumber;
    progress();
  };
  cover.onerror=()=>{cover.hidden=true;};
  function draw() {
    el('track').title=el('track').textContent=current.title;
    el('artist').title=el('artist').textContent=current.artist;
    el('number').textContent=pad(songs.indexOf(current)+1)+' / '+pad(songs.length);
    const art=current.credit?.cover;
    if(art!==cover.getAttribute('src')){
      cover.hidden=!art;
      if(art)cover.src=art;
      else cover.removeAttribute('src');
    }
    radio.classList.toggle('embedded',!current.audio&&!screen.hidden);
    el('original').hidden=!!current.file || !!art;
    el('alternative').hidden=!direct || current.audio || screen.hidden;
    credit(el('audio-credit'),current.credit);
    el('original').href=current.credit?.source || current.url;
    progress();
    el('tracks').replaceChildren();
    for (const song of songs) {
      const line=document.createElement('div');
      const play=button(song.title,()=>{
        queue(false);
        el('queue').focus({preventScroll:true});
        playSong(song);
      });
      play.setAttribute('aria-pressed',String(current===song));
      line.append(play);
      if(song.credit?.duration){
        const length=document.createElement('small');
        length.textContent=time(song.credit.duration);
        line.append(length);
      }
      if (song.custom) {
        const remove=button('移除',()=>{
          songs.splice(songs.indexOf(song),1);
          if (current===song) {current=songs[0];stop();}
          if (song.file) URL.revokeObjectURL(song.url);
          persist();draw();
        });
        line.append(remove);
      }
      el('tracks').append(line);
    }
  }
  function openRadio() {
    document.body.classList.add('listening');
    if (!compact.matches) radio.scrollIntoView({block:'nearest'});
  }
  function stop() {
    clearTimeout(timer);
    clearMedia(screen);playing(false);
    screen.hidden=true;
    el('warning').textContent='';
    draw();
  }
  function clearMedia(container) {
    const media=container.querySelector('audio,video');
    if (media) {
      media.onended=media.onerror=media.onplaying=media.onloadedmetadata=null;
      media.ontimeupdate=media.onpause=media.ondurationchange=null;
      media.pause();
      media.removeAttribute('src');
      media.load();
    }
    container.replaceChildren();
  }
  function frame(src,title) {
    const iframe=document.createElement('iframe');
    iframe.src=src;
    iframe.title=title;
    iframe.referrerPolicy='strict-origin-when-cross-origin';
    iframe.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';
    iframe.allowFullscreen=true;
    return iframe;
  }
  // Only retry before playback starts. A slow connection must not restart a track halfway through.
  function nativePlayer(container,kind,sources,status,title) {
    const urls=[...new Set(sources.filter(Boolean))];
    const load=()=>{
      clearMedia(container);
      clearTimeout(timer);
      const media=document.createElement(kind);
      media.controls=kind==='video';
      media.setAttribute('aria-label',title);
      if(kind==='video') {
        media.playsInline=true;
        media.loop=true;
      } else {
        media.loop=enabled('repeat');
        media.onended=()=>next(true);
        media.ondurationchange=media.ontimeupdate=progress;
        media.onpause=()=>playing(false);
      }
      container.append(media);
      const retry=()=>{
        if (!media.isConnected) return;
        clearTimeout(timer);
        if (urls.length && !media.currentTime) {
          status.textContent='正在切换备用源…';
          load();
        } else {
          if(kind==='audio')playing(false);
          status.textContent=kind==='video'?'未能载入，试试原站或其他频道。':'未能载入，请换一首或选择本地音频。';
        }
      };
      media.onerror=retry;
      media.onloadedmetadata=()=>{clearTimeout(timer);status.textContent='';if(kind==='audio')progress();};
      media.onplaying=()=>{
        clearTimeout(timer);status.textContent='';
        if(kind==='audio'){playing(true);progress();}
      };
      timer=setTimeout(retry,15000);
      media.src=urls.shift();
      media.play().catch(error=>{
        if(media.isConnected && error.name==='NotAllowedError') status.textContent='请点击播放按钮。';
      });
    };
    load();
  }
  function playSong(song, automatic=false) {
    if (tv?.open) tv.close();
    stop();current=song;screen.hidden=false;
    if (song.audio) {
      nativePlayer(screen,'audio',[song.credit?.local,song.url,song.credit?.backup],el('warning'),song.title);
    } else {
      const height=song.list?280:66;
      const src='https://music.163.com/outchain/player?type='+(song.list?0:2)+'&id='+song.id+'&auto=1&height='+height;
      const player=frame(src,song.title);
      player.height=height+20;
      screen.append(player);
    }
    draw();
    if (!automatic) openRadio();
  }
  function next(automatic=false){
    const step=enabled('random')&&songs.length>1?1+Math.floor(Math.random()*(songs.length-1)):1;
    playSong(songs[(songs.indexOf(current)+step)%songs.length],automatic);
  }
  function queue(open) {
    el('queue-panel').hidden=!open;
    el('queue').setAttribute('aria-expanded',String(open));
  }
  el('start').onclick=()=>{
    const media=audio();
    if(!media || media.error)return playSong(current);
    if(!media.paused)return media.pause();
    media.play().catch(()=>{if(media.isConnected)el('warning').textContent='播放失败，请重试。';});
  };
  el('previous').onclick=()=>playSong(songs[(songs.indexOf(current)+songs.length-1)%songs.length]);
  el('next').onclick=()=>next();
  for(const id of ['random','repeat'])el(id).onclick=()=>{
    el(id).setAttribute('aria-pressed',String(!enabled(id)));
    if(enabled(id))el(id==='random'?'repeat':'random').setAttribute('aria-pressed','false');
    if(audio())audio().loop=enabled('repeat');
  };
  el('queue').onclick=()=>queue(el('queue-panel').hidden);
  radio.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!el('queue-panel').hidden){
      queue(false);el('queue').focus({preventScroll:true});
    }
  });
  el('stop').onclick=()=>{stop();queue(false);document.body.classList.remove('listening');};
  el('import').onclick=()=>{el('form-error').textContent='';el('add-music').showModal();};
  el('add-song').onsubmit=e=>{
    e.preventDefault();
    try {
      const song=add({url:el('song-url').value.trim(),title:el('song-name').value.trim()},true);
      el('add-music').close();e.target.reset();playSong(song);persist();queue(false);
    } catch (err) {el('form-error').textContent=err.message;}
  };
  const folder=el('music-folder'), picker=el('local-picker'), list=el('local-list');
  const search=el('local-search'), submit=el('local-add'), dialog=el('add-music');
  const audioFile=/\.(flac|mp3|ogg|opus|aac|wav|m4a|webm)$/i;
  function artist(file) {
    // Artist / album / track, with a fallback for flat folders.
    const parts=(file.webkitRelativePath||'').split('/');
    return parts.length>=4 ? parts.at(-3).replaceAll(' _ ',' / ') : '本地音频';
  }
  function addFiles(files) {
    const added=files.map(file=>({url:URL.createObjectURL(file),audio:true,file:true,custom:true,
      title:file.name,artist:artist(file)}));
    if(!added.length)return;
    stopPreview();
    songs.push(...added);
    dialog.close();playSong(added[0]);queue(false);
  }
  el('pick-files').onclick=()=>el('files').click();
  el('files').onchange=e=>{
    addFiles(Array.from(e.target.files));
    e.target.value='';
  };
  let library=[], previewURL;
  const selected=new Set(), copy=el('local-copy'), names=el('local-names'), previewName=el('preview-name');
  const preview=document.createElement('audio');
  preview.controls=true;
  preview.hidden=true;
  preview.setAttribute('aria-label','本地试听');
  previewName.after(preview);
  function stopPreview(){
    if(!previewURL)return;
    preview.pause();preview.removeAttribute('src');preview.load();
    URL.revokeObjectURL(previewURL);
    previewURL=null;preview.hidden=true;previewName.hidden=true;previewName.textContent="";
  }
  function resetPicker(){
    stopPreview();
    list.replaceChildren();selected.clear();library=[];refreshSelection();
    folder.value=search.value='';
    picker.hidden=true;el('add-song').hidden=false;
  }
  function refreshSelection(){
    copy.disabled=submit.disabled=!selected.size;
    names.hidden=true;names.value='';
    copy.textContent='复制已选歌单';
    submit.textContent=selected.size?'加入并播放 · '+selected.size:'请先勾选歌曲';
  }
  copy.onclick=async()=>{
    const text=[...selected].map(file=>{
      const by=artist(file);
      return (by==='本地音频'?'':by+' — ')+file.name.replace(audioFile,'');
    }).join('\n');
    try{
      await navigator.clipboard.writeText(text);
      copy.textContent='已复制';
    }catch{
      if(picker.hidden)return;
      names.value=text;names.hidden=false;
      names.focus();names.select();
      copy.textContent='请手动复制';
    }
  };
  function showFiles(){
    const query=search.value.trim().toLowerCase();
    const matches=library.filter(file=>(file.webkitRelativePath||file.name).toLowerCase().includes(query));
    el('local-count').textContent=library.length?'找到 '+matches.length+' 首 · 共 '+library.length+' 首':'未找到支持的音频，请换个文件夹。';
    list.replaceChildren();
    for(const file of matches){
      const row=document.createElement('div'),label=document.createElement('label');
      const check=document.createElement('input'),info=document.createElement('span');
      check.type='checkbox';check.checked=selected.has(file);
      check.onchange=()=>{
        if(check.checked)selected.add(file);else selected.delete(file);
        refreshSelection();
      };
      const meta=document.createElement('small');
      meta.textContent=artist(file)+' · '+file.name.split('.').pop().toUpperCase();
      info.append(file.name.replace(audioFile,''),meta);
      label.append(check,info);
      const play=button('试听',()=>{
        stopPreview();
        if(!screen.hidden)stop();
        previewURL=URL.createObjectURL(file);
        preview.hidden=false;preview.src=previewURL;
        previewName.textContent='试听 · '+file.name;
        previewName.hidden=false;
        preview.setAttribute('aria-label','试听 '+file.name);
        preview.play().catch(()=>{});
      });
      play.setAttribute('aria-label','试听 '+file.name);
      row.append(label,play);list.append(row);
    }
    list.scrollTop=0;
    refreshSelection();
  }
  el('pick-folder').hidden=!('webkitdirectory' in folder);
  el('pick-folder').onclick=()=>folder.click();
  folder.onchange=()=>{
    const files=Array.from(folder.files);
    resetPicker();
    library=files.filter(file=>audioFile.test(file.name)&&file.size);
    picker.hidden=false;el('add-song').hidden=true;
    showFiles();search.focus();
  };
  search.oninput=showFiles;
  submit.onclick=()=>addFiles([...selected]);
  el('local-back').onclick=resetPicker;
  dialog.addEventListener('close',resetPicker);
  function tune(n) {
    stop();document.body.classList.remove('listening');
    station=(n+stations.length)%stations.length;
    const channel=stations[station];
    if(!tv.open)tv.showModal();
    const signal=el('signal');
    signal.textContent='';
    if (channel.video) {
      nativePlayer(broadcast,'video',[channel.local,channel.video,channel.backup],signal,channel.title);
    } else {
      const src='https://player.vimeo.com/video/'+channel.vimeo+'?dnt=1&autoplay=1&playsinline=1&title=0&byline=0&portrait=0';
      clearMedia(broadcast);
      broadcast.append(frame(src,channel.title));
      signal.textContent='Vimeo · '+channel.original;
    }
    credit(el('video-credit'),channel);
    tv.querySelector('.tuned strong').textContent='CH '+String(station+1).padStart(2,'0')+' · '+channel.title;
    el('watch').href=channel.source || 'https://vimeo.com/'+channel.vimeo;
    el('watch').textContent=channel.video?'片源 ↗':'在 Vimeo 打开 ↗';
    el('synopsis').textContent=channel.note;
    if (!channel.license) {
      el('video-credit').hidden=false;
      el('video-credit').textContent=channel.credit;
    }
    el('direct-tv').hidden=!stations.some((item,i)=>item.video && i!==station);
    el('direct-tv').textContent=channel.video?'下一个直放频道':'切换到直放频道';
  }
  if(tv) {
    el('prev-channel').onclick=()=>tune(station-1);
    el('next-channel').onclick=()=>tune(station+1);
    el('direct-tv').onclick=()=>{
      for (let step=1;step<stations.length;step++) {
        if(stations[(station+step)%stations.length].video) return tune(station+step);
      }
    };
    tv.addEventListener('close',()=>{
      if(tv.open)return;
      if(screen.hidden)clearTimeout(timer);
      clearMedia(broadcast);
    });
  }
  document.addEventListener('click',e=>{
    const target=e.target.closest('button');
    if(!target)return;
    if(target.hasAttribute('data-radio')) openRadio();
    if(tv && target.hasAttribute('data-tv')) tune(+target.dataset.tv);
    if(tv && target.hasAttribute('data-shuffle'))tune(station+1+Math.floor(Math.random()*(stations.length-1)));
  });
  draw();queue(false);
})();
