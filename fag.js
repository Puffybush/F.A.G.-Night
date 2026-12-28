/* F.A.G. Night shared helpers: tonight's player count, "pick up where you left off", jump-to-section links. */
(function(){
 var TK='fag-tonight',LK='fag-last',HOURS=16*3600e3;
 /* Game night stats: the Google Sheet web app's address. Empty keeps the stats hidden. */
 var STATS_URL='https://script.google.com/macros/s/AKfycbxlqCHNUxCZFEdUyjFMBtdteitS_nZ9EpWJ5ZfgfNJXyfkuuTbh51fvJX1X7SooA13uHA/exec';
 function get(k){try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}}
 function set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}
 var FAG=window.FAG={
  /* tonight's player count, or null once it's more than 16 hours old */
  tonight:function(){var v=get(TK);return v&&Date.now()-v.t<HOURS?v.n:null},
  setTonight:function(n){if(n)set(TK,{n:n,t:Date.now()});else try{localStorage.removeItem(TK)}catch(e){}},
  /* who's here tonight by name (from the home screen's Tonight panel), same 16-hour life as the count */
  tonightNames:function(){var v=get('fag-tonight-names');return v&&Date.now()-v.t<HOURS&&v.names?v.names:[]},
  setTonightNames:function(a){if(a&&a.length){set('fag-tonight-names',{names:a,t:Date.now()});FAG.setTonight(a.length)}else{try{localStorage.removeItem('fag-tonight-names')}catch(e){}FAG.setTonight(null)}},
  /* the count, but only the first time a given page sees it, so changes made on that page stick */
  newTonight:function(who){var v=get(TK);if(!v||Date.now()-v.t>=HOURS)return null;var s=get('fag-seen-'+who)||0;if(v.t<=s)return null;set('fag-seen-'+who,v.t);return v.n},
  last:function(){return get(LK)},
  /* stats address; a device can override it for testing with localStorage 'fag-stats-url' */
  statsUrl:function(){var o=null;try{o=localStorage.getItem('fag-stats-url')}catch(e){}return o||STATS_URL}
 };

 /* ---------- Shared saves: campaign progress lives in the group's Google Sheet ----------
    Pages keep saving to this device as before; this notices those saves and sends them to the
    Sheet, and brings in what others saved. Works offline: changes wait until there's a signal. */
 /* split: an object saved as one Sheet item per key (one per campaign game).
    list: an array of records with ids, saved as one Sheet item per record (one per Elder Scrolls campaign). */
 var SY=[{re:/^menu-(campaigns|skip|notes|lend)$/,split:true},{re:/^botse-log$/,list:'camps'},{re:/^fag-wish$/,list:'items'},{re:/^nsm-(state|trk|done|clean)$/},{re:/^nsm-grab-/},{re:/^mc-games-local$/}];
 var MAXV=900000; /* the Sheet script's limit for one save */
 var MK='fag-sync-meta',hooks=[],busy=false,again=false,ptimer,quiet=false,rawSet=Storage.prototype.setItem,rawGet=Storage.prototype.getItem;
 function synced(k){for(var i=0;i<SY.length;i++)if(SY[i].re.test(k))return SY[i];return null}
 function code(){try{var v=rawGet.call(localStorage,'fag-stats-code');return v?JSON.parse(v):''}catch(e){return ''}}
 function hash(t){var h=2166136261;for(var i=0;i<t.length;i++){h^=t.charCodeAt(i);h=Math.imul(h,16777619)}return (h>>>0).toString(36)+'.'+t.length}
 /* a record made before ids existed gets the same id on every device */
 function recId(r){return r.id||('c'+hash(String(r.name||'')+'|'+String(r.started||'')).replace('.','-'))}
 function meta(){try{return JSON.parse(rawGet.call(localStorage,MK))||{}}catch(e){return {}}}
 function putMeta(m){try{rawSet.call(localStorage,MK,JSON.stringify(m))}catch(e){}}
 function parse(v){try{return JSON.parse(v)}catch(e){return undefined}}
 /* what this device has, as Sheet items */
 function items(){var o={};for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i),c=k&&synced(k);if(!c)continue;var v=rawGet.call(localStorage,k);if(v==null)continue;
  if(c.split){var obj=parse(v)||{};for(var n in obj)o[k+'/'+n]=JSON.stringify(obj[n])}
  else if(c.list){var lo=parse(v)||{};(lo[c.list]||[]).forEach(function(r){if(r&&typeof r==='object')o[k+'/'+recId(r)]=JSON.stringify(r)})}
  else o[k]=v}return o}
 function write(changes){quiet=true;try{var grouped={};Object.keys(changes).forEach(function(sk){var j=sk.indexOf('/'),base=j>0?sk.slice(0,j):sk,c=synced(base);
   if(c&&(c.split||c.list)&&j>0){(grouped[base]=grouped[base]||{})[sk.slice(j+1)]=changes[sk]}else if(synced(sk))rawSet.call(localStorage,sk,changes[sk])});
  Object.keys(grouped).forEach(function(base){var c=synced(base),obj=parse(rawGet.call(localStorage,base))||{};
   if(c.list){var arr=obj[c.list]=obj[c.list]||[];for(var id in grouped[base]){var rec=parse(grouped[base][id]);if(!rec)continue;rec.id=id;var at=-1;arr.forEach(function(r,i){if(r&&recId(r)===id)at=i});if(at>=0)arr[at]=rec;else arr.push(rec)}}
   else for(var n in grouped[base]){var v=parse(grouped[base][n]);if(v!==undefined)obj[n]=v}
   rawSet.call(localStorage,base,JSON.stringify(obj))})}
  catch(e){}quiet=false}
 /* three-way merge: keep both sides' changes; where both changed the same thing, this device wins
    (the Sheet keeps the other version in its History tab) */
 function same(a,b){return JSON.stringify(a)===JSON.stringify(b)}
 function merge(base,mine,theirs){
  if(same(mine,theirs))return mine;if(same(base,mine))return theirs;if(same(base,theirs))return mine;
  var obj=function(x){return x&&typeof x==='object'};
  if(Array.isArray(mine)&&Array.isArray(theirs)){
   var recs=function(a){return a.every(function(r){return obj(r)&&r.id})};
   if((mine.length||theirs.length)&&recs(mine)&&recs(theirs)){ /* records with ids */
    var b={};(Array.isArray(base)?base:[]).forEach(function(r){if(obj(r)&&r.id)b[r.id]=r});var out=[],seen={};
    mine.forEach(function(r){var t=theirs.filter(function(x){return x.id===r.id})[0];seen[r.id]=1;if(t)out.push(merge(b[r.id],r,t));else if(!b[r.id])out.push(r)});
    theirs.forEach(function(t){if(!seen[t.id]&&!b[t.id])out.push(t)});return out}
   if(Array.isArray(base)&&mine.length===theirs.length&&base.length===mine.length)return mine.map(function(x,i){return merge(base[i],x,theirs[i])});
   return mine}
  if(obj(mine)&&obj(theirs)&&!Array.isArray(mine)&&!Array.isArray(theirs)){var bb=obj(base)&&!Array.isArray(base)?base:{},o={},ks={};
   [mine,theirs,bb].forEach(function(x){for(var k in x)ks[k]=1});
   for(var k in ks){var inM=k in mine,inT=k in theirs,inB=k in bb;
    if(inM&&inT)o[k]=merge(bb[k],mine[k],theirs[k]);else if(inM){if(!inB||!same(bb[k],mine[k]))o[k]=mine[k]}else if(inT){if(!inB||!same(bb[k],theirs[k]))o[k]=theirs[k]}}
   return o}
  return mine}
 function mergeText(base,l,r){var b=base==null?undefined:parse(base),a=parse(l),t=parse(r);if(a===undefined||t===undefined)return l;return JSON.stringify(merge(b,a,t))}
 function post(body){return fetch(FAG.statsUrl(),{method:'POST',body:JSON.stringify(body)}).then(function(r){return r.json()})}
 function me(){try{return JSON.parse(rawGet.call(localStorage,'fag-stats-me'))||''}catch(e){return ''}}

 /* ---------- sharing status, for the pages to show ---------- */
 var ST={state:'',err:'',at:0},shooks=[];
 try{ST.at=+rawGet.call(localStorage,'fag-sync-ok')||0}catch(e){}
 function status(state,err){ST.state=state;ST.err=err||'';if(state==='ok'){ST.at=Date.now();try{rawSet.call(localStorage,'fag-sync-ok',String(ST.at))}catch(e){}}
  shooks.forEach(function(f){try{f(ST)}catch(e){}})}
 function current(){var s={state:ST.state,err:ST.err,at:ST.at,me:me()};
  if(!FAG.statsUrl())s.state='off';else if(!code())s.state='nocode';else if(!navigator.onLine)s.state='offline';else if(!s.state)s.state=ST.at?'idle':'never';
  var m=meta(),loc=items();s.waiting=Object.keys(loc).filter(function(k){return !m[k]||hash(loc[k])!==m[k].h}).length;return s}

 /* pull=true also brings in other people's changes; every save checks the Sheet first so nothing is overwritten */
 function sync(pull){
  var c=code();if(!c||!FAG.statsUrl()){status('');return Promise.resolve()}if(!navigator.onLine){status('');return Promise.resolve()}
  if(busy){again=true;return Promise.resolve()}busy=true;status('syncing');
  var m=meta(),loc=items(),loc0=items(),send=[],backup=[],take={},failed=false;
  return fetch(FAG.statsUrl()+(FAG.statsUrl().indexOf('?')<0?'?':'&')+'action=saves&code='+encodeURIComponent(c),{cache:'no-store'}).then(function(r){return r.json()}).then(function(res){
   if(!res||!res.ok){failed=true;status('error',res&&res.error||'net');return}
   var remote=res.saves||{};
   /* the old one-item Elder Scrolls log: bring in any campaign this device doesn't have, once */
   SY.forEach(function(cf){if(!cf.list)return;var base=String(cf.re.source).replace(/^\^|\$$/g,''),old=remote[base];if(!old||m['legacy:'+base])return;
    var oo=parse(old.v)||{};(oo[cf.list]||[]).forEach(function(r){if(!r||typeof r!=='object')return;var id=recId(r),k=base+'/'+id;if(!remote[k]&&loc[k]==null){r.id=id;take[k]=JSON.stringify(r);loc[k]=take[k]}});m['legacy:'+base]=1});
   Object.keys(remote).forEach(function(k){var cf=synced(k.split('/')[0]);if(!cf||((cf.split||cf.list)&&k.indexOf('/')<0))return;var r=remote[k],mk=m[k],l=loc[k];
    if(!mk){if(l==null||l===r.v){if(l!==r.v)take[k]=r.v;m[k]={rev:r.rev,h:hash(r.v),b:r.v};return}
     /* both had their own version before ever sharing: combine them, and keep this device's copy in History */
     backup.push({key:k,value:l,base:r.rev,backup:true});var mg=mergeText(null,l,r.v);take[k]=mg;m[k]={rev:r.rev,h:hash(r.v),b:r.v};return}
    if(r.rev<=mk.rev)return;
    var changed=l!=null&&hash(l)!==mk.h;
    if(!changed){if(l!==r.v)take[k]=r.v;m[k]={rev:r.rev,h:hash(r.v),b:r.v};return}
    var mg2=mergeText(mk.b,l,r.v);if(mg2!==l)take[k]=mg2;m[k]={rev:r.rev,h:hash(r.v),b:r.v}});
   if(Object.keys(take).length){var now=items();Object.keys(take).forEach(function(k){if(now[k]!=null&&loc0[k]!=null&&now[k]!==loc0[k])take[k]=mergeText(loc0[k],now[k],take[k])}); /* typed while this was fetching */
    write(take);loc=items()}
   var big=[];Object.keys(loc).forEach(function(k){var mk=m[k],l=loc[k];if(!mk||hash(l)!==mk.h){if(l.length>MAXV)big.push(k);else send.push({key:k,value:l,base:mk?mk.rev:0})}});
   if(big.length){failed=true;status('error','toolarge')}
   putMeta(m);
   if(Object.keys(take).length){var keys=Object.keys(take).map(function(k){return k.split('/')[0]}).concat(Object.keys(take)),done=false;
    hooks.forEach(function(f){try{if(f(keys))done=true}catch(e){}});if(!done&&hooks.length===0&&root!=null&&mine())location.reload()}
   var all=backup.concat(send);if(!all.length)return;
   return post({action:'save',code:c,by:me(),items:all}).then(function(r){if(!r||!r.ok){failed=true;status('error',r&&r.error||'net');return}var m2=meta();
    if(send.some(function(it){return !r.revs||r.revs[it.key]==null})){failed=true;status('error','toolarge')}
    send.forEach(function(it){if(r.revs&&r.revs[it.key]!=null)m2[it.key]={rev:r.revs[it.key],h:hash(it.value),b:it.value}});putMeta(m2)});
  }).catch(function(){failed=true;status('error',navigator.onLine?'net':'')}).then(function(){busy=false;if(!failed)status('ok');if(again){again=false;sync(true)}});
 }
 function mine(){return /\/(menu|botse|nemesis|marvel-champions)\/$/.test(location.pathname.replace(/index\.html$/,''))}
 Storage.prototype.setItem=function(k,v){rawSet.call(this,k,v);if(!quiet&&this===localStorage&&synced(k)){clearTimeout(ptimer);status(ST.state==='syncing'?'syncing':'');ptimer=setTimeout(function(){ptimer=null;sync(true)},1500)}};
 function ago(t){var s=Math.round((Date.now()-t)/1000);if(s<45)return 'just now';var mn=Math.round(s/60);if(mn<60)return mn+' min ago';var h=Math.round(mn/60);if(h<24)return h+' hr ago';var d=new Date(t);return d.toLocaleDateString(undefined,{month:'short',day:'numeric'})}
 /* a status line any page can show: FAG.sync.badge(element) */
 var bcss=false;
 function badge(host,opt){if(!host)return;opt=opt||{};var pre=opt.label?opt.label+': ':'';
  if(!bcss){bcss=true;var st=document.createElement('style');st.textContent='.fag-share{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:9px 12px;border-radius:10px;border:1px solid currentColor;font:600 15px/1.3 system-ui,-apple-system,sans-serif;margin:10px 0}'+
   '.fag-share .d{width:12px;height:12px;border-radius:50%;flex:none;background:#8a8590}.fag-share[data-s=ok] .d{background:#2f9e5b}.fag-share[data-s=syncing] .d,.fag-share[data-s=waiting] .d{background:#e0a321}.fag-share[data-s=bad] .d{background:#d23b2e}'+
   '.fag-share .t{flex:1 1 220px}.fag-share small{display:block;font-weight:400;font-size:13.5px;opacity:.85}.fag-share a,.fag-share button{font:600 14px system-ui,-apple-system,sans-serif;min-height:40px;padding:0 14px;border-radius:8px;border:1px solid currentColor;background:transparent;color:inherit;display:inline-flex;align-items:center;cursor:pointer;text-decoration:none}';
   document.head.appendChild(st)}
  var el=document.createElement('div');el.className='fag-share';el.setAttribute('role','status');host.innerHTML='';host.appendChild(el);
  var stats=(root!=null?root+'/':'')+'stats/';
  function draw(){var s=current(),t,sub='',act='',k='bad';
   var who=s.me?' as '+s.me:'';
   if(s.state==='off'){t='Not shared';sub='Game night stats aren’t set up, so campaigns stay on this device.';k='bad'}
   else if(s.state==='nocode'){t='Not shared: this device isn’t in the group yet';sub='Enter the group code once and every campaign on this device is shared with everyone.';act='<a href="'+stats+'">Enter the group code</a>';}
   else if(s.state==='offline'){t='Offline';sub=s.waiting?'Changes will be shared when there’s a signal.':'Shared changes will come in when there’s a signal.';k='waiting'}
   else if(s.state==='syncing'){t='Sharing…';k='syncing'}
   else if(s.state==='error'&&s.err==='toolarge'){t='Not shared: one save is too big for the Sheet';sub='Everything else is shared. A campaign or log on this device has grown past what one Sheet row can hold; tell Cale so it can be split up.';act='<button type="button">Try again</button>'}
   else if(s.state==='error'){t=s.err==='code'?'Not shared: the group code didn’t work':s.err==='setup'||s.err==='action'?'Not shared: the group’s Google Sheet needs its update':'Couldn’t reach the group’s Sheet';
    sub=s.err==='code'?'Check the code with the group and enter it again.':s.err==='setup'||s.err==='action'?'Paste the new sheet script into the Sheet’s Apps Script, run setup, and redeploy.':'It will try again on its own.';act=s.err==='code'?'<a href="'+stats+'">Enter the code again</a>':'<button type="button">Try again</button>'}
   else if(s.waiting){t='Waiting to share'+who;sub='Saving to the group in a moment.';k='syncing';act='<button type="button">Sync now</button>'}
   else{t='Shared with the group'+who;sub=s.at?(s.state==='ok'?'Up to date as of ':'Last checked ')+ago(s.at)+'.':'';k='ok';act='<button type="button">Sync now</button>'}
   el.dataset.s=k;el.innerHTML='<span class="d" aria-hidden="true"></span><span class="t">'+pre+t+(sub?'<small>'+sub+'</small>':'')+'</span>'+act;
   var b=el.querySelector('button');if(b)b.onclick=function(){sync(true)}}
  draw();shooks.push(function(){if(el.isConnected)draw()});setInterval(function(){if(el.isConnected)draw()},30000);
  addEventListener('online',draw);addEventListener('offline',draw)}
 FAG.sync={
  /* pages call this to redraw when someone else's changes arrive; return true when handled */
  onChange:function(f){hooks.push(f)},
  onStatus:function(f){shooks.push(f)},
  status:current,
  badge:badge,
  id:recId,
  now:function(){return sync(true)},
  keys:SY
 };
 addEventListener('online',function(){sync(true)});
 document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible')sync(true);else if(ptimer){clearTimeout(ptimer);beacon()}});
 addEventListener('pagehide',function(){if(ptimer){clearTimeout(ptimer);beacon()}});
 /* while a campaign page is open, check for the group's changes every 30 seconds */
 setInterval(function(){if(mine()&&document.visibilityState==='visible'&&!ptimer)sync(true)},30000);
 function beacon(){ptimer=null;var c=code();if(!c||!navigator.sendBeacon)return;var m=meta(),loc=items(),send=[];
  Object.keys(loc).forEach(function(k){var mk=m[k];if(mk&&hash(loc[k])!==mk.h)send.push({key:k,value:loc[k],base:mk.rev})});
  if(send.length)try{navigator.sendBeacon(FAG.statsUrl(),new Blob([JSON.stringify({action:'save',code:c,by:me(),items:send})],{type:'text/plain'}))}catch(e){}}
 var root=document.currentScript&&document.currentScript.getAttribute('data-root');
 if(mine())setTimeout(function(){sync(true)},300);
 if(root==null)return; /* the home page only reads */
 var here=location.pathname.replace(/\/index\.html$/,'/').split('/').slice(-2).join('/');
 function label(){
  var h=decodeURIComponent((location.hash||'').slice(1)),a;
  var sel=document.querySelector('[role=tab][aria-selected=true],.tabbar [aria-selected=true],nav [aria-current=page],nav [aria-current=true],nav .on,nav .active');
  if(h&&!/^fag=/.test(h)){try{a=document.querySelector('a[href="#'+CSS.escape(h)+'"]')}catch(e){}}
  var t=(a||sel);t=t&&norm(t.textContent.replace(/\s+/g,' ').trim());
  return t&&t.length<40?t:'';
 }
 var timer;
 function mark(){clearTimeout(timer);timer=setTimeout(function(){
  set(LK,{path:here,hash:/^#fag=/.test(location.hash)?'':location.hash,sec:label(),t:Date.now()});
 },500)}
 addEventListener('load',mark);addEventListener('hashchange',mark);document.addEventListener('click',mark,true);
 addEventListener('pagehide',function(){clearTimeout(timer);set(LK,{path:here,hash:/^#fag=/.test(location.hash)?'':location.hash,sec:label(),t:Date.now()})});

 /* #fag=Tab|Heading  : open the tab, then scroll to the heading and flash it */
 function txt(e){return e.textContent.replace(/\s+/g,' ').trim()}
 function norm(t){return t.replace(/^[^A-Za-z]+/,'').replace(/^(?:III|II|IV|V|I)(?=[A-Z])/,'').replace(/\d+$/,'').trim()}
 function vis(e){return !!(e.offsetWidth||e.offsetHeight||e.getClientRects().length)}
 function jump(){
  var m=/^#fag=(.*)$/.exec(location.hash);if(!m)return;
  var parts=decodeURIComponent(m[1]).split('|'),tab=parts[0],head=parts[1],tries=0;
  history.replaceState(null,'',location.pathname+location.search);
  if(tab){var c=[].slice.call(document.querySelectorAll('[role=tab],nav a,nav button,.tabbar button,.tabs button,.tabs a'));
   for(var i=0;i<c.length;i++)if(norm(txt(c[i]))===tab&&!c[i].closest('.fag-bar')){c[i].click();break}}
  (function find(){
   var hs=[].slice.call(document.querySelectorAll('h1,h2,h3,h4,summary,legend'));
   for(var i=0;i<hs.length;i++){if(txt(hs[i])===head&&vis(hs[i])){var d=hs[i].closest('details');if(d)d.open=true;
    hs[i].scrollIntoView({block:'start',behavior:'auto'});
    try{hs[i].animate([{background:'rgba(255,207,51,.55)'},{background:'transparent'}],{duration:1800,easing:'ease-out'})}catch(e){}
    return}}
   if(++tries<30)setTimeout(find,150);
  })();
 }
 if(document.readyState==='complete')setTimeout(jump,200);else addEventListener('load',function(){setTimeout(jump,200)});

 /* ---------- Guide navigator: a "Jump to" button on every guide ----------
    Opens a panel with the guide's sections, an outline of the tab you're on, and a search of it.
    While you're deep inside a long open section, a chip offers to close it. Plus "Back to top". */
 if(/\/(botse|nemesis|marvel-champions|arkham-lcg|arkham-casebook)\/$/.test(location.pathname.replace(/index\.html$/,'')))(function(){
  var d=document,css='.gn-fab{position:fixed;right:calc(16px + env(safe-area-inset-right,0px));bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:70;display:flex;flex-direction:column;align-items:flex-end;gap:8px;pointer-events:none}'+
  '.gn-fab>*{pointer-events:auto}.gn-b{font:600 16px/1.1 system-ui,-apple-system,sans-serif;border:0;border-radius:999px;min-height:48px;padding:0 20px;background:#231a2e;color:#f0b84c;box-shadow:0 3px 12px rgba(0,0,0,.35);cursor:pointer;display:inline-flex;align-items:center;gap:8px}'+
  '.gn-b.sm{min-height:42px;padding:0 16px;font-size:15px}.gn-b:focus-visible,.gn-p button:focus-visible,.gn-p input:focus-visible{outline:3px solid #f0b84c;outline-offset:2px}.gn-b[hidden]{display:none}'+
  '.gn-chip{max-width:min(420px,80vw);background:#f0b84c;color:#231a2e}.gn-chip span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+
  '.gn-bg{position:fixed;inset:0;z-index:80;background:rgba(10,6,14,.45)}.gn-bg[hidden],.gn-p[hidden]{display:none}'+
  '.gn-p{position:fixed;z-index:81;top:0;right:0;bottom:0;width:min(400px,92vw);background:#231a2e;color:#f3ecf7;display:flex;flex-direction:column;font:16px/1.35 system-ui,-apple-system,sans-serif;box-shadow:-6px 0 24px rgba(0,0,0,.4);padding:calc(10px + env(safe-area-inset-top,0px)) 0 env(safe-area-inset-bottom,0px)}'+
  '.gn-hd{display:flex;align-items:center;gap:10px;padding:6px 14px 10px}.gn-hd h2{margin:0;flex:1;font:700 20px/1.2 system-ui,-apple-system,sans-serif;color:#f0b84c}'+
  '.gn-x{border:0;background:transparent;color:#f3ecf7;font-size:26px;line-height:1;min-width:44px;min-height:44px;border-radius:8px;cursor:pointer}'+
  '.gn-q{margin:0 14px 10px;padding:11px 12px;border-radius:8px;border:1px solid #5a4868;background:#160f1d;color:#fff;font:16px system-ui,-apple-system,sans-serif}'+
  '.gn-tabs{display:flex;flex-wrap:wrap;gap:6px;padding:0 14px 10px;border-bottom:1px solid #3e3049}.gn-tabs button{border:1px solid #5a4868;background:transparent;color:#f3ecf7;border-radius:999px;padding:7px 12px;font:600 14px system-ui,-apple-system,sans-serif;cursor:pointer;min-height:36px}.gn-tabs button.on{background:#f0b84c;color:#231a2e;border-color:#f0b84c}'+
  '.gn-l{flex:1;overflow-y:auto;overscroll-behavior:contain;padding:6px 0}.gn-l p.gn-t{margin:10px 14px 4px;font:700 13px system-ui,-apple-system,sans-serif;color:#b9a8c6}.gn-l button{display:block;width:100%;text-align:left;border:0;background:transparent;color:#f3ecf7;padding:9px 14px;font:16px/1.3 system-ui,-apple-system,sans-serif;cursor:pointer}'+
  '.gn-l button:hover,.gn-l button:focus-visible{background:#33263f}.gn-l button.l1{padding-left:30px;font-size:15px;color:#ddd0e6}.gn-l button.open::after{content:" (open)";color:#f0b84c;font-size:13px}.gn-l button small{display:block;color:#b9a8c6;font-size:13.5px;margin-top:2px}.gn-l mark{background:#f0b84c;color:#231a2e;border-radius:2px}'+
  '.gn-ft{display:flex;gap:8px;padding:10px 14px;border-top:1px solid #3e3049}.gn-ft button{flex:1;min-height:44px;border-radius:8px;border:1px solid #5a4868;background:transparent;color:#f3ecf7;font:600 15px system-ui,-apple-system,sans-serif;cursor:pointer}'+
  '@media print{.gn-fab,.gn-p,.gn-bg{display:none!important}}';
  var st=d.createElement('style');st.textContent=css;d.head.appendChild(st);
  function el(t,a,h){var e=d.createElement(t);if(a)for(var k in a)e.setAttribute(k,a[k]);if(h!=null)e.textContent=h;return e}
  function T(e){return (e.textContent||'').replace(/\s+/g,' ').trim()}
  var fab=el('div',{'class':'gn-fab'}),chip=el('button',{'class':'gn-b sm gn-chip',type:'button',hidden:''}),top=el('button',{'class':'gn-b sm',type:'button',hidden:'','aria-label':'Back to top'},'↑ Top'),
   jb=el('button',{'class':'gn-b',type:'button','aria-haspopup':'dialog','aria-expanded':'false'},'☰ Jump to');
  fab.append(chip,top,jb);
  var bg=el('div',{'class':'gn-bg',hidden:''}),p=el('div',{'class':'gn-p',role:'dialog','aria-modal':'true','aria-label':'Jump to',hidden:''});
  var hd=el('div',{'class':'gn-hd'}),x=el('button',{'class':'gn-x',type:'button','aria-label':'Close'},'×');hd.append(el('h2',null,'Jump to'),x);
  var q=el('input',{'class':'gn-q',type:'search',placeholder:'Search this tab','aria-label':'Search this tab',autocomplete:'off'}),tabs=el('div',{'class':'gn-tabs'}),list=el('div',{'class':'gn-l'}),ft=el('div',{'class':'gn-ft'});
  var bTop=el('button',{type:'button'},'Back to top'),bClose=el('button',{type:'button'},'Close all open');ft.append(bTop,bClose);
  p.append(hd,q,tabs,list,ft);
  function mount(){d.body.append(fab,bg,p)}
  if(d.body)mount();else d.addEventListener('DOMContentLoaded',mount);

  var mine=function(e){return fab.contains(e)||p.contains(e)};
  /* shown on this tab: no ancestor hidden (a closed <details> doesn't count as hidden) */
  var cache;function shown(e){var c=[];for(var a=e;a&&a!==d.body;a=a.parentElement){if(cache.has(a)){var v=cache.get(a);c.forEach(function(z){cache.set(z,v)});return v}c.push(a);
    if(a.hidden||getComputedStyle(a).display==='none'){c.forEach(function(z){cache.set(z,false)});return false}}c.forEach(function(z){cache.set(z,true)});return true}
  function inClosed(e){for(var a=e.parentElement;a;a=a.parentElement){if(a.tagName==='DETAILS'&&!a.open&&!(e.tagName==='SUMMARY'&&a===e.parentElement))return true}return false}
  function tabCtl(){var tl=[].filter.call(d.querySelectorAll('[role=tablist]'),function(z){return !mine(z)&&z.offsetWidth})[0];var t=[].slice.call((tl||d).querySelectorAll('[role=tab]')).filter(function(b){return !mine(b)&&b.offsetWidth});
    if(!t.length)t=[].slice.call(d.querySelectorAll('nav.sec a[href^="#"]'));return t}
  function onTab(b){return b.getAttribute('aria-selected')==='true'||b.classList.contains('on')||b.classList.contains('active')||b.getAttribute('aria-current')==='true'||b.getAttribute('aria-current')==='page'||(b.hash&&b.hash===location.hash)}
  /* how far down the guide's own pinned bars reach above this element */
  function offset(e){var r=e.getBoundingClientRect(),xx=Math.min(innerWidth-2,Math.max(2,r.left+Math.min(r.width,innerWidth)/2)),y=0;
    [1,40,90].forEach(function(yy){var h=d.elementFromPoint(xx,yy);for(var a=h;a&&a!==d.body;a=a.parentElement){var s=getComputedStyle(a).position;if((s==='sticky'||s==='fixed')&&!mine(a)){var b=a.getBoundingClientRect();if(b.top<=yy&&b.height<innerHeight*.4)y=Math.max(y,b.bottom);break}}});
    return y+10}
  function reduce(){return matchMedia('(prefers-reduced-motion: reduce)').matches}
  function go(e,flash){for(var a=e.parentElement;a;a=a.parentElement)if(a.tagName==='DETAILS')a.open=true;
    if(e.tagName==='DETAILS')e.open=true;var t=e.tagName==='DETAILS'?(e.querySelector(':scope>summary')||e):e;
    requestAnimationFrame(function(){var y=scrollY+t.getBoundingClientRect().top-offset(t);scrollTo({top:Math.max(0,y),behavior:reduce()?'auto':'smooth'});
     try{(flash||t).animate([{background:'rgba(240,184,76,.6)'},{background:'transparent'}],{duration:1800,easing:'ease-out'})}catch(z){}})}
  function close(){p.hidden=bg.hidden=true;jb.setAttribute('aria-expanded','false');jb.focus({preventScroll:true})}
  function open(){p.hidden=bg.hidden=false;jb.setAttribute('aria-expanded','true');q.value='';build();if(!matchMedia('(pointer: coarse)').matches)q.focus();else x.focus()}
  function item(label,lv,fn,sub,isOpen){var b=el('button',{type:'button','class':(lv?'l1':'')+(isOpen?' open':'')});if(typeof label==='string')b.textContent=label;else b.append(label);if(sub){var s=el('small');s.append(sub);b.append(s)}b.onclick=function(){close();fn()};return b}
  function outline(){cache=new Map();var out=[];
    d.querySelectorAll('h2,h3,details').forEach(function(e){if(mine(e)||e.closest('header,.fag-bar,nav'))return;
     if(e.tagName==='DETAILS'){if(e.parentElement.closest('details'))return;var s=e.querySelector(':scope>summary');if(!s||!shown(e))return;var t=T(s);t=t.replace(/^[^A-Za-z0-9]+/,'');if(t)out.push([t.slice(0,90),1,e,e.open])}
     else{if(e.closest('details')||!shown(e)||inClosed(e))return;var t2=T(e).replace(/^[^A-Za-z0-9]+/,'');if(t2)out.push([t2.slice(0,90),e.tagName==='H2'?0:1,e])}});
    var nd=out.filter(function(r){return r[2].tagName==='DETAILS'}).length;if(nd>30)out=out.filter(function(r){return r[2].tagName!=='DETAILS'});
    return out}
  function build(){tabs.innerHTML='';var tc=tabCtl();
    if(tc.length>1){tabs.hidden=false;tc.forEach(function(b){var c=el('button',{type:'button','class':onTab(b)?'on':''},T(b).replace(/\s*\d+$/,'').replace(/^[^A-Za-z0-9]+/,''));c.onclick=function(){b.click();setTimeout(function(){scrollTo({top:0});build()},60)};tabs.append(c)})}else tabs.hidden=true;
    list.innerHTML='';var o=outline();list.append(el('p',{'class':'gn-t'},'On this tab'));
    if(!o.length)list.append(el('p',{'class':'gn-t'},'Nothing to jump to here.'));
    o.forEach(function(r){list.append(item(r[0],r[1],function(){go(r[2])},null,r[3]))})}
  function hl(text,term){var f=d.createDocumentFragment(),i=text.toLowerCase().indexOf(term);if(i<0){f.append(text);return f}f.append(text.slice(0,i));var m=el('mark',null,text.slice(i,i+term.length));f.append(m,text.slice(i+term.length));return f}
  function search(term){term=term.trim().toLowerCase();if(term.length<2){build();return}cache=new Map();list.innerHTML='';var n=0,seen=[];
    var nodes=[].slice.call(d.querySelectorAll('details,h2,h3,h4'));
    for(var i=0;i<nodes.length&&n<40;i++){var e=nodes[i];if(mine(e)||e.closest('header,.fag-bar,nav'))continue;
     if(e.tagName==='DETAILS'){if(!shown(e))continue;if([].some.call(e.querySelectorAll('details'),function(z){return T(z).toLowerCase().indexOf(term)>=0}))continue; /* a deeper section matches: list that one */
      var s=e.querySelector(':scope>summary'),st2=s?T(s):'',body=T(e).slice(st2.length),k=body.toLowerCase().indexOf(term);
      if(st2.toLowerCase().indexOf(term)<0&&k<0)continue;var snip=k>=0?(k>40?'…':'')+body.slice(Math.max(0,k-40),k+80)+'…':null;
      (function(e,term,k,lab){list.append(item(hl(lab,term),0,function(){if(k<0){go(e);return}for(var a=e;a;a=a.parentElement)if(a.tagName==='DETAILS')a.open=true;setTimeout(function(){find(e,term)},60)},snip?hl(snip,term):null))})(e,term,k,st2.replace(/^[^A-Za-z0-9]+/,'').slice(0,90)||'Section');n++;seen.push(e)}
     else{if(e.closest('details')&&seen.some(function(z){return z.contains(e)}))continue;if(!shown(e))continue;var t=T(e);if(t.toLowerCase().indexOf(term)<0)continue;
      (function(e){list.append(item(hl(t.slice(0,90),term),e.tagName==='H2'?0:1,function(){go(e)}))})(e);n++}}
    if(!n)list.append(el('p',{'class':'gn-t'},'No matches on this tab.'))}
  function find(root,term){var w=d.createTreeWalker(root,NodeFilter.SHOW_TEXT),t;while((t=w.nextNode())){if(t.nodeValue.toLowerCase().indexOf(term)>=0&&!(t.parentElement.closest('summary'))){var e=t.parentElement;var y=scrollY+e.getBoundingClientRect().top-Math.max(offset(e),innerHeight*.15);scrollTo({top:Math.max(0,y),behavior:reduce()?'auto':'smooth'});try{e.animate([{background:'rgba(240,184,76,.6)'},{background:'transparent'}],{duration:2200})}catch(z){}return}}}
  var qt;q.addEventListener('input',function(){clearTimeout(qt);qt=setTimeout(function(){search(q.value)},150)});
  jb.onclick=open;x.onclick=close;bg.onclick=close;
  p.addEventListener('keydown',function(e){if(e.key==='Escape'){e.preventDefault();close()}});
  bTop.onclick=function(){close();scrollTo({top:0,behavior:reduce()?'auto':'smooth'})};top.onclick=bTop.onclick;
  bClose.onclick=function(){d.querySelectorAll('details[open]').forEach(function(z){if(!mine(z))z.open=false});close()};
  /* the chip: you're deep inside a long open section */
  var cur=null,tick=false;
  function scan(){tick=false;top.hidden=scrollY<innerHeight*.8;var best=null,vh=innerHeight;
    d.querySelectorAll('details[open]').forEach(function(z){if(mine(z))return;var r=z.getBoundingClientRect();if(r.height>vh*1.2&&r.top<vh*.15&&r.bottom>vh*.6&&(!best||best.contains(z)))best=z});
    cur=best;if(best){var s=best.querySelector(':scope>summary');var name=s?T(s).replace(/\s*\(\d+\)$/,''):'section';chip.innerHTML='';chip.append(el('span',null,'Close '+name),'×');chip.setAttribute('aria-label','Close the section '+name);chip.hidden=false}else chip.hidden=true}
  addEventListener('scroll',function(){if(!tick){tick=true;requestAnimationFrame(scan)}},{passive:true});addEventListener('resize',scan);
  chip.onclick=function(){if(!cur)return;var z=cur,s=z.querySelector(':scope>summary')||z;z.open=false;requestAnimationFrame(function(){var y=scrollY+s.getBoundingClientRect().top-offset(s);scrollTo({top:Math.max(0,y)});scan()})};
 })();
})();
