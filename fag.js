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
 var SY=[{re:/^menu-campaigns$/,split:true},{re:/^botse-log$/},{re:/^nsm-(state|trk|done|clean)$/},{re:/^nsm-grab-/}];
 var MK='fag-sync-meta',hooks=[],busy=false,again=false,ptimer,quiet=false,rawSet=Storage.prototype.setItem,rawGet=Storage.prototype.getItem;
 function synced(k){for(var i=0;i<SY.length;i++)if(SY[i].re.test(k))return SY[i];return null}
 function code(){try{var v=rawGet.call(localStorage,'fag-stats-code');return v?JSON.parse(v):''}catch(e){return ''}}
 function hash(t){var h=2166136261;for(var i=0;i<t.length;i++){h^=t.charCodeAt(i);h=Math.imul(h,16777619)}return (h>>>0).toString(36)+'.'+t.length}
 function meta(){try{return JSON.parse(rawGet.call(localStorage,MK))||{}}catch(e){return {}}}
 function putMeta(m){try{rawSet.call(localStorage,MK,JSON.stringify(m))}catch(e){}}
 /* what this device has, as Sheet items: a campaign game's progress is one item per game */
 function items(){var o={};for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i),c=k&&synced(k);if(!c)continue;var v=rawGet.call(localStorage,k);if(v==null)continue;
  if(c.split){var obj;try{obj=JSON.parse(v)||{}}catch(e){obj={}}for(var n in obj)o[k+'/'+n]=JSON.stringify(obj[n])}else o[k]=v}return o}
 function write(changes){quiet=true;try{var grouped={};Object.keys(changes).forEach(function(sk){var j=sk.indexOf('/'),base=j>0?sk.slice(0,j):sk,c=synced(base);
   if(c&&c.split&&j>0){(grouped[base]=grouped[base]||{})[sk.slice(j+1)]=changes[sk]}else if(synced(sk))rawSet.call(localStorage,sk,changes[sk])});
  Object.keys(grouped).forEach(function(base){var obj;try{obj=JSON.parse(rawGet.call(localStorage,base))||{}}catch(e){obj={}}for(var n in grouped[base]){try{obj[n]=JSON.parse(grouped[base][n])}catch(e){}}rawSet.call(localStorage,base,JSON.stringify(obj))})}
  catch(e){}quiet=false}
 function post(body){return fetch(FAG.statsUrl(),{method:'POST',body:JSON.stringify(body)}).then(function(r){return r.json()})}
 function me(){try{return JSON.parse(rawGet.call(localStorage,'fag-stats-me'))||''}catch(e){return ''}}
 /* pull=true also brings in other people's changes */
 function sync(pull){
  var c=code();if(!c||!FAG.statsUrl()||!navigator.onLine)return Promise.resolve();
  if(busy){again=again||pull||'push';return Promise.resolve()}busy=true;
  var m=meta(),loc=items(),send=[],backup=[],take={},chain;
  /* anything this device has never synced gets checked against the Sheet first */
  if(!pull)Object.keys(loc).forEach(function(k){if(!m[k])pull=true});
  chain=pull?fetch(FAG.statsUrl()+(FAG.statsUrl().indexOf('?')<0?'?':'&')+'action=saves&code='+encodeURIComponent(c),{cache:'no-store'}).then(function(r){return r.json()}):Promise.resolve(null);
  return chain.then(function(res){
   var remote=res&&res.ok?res.saves:null;
   if(remote)Object.keys(remote).forEach(function(k){if(!synced(k.split('/')[0]))return;var r=remote[k],mk=m[k],l=loc[k];
    if(!mk){if(l!=null&&l!==r.v)backup.push({key:k,value:l,base:r.rev,backup:true});if(l!==r.v)take[k]=r.v;m[k]={rev:r.rev,h:hash(r.v)};return}
    var changed=l!=null&&hash(l)!==mk.h;
    if(r.rev>mk.rev&&!changed){if(l!==r.v)take[k]=r.v;m[k]={rev:r.rev,h:hash(r.v)}}
});
   Object.keys(loc).forEach(function(k){if(take[k]!=null)return;var mk=m[k],l=loc[k];
    if(remote&&!remote[k]&&(!l||l==='{}'||l==='null'))return;
    if(!mk||hash(l)!==mk.h)send.push({key:k,value:l,base:mk?mk.rev:0})});
   if(Object.keys(take).length){write(take)}
   putMeta(m);
   if(Object.keys(take).length){var keys=Object.keys(take),done=false;hooks.forEach(function(f){try{if(f(keys))done=true}catch(e){}});if(!done&&hooks.length===0&&root!=null&&mine())location.reload()}
   var all=backup.concat(send);if(!all.length)return;
   return post({action:'save',code:c,by:me(),items:all}).then(function(r){if(!r||!r.ok)return;var m2=meta();
    send.forEach(function(it){if(r.revs&&r.revs[it.key]!=null)m2[it.key]={rev:r.revs[it.key],h:hash(it.value)}});putMeta(m2)});
  }).catch(function(){}).then(function(){busy=false;if(again){var p=again===true;again=false;sync(p)}});
 }
 function mine(){return /\/(menu|botse|nemesis)\/$/.test(location.pathname.replace(/index\.html$/,''))}
 Storage.prototype.setItem=function(k,v){rawSet.call(this,k,v);if(!quiet&&this===localStorage&&synced(k)){clearTimeout(ptimer);ptimer=setTimeout(function(){sync(false)},1500)}};
 FAG.sync={
  /* pages call this to redraw when someone else's changes arrive; return true when handled */
  onChange:function(f){hooks.push(f)},
  now:function(){return sync(true)},
  keys:SY
 };
 addEventListener('online',function(){sync(true)});
 document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible')sync(true);else if(ptimer){clearTimeout(ptimer);beacon()}});
 addEventListener('pagehide',function(){if(ptimer){clearTimeout(ptimer);beacon()}});
 function beacon(){ptimer=null;var c=code();if(!c||!navigator.sendBeacon)return;var m=meta(),loc=items(),send=[];
  Object.keys(loc).forEach(function(k){var mk=m[k];if(mk&&hash(loc[k])!==mk.h)send.push({key:k,value:loc[k],base:mk?mk.rev:0})});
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
})();
