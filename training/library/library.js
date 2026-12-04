(function(){
  /* ---- videos (same chunked-manifest pipeline as the training page; elements with a direct src play as-is) ---- */
  var vids=[].slice.call(document.querySelectorAll('.tx-video video'));
  var man=null,manP=null,urls={},busy={};
  function getMan(){
    if(man)return Promise.resolve(man);
    if(!manP)manP=fetch('data/training-media.json').then(function(r){return r.json();}).then(function(j){man=j;return j;});
    return manP;
  }
  if(vids.length&&navigator.onLine!==false){getMan().catch(function(){});}
  if(vids.length)fetch('data/training-posters.json').then(function(r){return r.ok?r.json():{};}).then(function(p){
    vids.forEach(function(v){var sg=v.getAttribute('data-slug');var u=p[sg]||p[sg.replace(/-v\d+$/,'')];if(u)v.setAttribute('poster',u);});
  }).catch(function(){});
  function hex(buf){return [].map.call(new Uint8Array(buf),function(b){return ('0'+b.toString(16)).slice(-2);}).join('');}
  function build(slug){
    if(urls[slug])return Promise.resolve(urls[slug]);
    if(busy[slug])return busy[slug];
    busy[slug]=getMan().then(function(m){
      var key=m[slug]?slug:slug.replace(/-v\d+$/,'');var e=m[key];if(!e)throw new Error('missing');
      var ps=[];for(var i=1;i<=e.parts;i++)ps.push(fetch('data/training-media/'+key+'.b64.'+i).then(function(r){return r.text();}));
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
  function fallback(v,slug,savedOnly){
    if(v.__pieces)return;v.__pieces=1;
    var ph=v.parentNode.querySelector('.tx-ph');if(ph)ph.textContent='...';
    var s0=v.src;
    var fromSaved=(s0&&window.caches)?caches.open('german-media-v1').then(function(c){return c.match(s0);}).then(function(r){if(!r)throw 0;return r.blob();}).then(function(b){if(!b.size)throw 0;return URL.createObjectURL(new Blob([b],{type:'video/mp4'}));}):Promise.reject();
    fromSaved.catch(function(){if(savedOnly)throw 1;return build(slug);}).then(function(u){
      v.removeAttribute('src');v.src=u;try{v.load();}catch(e){}
      if(ph)ph.textContent='';
      var p=v.play();if(p&&p.catch)p.catch(function(){});
    }).catch(function(){v.__pieces=0;if(ph)ph.textContent=savedOnly?'':'Video unavailable';});
  }
  function play(v){
    var slug=v.getAttribute('data-slug');
    if(v.src&&!v.__pieces){
      if(navigator.onLine===false){fallback(v,slug);return;}
      if(!v.__eh){v.__eh=1;v.addEventListener('error',function(){fallback(v,slug);});}
      var p=v.play();if(p&&p.catch)p.catch(function(){});
      setTimeout(function(){if(!v.__pieces&&v.readyState<2&&!v.error&&v.src&&!/^blob:/.test(v.currentSrc||v.src))fallback(v,slug,true);},4000);return;
    }
    if(v.src){var p2=v.play();if(p2&&p2.catch)p2.catch(function(){});return;}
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

  /* ---- local header-title fix: sitenav renders "Home" on these routes ---- */
  var applying=false;
  function fixTitle(){
    var b=document.body;if(!b)return;
    var t=b.getAttribute('data-title-en')||'';if(!t)return;
    var ht=document.querySelector('.hdr .ht');
    applying=true;
    if(ht&&ht.textContent!==t)ht.textContent=t;
    if(document.title!==t)document.title=t;
    applying=false;
  }
  var fixRaf=0;
  new MutationObserver(function(){
    if(applying||fixRaf)return;
    fixRaf=requestAnimationFrame(function(){fixRaf=0;fixTitle();});
  }).observe(document.body,{childList:true,subtree:true});
  fixTitle();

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

// Canonical library landing moved to /training/ - correct stale detail back links at load.
document.addEventListener('DOMContentLoaded', function () {
  document.querySelectorAll('a[href="training/library/"]').forEach(function (a) { a.setAttribute('href', 'training/'); });
});

/* ---- sets / reps / level weights panel (data: [sets, reps, [beginner, intermediate, advanced] kg per dumbbell]) ---- */
(function () {
  var SR = {"alternating-dumbbell-bench-press":[3,8,[10,16,18]],"arnold-dumbbell-press":[3,8,[9,12,16]],"around-the-worlds":[3,8,[8,10,12]],"biceps-curl-to-shoulder-press":[3,8,[8,10,12]],"bird-dog-rows":[3,8,[7,8,10]],"concentration-curl":[2,12,[9,12,14]],"cross-body-hammer-curls":[3,8,[7,9,10]],"double-dumbbell-hang-snatch":[3,8,[9,12,14]],"double-dumbbell-power-snatch":[3,8,[9,12,14]],"dumbbell-back-fly":[3,8,[7,9,10]],"dumbbell-bench-press":[3,8,[10,16,20]],"dumbbell-bent-over-reverse-fly":[3,8,[7,8,10]],"dumbbell-bent-over-row":[3,10,[9,14,16]],"dumbbell-bicep-curl":[3,8,[9,12,14]],"dumbbell-bulgarian-split-jumps":[3,8,[10,14,16]],"dumbbell-bulgarian-split-squat":[3,8,[9,12,14]],"dumbbell-calf-raise-to-high-pull":[3,8,[9,12,14]],"dumbbell-calf-raise-to-shrug":[3,8,[12,16,18]],"dumbbell-clean":[3,8,[8,10,12]],"dumbbell-cuban-shoulder-rotations":[3,8,[6,7,8]],"dumbbell-curtsy-lunge":[3,8,[9,12,14]],"dumbbell-decline-bench-press":[3,8,[10,16,20]],"dumbbell-decline-fly":[3,8,[8,12,14]],"dumbbell-deficit-reverse-lunge":[3,null,null],"dumbbell-drag-curl":[3,8,[7,8,10]],"dumbbell-drag-pause-curl":[3,8,[7,8,10]],"dumbbell-fire-hydrant-circle":[3,8,[7,9,10]],"dumbbell-floor-press":[2,12,[10,14,18]],"dumbbell-fly":[3,10,[8,10,12]],"dumbbell-front-raise":[5,5,[6,7,8]],"dumbbell-glute-bridge":[3,null,null],"dumbbell-goblet-squat":[3,8,[9,14,16]],"dumbbell-good-morning":[3,8,[9,14,16]],"dumbbell-halo-to-oblique-crunch":[3,8,[7,8,10]],"dumbbell-hammer-pause-curl":[3,8,[7,8,10]],"dumbbell-hang-power-clean":[3,8,[8,12,14]],"dumbbell-hang-snatch":[3,8,[8,9,10]],"dumbbell-hanging-lateral-raise":[3,8,[6,7,8]],"dumbbell-hip-thrust":[3,8,[9,10,12]],"dumbbell-incline-bench-press":[3,8,[12,16,20]],"dumbbell-incline-fly":[3,8,[9,12,16]],"dumbbell-kickbacks":[3,12,[7,8,10]],"dumbbell-kneel-to-stand":[3,null,null],"dumbbell-larson-press":[3,8,[10,12,16]],"dumbbell-lateral-raise-to-front-raise":[3,8,[6,7,8]],"dumbbell-lateral-raise":[3,8,[6,7,8]],"dumbbell-lunge":[2,6,[9,12,14]],"dumbbell-no-money-curls":[3,8,[7,8,10]],"dumbbell-overhead-kneel-to-stand":[3,8,[7,10,12]],"dumbbell-pause-curl":[3,8,[7,8,10]],"dumbbell-preacher-curls":[3,8,[7,9,10]],"dumbbell-pull-over":[3,8,[9,12,14]],"dumbbell-punches":[3,8,[6,8,9]],"dumbbell-rear-delt-raise":[3,8,[6,7,9]],"dumbbell-romanian-deadlift-to-bent-over-row":[3,8,[8,12,14]],"dumbbell-romanian-deadlift-to-calf-raise":[3,8,[10,16,18]],"dumbbell-romanian-deadlift-to-high-pull":[3,8,[9,12,14]],"dumbbell-romanian-deadlift-to-shrug":[3,8,[10,14,16]],"dumbbell-romanian-deadlift":[3,10,[10,14,16]],"dumbbell-row":[5,5,[12,16,20]],"dumbbell-seated-hammer-curl-to-front-press":[3,8,[10,14,16]],"dumbbell-seated-single-arm-shoulder-press":[3,8,[10,12,14]],"dumbbell-shoulder-press":[3,8,[9,14,16]],"dumbbell-shoulder-raise":[5,5,[6,7,8]],"dumbbell-shrug":[3,8,[12,18,25]],"dumbbell-side-bend":[3,10,[10,14,16]],"dumbbell-skullcrusher":[3,12,[8,10,12]],"dumbbell-snatch":[3,8,[9,14,16]],"dumbbell-squat-to-shoulder-press":[3,8,[7,10,12]],"dumbbell-squat":[3,8,[8,12,14]],"dumbbell-squeeze-press":[3,8,[10,14,18]],"dumbbell-standing-front-press":[3,8,[7,9,12]],"dumbbell-standing-hammer-curl-to-front-press":[3,8,[8,12,14]],"dumbbell-standing-single-arm-front-press":[3,8,[10,12,14]],"dumbbell-step-up":[3,8,[10,12,16]],"dumbbell-stiff-legged-deadlift":[3,8,[10,14,16]],"dumbbell-sumo-squat":[3,8,[10,14,16]],"dumbbell-superman":[3,10,[3,3,4]],"dumbbell-thruster":[3,8,[9,12,14]],"dumbbell-toe-walks":[3,null,null],"dumbbell-tricep-extension":[3,8,[8,10,12]],"dumbbell-underhand-front-raise":[3,8,[6,7,8]],"dumbbell-upright-row":[3,8,[9,12,16]],"dumbbell-v-sit-cross-jab":[3,8,[7,8,10]],"dumbbell-walking-lunge":[3,8,[9,12,14]],"dumbbell-wide-curls":[3,8,[7,8,10]],"elbows-out-bent-over-dumbbell-row":[3,8,[6,7,9]],"hammer-curls":[3,8,[9,12,14]],"incline-dumbbell-curl":[3,8,[8,10,12]],"incline-dumbbell-row":[3,8,[10,14,18]],"incline-dumbbell-squeeze-press":[3,8,[10,14,18]],"incline-hammer-curl":[3,8,[8,10,12]],"incline-svend-press":[3,8,[10,14,18]],"iron-cross":[3,8,[5,6,7]],"leg-raise-with-dumbbell-pull-over":[3,8,[9,12,14]],"overhead-dumbbell-lunge":[3,8,[8,10,12]],"palms-down-dumbbell-wrist-curl":[3,8,[6,8,9]],"palms-up-dumbbell-wrist-curl":[3,8,[6,8,9]],"plank-with-dumbbell-pull-through":[3,10,[8,10,12]],"renegade-row":[3,8,[9,12,14]],"reverse-dumbbell-curl":[3,8,[6,7,9]],"seated-dumbbell-calf-raise":[3,8,[10,12,14]],"seated-dumbbell-curl":[3,8,[7,9,10]],"seated-dumbbell-front-press":[3,8,[9,12,16]],"seated-dumbbell-one-leg-calf-raise":[3,8,[10,14,16]],"seated-dumbbell-rear-delt-raise":[3,8,[7,8,10]],"seated-single-arm-dumbbell-front-press":[3,8,[10,12,14]],"seated-tricep-press":[3,12,[9,14,16]],"side-laterals-to-front-raise":[3,8,[6,7,8]],"single-arm-dumbbell-tricep-extension":[3,8,[8,10,12]],"single-arm-farmer-walk":[3,null,null],"single-arm-floor-press":[3,8,[9,12,16]],"single-arm-overhead-dumbbell-lunge":[3,8,[9,10,12]],"single-arm-overhead-press":[3,8,[9,12,14]],"single-arm-preacher-curl":[3,8,[7,10,12]],"single-arm-reverse-dumbbell-curl":[3,8,[7,9,10]],"single-dumbbell-power-clean-and-jerk":[3,8,[8,10,12]],"single-dumbbell-power-clean":[3,8,[9,14,16]],"single-dumbbell-sumo-squat":[3,8,[9,12,14]],"single-leg-romanian-deadlift":[3,8,[9,12,14]],"spider-curls":[3,8,[8,10,12]],"standing-arnold-press":[3,8,[9,12,16]],"standing-dumbbell-calf-raise":[3,8,[9,12,16]],"standing-dumbbell-shoulder-press":[3,8,[7,9,12]],"standing-dumbbell-tricep-extension":[3,8,[8,10,14]],"standing-single-arm-dumbbell-shoulder-press":[3,8,[10,12,14]],"step-up-to-deficit-reverse-lunge":[3,null,null],"tate-press":[3,8,[9,12,16]],"underhand-rear-delt-raise":[3,8,[6,7,9]],"waiter-curls":[3,8,[7,8,10]],"zottman-curl":[3,8,[6,7,9]],"zottman-preacher-curl":[3,8,[6,8,10]]};
  var parts = location.pathname.replace(/\/+$/, '').split('/');
  var last = parts.pop() || '';
  if (/^index(\.html)?$/.test(last)) last = parts.pop() || '';
  var slug = last.replace(/\.html$/, '');
  var d = SR[slug];
  if (!d) return;
  function panel(pop) {
    var h = '';
    if (d[0] || d[1]) {
      h += '<div class="sr-row">';
      if (d[0]) h += '<span class="sr-chip"><b>' + d[0] + '</b> sets</span>';
      if (d[1]) h += '<span class="sr-chip"><b>' + d[1] + '</b> reps</span>';
      h += '</div>';
    }
    if (d[1] && d[1] !== 8 && d[2]) h += '<p class="sr-cap">Weights for 8 reps</p>';
    h += '<div class="sr-row sr-wrow">';
    ['Beginner', 'Intermediate', 'Advanced'].forEach(function (n, i) {
      var w = d[2] && d[2][i];
      h += w ? '<span class="sr-chip">' + n + ' <b>' + w + ' kg</b></span>'
             : '<span class="sr-chip sr-na" aria-label="' + n + ', not available">' + n + ' <b>N/A</b></span>';
    });
    var el = document.createElement('div');
    el.className = 'sr-panel' + (pop ? ' sr-panel-pop' : '');
    el.innerHTML = h + '</div>';
    return el;
  }
  function ensure() {
    var card = document.querySelector('.xd-top .tx-card');
    var h1 = document.querySelector('main.tx h1');
    if (!card || !h1 || card.querySelector('.sr-panel')) return;
    card.appendChild(panel(false));
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'sr-info'; b.setAttribute('aria-label', 'Sets and reps for this exercise'); b.textContent = 'i';
    h1.appendChild(document.createTextNode(' ')); h1.appendChild(b);
    var old = document.querySelector('.sr-pop'); if (old) old.remove();
    var pop = document.createElement('div');
    pop.className = 'sr-pop'; pop.hidden = true;
    var box = document.createElement('div');
    box.className = 'sr-box'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Sets and reps');
    var x = document.createElement('button');
    x.type = 'button'; x.className = 'sr-x'; x.setAttribute('aria-label', 'Close'); x.textContent = '\u00d7';
    var t = document.createElement('p');
    t.className = 'sr-title'; t.textContent = (h1.firstChild && h1.firstChild.textContent || '').trim();
    box.appendChild(x); box.appendChild(t); box.appendChild(panel(true)); pop.appendChild(box);
    document.body.appendChild(pop);
    b.addEventListener('click', function () { pop.hidden = false; });
    x.addEventListener('click', function () { pop.hidden = true; });
    pop.addEventListener('click', function (e) { if (e.target === pop) pop.hidden = true; });
  }
  var raf = 0;
  function sched() { if (raf) return; raf = requestAnimationFrame(function () { raf = 0; ensure(); }); }
  ensure();
  new MutationObserver(sched).observe(document.body, { childList: true, subtree: true });
})();
