(function(){
  var vids=[].slice.call(document.querySelectorAll('.tx-video video'));
  var vis=new Map(),timer=0,man=null,manP=null,urls={},busy={};
  function getMan(){
    if(man)return Promise.resolve(man);
    if(!manP)manP=fetch('data/training-media.json').then(function(r){if(!r.ok)throw new Error('manifest');return r.json();}).then(function(j){man=j;return j;});
    return manP;
  }
  (function(){if(!vids.length)return;fetch('data/training-posters.json').then(function(r){return r.ok?r.json():{};}).then(function(p){vids.forEach(function(v){var u=p[v.getAttribute('data-slug')];if(u)v.setAttribute('poster',u);});}).catch(function(){});})();
  function hex(buf){return [].map.call(new Uint8Array(buf),function(b){return ('0'+b.toString(16)).slice(-2);}).join('');}
  function build(slug){
    if(urls[slug])return Promise.resolve(urls[slug]);
    if(busy[slug])return busy[slug];
    busy[slug]=getMan().then(function(m){
      var e=m[slug];if(!e)throw new Error('missing '+slug);
      var ps=[];for(var i=1;i<=e.parts;i++)ps.push(fetch('data/training-media/'+slug+'.b64.'+i).then(function(r){if(!r.ok)throw new Error('part');return r.text();}));
      return Promise.all(ps).then(function(t){
        var bin=atob(t.join('').replace(/\s+/g,'')),u=new Uint8Array(bin.length);
        for(var k=0;k<bin.length;k++)u[k]=bin.charCodeAt(k);
        if(u.length!==e.bytes)throw new Error('size');
        var chk=window.crypto&&crypto.subtle?crypto.subtle.digest('SHA-256',u).then(function(d){if(hex(d)!==e.sha256)throw new Error('hash');}):Promise.resolve();
        return chk.then(function(){urls[slug]=URL.createObjectURL(new Blob([u],{type:'video/mp4'}));return urls[slug];});
      });
    });
    busy[slug].catch(function(){delete busy[slug];});
    return busy[slug];
  }

  var MM_REGIONS={'Chest':['chest'],'Shoulders':['delts-front','delts-rear'],'Back':['lats'],'Trapezius':['traps-front','traps-back'],'Biceps':['biceps'],'Triceps':['triceps'],'Forearms':['forearms-front','forearms-back'],'Abs':['abs','obliques'],'Quads':['quads'],'Hamstrings':['hamstrings'],'Glutes':['glutes'],'Calves':['calves-front','calves-back'],'Lower Back':['lower-back'],'Abductors':['abductors']};
  function renderMap(card){
    var box=card.querySelector('.tx-map');
    if(!box||box.getAttribute('data-done'))return;
    var tpl=document.getElementById('tx-muscle-map');
    if(!tpl)return;
    box.innerHTML=tpl.innerHTML;
    var lg=(document.querySelector('.tx')||document.documentElement).getAttribute('lang')||'en';
    [].forEach.call(box.querySelectorAll('[data-en]'),function(n){var v=n.getAttribute('data-'+lg);if(v)n.textContent=v;});
    var paint=function(list,color,skipColor){
      list.forEach(function(m){
        m=m.trim();if(!m)return;
        (MM_REGIONS[m]||[]).forEach(function(r){
          var ps=box.querySelectorAll('[data-r="'+r+'"]');
          for(var i=0;i<ps.length;i++){
            if(skipColor&&ps[i].getAttribute('fill')===skipColor)continue;
            ps[i].setAttribute('fill',color);
          }
        });
      });
    };
    paint((box.getAttribute('data-p')||'').split(','),'#F2305A');
    paint((box.getAttribute('data-s')||'').split(','),'#41BD98','#F2305A');
    box.setAttribute('data-done','1');
  }
  function ph(v,txt){var p=v.parentNode.querySelector('.tx-ph');if(p)p.textContent=txt||'';}
  function play(v){
    var slug=v.getAttribute('data-slug');
    if(v.src){var p=v.play();if(p&&p.catch)p.catch(function(){});return;}
    ph(v,'...');
    build(slug).then(function(u){
      if(!v.src)v.src=u;
      ph(v,'');
      clearTimeout(timer);settle();
    }).catch(function(){ph(v,'Video unavailable');});
  }
  function settle(){
    var on=[];
    if(!document.hidden){var best=null,bs=-1,H=window.innerHeight||document.documentElement.clientHeight,de=document.documentElement,mx=de.scrollHeight-H,fr=mx>0?Math.min(1,Math.max(0,(window.pageYOffset||0)/mx)):0,tg=fr>=0.99?H:H/2;vis.forEach(function(r0,v){if(v.offsetParent===null)return;var q=v.getBoundingClientRect(),r=q.height>0?(Math.min(q.bottom,H)-Math.max(q.top,0))/q.height:0;if(r<0.6)return;var sc=Math.round(r*10)*10000-Math.abs((q.top+q.bottom)/2-tg);if(sc>bs){bs=sc;best=v;}});if(best)on.push(best);}
    vids.forEach(function(v){if(on.indexOf(v)<0&&!v.paused)v.pause();});
    on.forEach(play);
    var last=-1;on.forEach(function(v){last=Math.max(last,vids.indexOf(v));});
    [1,2].forEach(function(o){var n=vids[last+o];if(last>=0&&n&&n.offsetParent!==null){build(n.getAttribute('data-slug')).catch(function(){});}});
  }
  function queue(){clearTimeout(timer);timer=setTimeout(settle,250);}
  if('IntersectionObserver' in window){
    var io=new IntersectionObserver(function(es){es.forEach(function(e){vis.set(e.target,e.intersectionRatio);});queue();},{threshold:[0,0.3,0.6,0.9,1]});
    vids.forEach(function(v){vis.set(v,0);io.observe(v);});
    document.addEventListener('visibilitychange',queue);window.addEventListener('scroll',queue,{passive:true});
  }
  document.addEventListener('click',function(e){
    var b=e.target.closest&&e.target.closest('.tx-i');
    if(!b)return;
    var panel=b.closest('.tx-card').querySelector('.tx-info');
    var open=b.getAttribute('aria-expanded')==='true';
    b.setAttribute('aria-expanded',open?'false':'true');
    panel.hidden=open;
    if(!open)renderMap(b.closest('.tx-card'));
  });
  var days=[].slice.call(document.querySelectorAll('.tx-day')),secs=[].slice.call(document.querySelectorAll('.tx-dayc'));
  days.forEach(function(btn){btn.addEventListener('click',function(){
    days.forEach(function(x){x.classList.toggle('on',x===btn);x.setAttribute('aria-pressed',x===btn?'true':'false');});
    var d=btn.getAttribute('data-day');
    secs.forEach(function(s){s.hidden=s.getAttribute('data-day')!==d;});
    vids.forEach(function(v){v.pause();});
    queue();
  });});
  (function(){
    var root=document.querySelector('.tx');if(!root)return;
    var KEY='training.lang',lang='en';
    try{if(localStorage.getItem(KEY)==='ar')lang='ar';}catch(e){}
    try{var ql=new URLSearchParams(location.search).get('lang');if(ql==='ar'||ql==='en')lang=ql;}catch(e){}
    var bar=document.createElement('div');bar.className='tx-lang';
    var btn=document.createElement('button');btn.type='button';bar.appendChild(btn);root.insertBefore(bar,root.firstChild);
    function apply(){
      root.setAttribute('dir',lang==='ar'?'rtl':'ltr');root.setAttribute('lang',lang);
      [].forEach.call(root.querySelectorAll('[data-en]'),function(n){var v=n.getAttribute('data-'+lang);if(v&&n.textContent!==v)n.textContent=v;});
      btn.textContent=lang==='ar'?'English':'العربية';
    }
    btn.addEventListener('click',function(){lang=lang==='ar'?'en':'ar';try{localStorage.setItem(KEY,lang);}catch(e){}apply();});
    apply();
  })();
})();
