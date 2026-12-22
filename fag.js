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
 var root=document.currentScript&&document.currentScript.getAttribute('data-root');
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
