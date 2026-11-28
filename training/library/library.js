(function(){
  /* ---- muscle map ---- */
  var MM_REGIONS={'Chest':['chest'],'Shoulders':['delts-front','delts-rear'],'Back':['lats'],'Trapezius':['traps-front','traps-back'],'Biceps':['biceps'],'Triceps':['triceps'],'Forearms':['forearms-front','forearms-back'],'Abs':['abs','obliques'],'Quads':['quads'],'Hamstrings':['hamstrings'],'Glutes':['glutes'],'Calves':['calves-front','calves-back'],'Lower Back':['lower-back'],'Abductors':['abductors']};
  var mapSvg=null,mapCbs=[];
  function getMap(cb){
    if(mapSvg)return cb(mapSvg);
    mapCbs.push(cb);if(mapCbs.length>1)return;
    fetch('training/library/muscle-map.svg').then(function(r){return r.text();}).then(function(t){
      mapSvg=t;mapCbs.forEach(function(c){c(t);});mapCbs=[];
    }).catch(function(){mapCbs=[];});
  }
  function renderMap(box){
    if(box.getAttribute('data-done'))return;
    getMap(function(svg){
      box.innerHTML=svg;
      var paint=function(list,color,skip){
        list.forEach(function(m){
          m=m.trim();if(!m)return;
          (MM_REGIONS[m]||[]).forEach(function(r){
            var ps=box.querySelectorAll('[data-r="'+r+'"]');
            for(var i=0;i<ps.length;i++){
              if(skip&&ps[i].getAttribute('fill')===skip)continue;
              ps[i].setAttribute('fill',color);
            }
          });
        });
      };
      paint((box.getAttribute('data-p')||'').split(','),'#F2305A');
      paint((box.getAttribute('data-s')||'').split(','),'#41BD98','#F2305A');
      box.setAttribute('data-done','1');
    });
  }
  [].forEach.call(document.querySelectorAll('.tx-map'),renderMap);

  /* ---- videos (same chunked-manifest pipeline as the training page) ---- */
  var vids=[].slice.call(document.querySelectorAll('.tx-video video'));
  var man=null,manP=null,urls={},busy={};
  function getMan(){
    if(man)return Promise.resolve(man);
    if(!manP)manP=fetch('data/training-media.json').then(function(r){return r.json();}).then(function(j){man=j;return j;});
    return manP;
  }
  fetch('data/training-posters.json').then(function(r){return r.ok?r.json():{};}).then(function(p){
    vids.forEach(function(v){var u=p[v.getAttribute('data-slug')];if(u)v.setAttribute('poster',u);});
  }).catch(function(){});
  function hex(buf){return [].map.call(new Uint8Array(buf),function(b){return ('0'+b.toString(16)).slice(-2);}).join('');}
  function build(slug){
    if(urls[slug])return Promise.resolve(urls[slug]);
    if(busy[slug])return busy[slug];
    busy[slug]=getMan().then(function(m){
      var e=m[slug];if(!e)throw new Error('missing');
      var ps=[];for(var i=1;i<=e.parts;i++)ps.push(fetch('data/training-media/'+slug+'.b64.'+i).then(function(r){return r.text();}));
      return Promise.all(ps).then(function(t){
        var bin=atob(t.join('').replace(/\s+/g,'')),u=new Uint8Array(bin.length);
        for(var k=0;k<bin.length;k++)u[k]=bin.charCodeAt(k);
        var ok=window.crypto&&crypto.subtle?crypto.subtle.digest('SHA-256',u).then(function(d){if(hex(d)!==e.sha256)throw new Error('hash');}):Promise.resolve();
        return ok.then(function(){urls[slug]=URL.createObjectURL(new Blob([u],{type:'video/mp4'}));return urls[slug];});
      });
    });
    busy[slug].catch(function(){delete busy[slug];});
    return busy[slug];
  }
  function play(v){
    var slug=v.getAttribute('data-slug');
    if(v.src){var p=v.play();if(p&&p.catch)p.catch(function(){});return;}
    var ph=v.parentNode.querySelector('.tx-ph');if(ph)ph.textContent='...';
    build(slug).then(function(u){if(!v.src)v.src=u;var p=v.play();if(p&&p.catch)p.catch(function(){});if(ph)ph.textContent='';}).catch(function(){if(ph)ph.textContent='Video unavailable';});
  }
  if('IntersectionObserver' in window){
    var io=new IntersectionObserver(function(es){
      es.forEach(function(e){
        var v=e.target;
        if(e.intersectionRatio>=0.4){play(v);}else if(!v.paused){v.pause();}
      });
    },{threshold:[0,0.4,0.9]});
    vids.forEach(function(v){io.observe(v);});
  }


  /* ---- sample language: Arabic default, visible toggle, local header-title fix ---- */
  var LKEY='training-sample.lang';
  var LANG=(function(){try{return localStorage.getItem(LKEY)==='en'?'en':'ar';}catch(e){return 'ar';}})();
  var applying=false;
  function pageTitle(){var b=document.body;return b?(b.getAttribute('data-title-'+LANG)||b.getAttribute('data-title-en')||''):'';}
  function applyLang(){
    applying=true;
    var d=document.documentElement;d.lang=LANG;d.dir=LANG==='ar'?'rtl':'ltr';
    [].forEach.call(document.querySelectorAll('[data-en]'),function(n){var v=n.getAttribute('data-'+LANG);if(v!=null)n.textContent=v;});
    var t=pageTitle();
    var ht=document.querySelector('.hdr .ht');if(ht&&t)ht.textContent=t;
    if(t)document.title=t;
    var btn=document.getElementById('lang-btn');
    if(btn){btn.textContent=LANG==='ar'?'EN':'عربي';btn.setAttribute('aria-label',LANG==='ar'?'Switch to English':'التبديل للعربي');}
    applying=false;
  }
  function needsFix(){
    if(document.documentElement.dir!==(LANG==='ar'?'rtl':'ltr'))return true;
    var t=pageTitle(),ht=document.querySelector('.hdr .ht');
    if(ht&&t&&ht.textContent!==t)return true;
    var n=document.querySelector('[data-en]');
    if(n&&n.textContent!==n.getAttribute('data-'+LANG))return true;
    return false;
  }
  var fixRaf=0;
  new MutationObserver(function(){
    if(applying||fixRaf)return;
    fixRaf=requestAnimationFrame(function(){fixRaf=0;if(!applying&&needsFix())applyLang();});
  }).observe(document.body,{childList:true,subtree:true});
  var langBtn=document.getElementById('lang-btn');
  if(langBtn)langBtn.addEventListener('click',function(){LANG=LANG==='ar'?'en':'ar';try{localStorage.setItem(LKEY,LANG);}catch(e){}applyLang();});
  applyLang();
  /* ---- library muscle toggle ---- */
  document.addEventListener('click',function(e){
    var b=e.target.closest&&e.target.closest('.lib-muscle');
    if(!b)return;
    var sec=document.querySelector(b.getAttribute('data-target'));
    if(!sec)return;
    var open=b.getAttribute('aria-expanded')==='true';
    b.setAttribute('aria-expanded',String(!open));
    sec.hidden=open;
  });
})();
