(function(){
  /* ---- videos (same chunked-manifest pipeline as the training page; elements with a direct src play as-is) ---- */
  var vids=[].slice.call(document.querySelectorAll('.tx-video video'));
  var man=null,manP=null,urls={},busy={};
  function getMan(){
    if(man)return Promise.resolve(man);
    if(!manP)manP=fetch('data/training-media.json').then(function(r){return r.json();}).then(function(j){man=j;return j;});
    return manP;
  }
  fetch('data/training-posters.json').then(function(r){return r.ok?r.json():{};}).then(function(p){
    vids.forEach(function(v){var sg=v.getAttribute('data-slug');var u=p[sg]||p[sg.replace(/-v\d+$/,'')];if(u)v.setAttribute('poster',u);});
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
