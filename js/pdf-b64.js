(function(){
'use strict';
var BASE=(function(){var s=document.currentScript&&document.currentScript.src;return s?s.replace(/js\/pdf-b64\.js.*$/,''):location.origin+'/German/';})();
var manifest=null,toast=null,timer=null;
function say(msg,kind){
  if(!toast){toast=document.createElement('div');toast.setAttribute('role','status');toast.setAttribute('aria-live','polite');
    var s=toast.style;s.position='fixed';s.left='12px';s.right='12px';s.bottom='16px';s.zIndex='99999';s.padding='12px 14px';s.borderRadius='12px';s.font='600 15px/1.35 system-ui,sans-serif';s.textAlign='center';s.boxShadow='0 6px 24px rgba(0,0,0,.25)';
    document.body.appendChild(toast);}
  toast.textContent=msg;toast.style.background=kind==='err'?'#7f1d1d':'#0f172a';toast.style.color='#fff';toast.style.display='block';
  clearTimeout(timer);if(kind!=='busy')timer=setTimeout(function(){toast.style.display='none';},kind==='err'?7000:2500);
}
function hex(buf){var a=new Uint8Array(buf),o='';for(var i=0;i<a.length;i++)o+=(a[i]<16?'0':'')+a[i].toString(16);return o;}
function getManifest(){
  if(manifest)return Promise.resolve(manifest);
  return fetch(BASE+'data/pdf-manifest.json').then(function(r){if(!r.ok)throw new Error('manifest '+r.status);return r.json();}).then(function(m){manifest=m;return m;});
}
function keyOf(href){var m=String(href).match(/pdf\/((?:a2|b1)\/[A-Za-z0-9._-]+)\.pdf(?:[?#].*)?$/);return m?m[1]:null;}
function build(key){
  return getManifest().then(function(m){
    var meta=m[key];if(!meta)throw new Error('not in manifest');
    var np=meta.parts||1;var reqs=[];for(var pi=1;pi<=np;pi++){reqs.push(fetch(BASE+'pdf-b64/'+key+'.pdf.b64'+(np>1?'.'+pi:'')).then(function(r){if(!r.ok)throw new Error('file '+r.status);return r.text();}));}
    return Promise.all(reqs).then(function(ps){return ps.map(function(s){return s.trim();}).join('');}).then(function(t){
      var bin;try{bin=atob(t.trim());}catch(e){throw new Error('decode');}
      var u=new Uint8Array(bin.length);for(var i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
      if(u.length!==meta.bytes)throw new Error('size '+u.length+' vs '+meta.bytes);
      if(String.fromCharCode(u[0],u[1],u[2],u[3],u[4])!=='%PDF-')throw new Error('not a PDF');
      return crypto.subtle.digest('SHA-256',u).then(function(d){
        if(hex(d)!==meta.sha256)throw new Error('hash mismatch');
        return new Blob([u],{type:'application/pdf'});
      });
    });
  });
}
function open(key,name){
  var win=null;try{win=window.open('','_blank');}catch(e){}
  if(win){try{win.opener=null;win.document.title='PDF';win.document.body.textContent='Preparing PDF...';}catch(e){}}
  say('Preparing PDF...','busy');
  return build(key).then(function(blob){
    var url=URL.createObjectURL(blob);
    if(win&&!win.closed){win.location.href=url;say('PDF ready','ok');}
    else{var a=document.createElement('a');a.href=url;a.download=(name||key.split('/').pop())+'.pdf';document.body.appendChild(a);a.click();a.remove();say('PDF downloaded','ok');}
    setTimeout(function(){URL.revokeObjectURL(url);},120000);
    return true;
  }).catch(function(e){
    if(win&&!win.closed)try{win.close();}catch(x){}
    say('Could not open this PDF ('+e.message+'). Check the connection and try again.','err');return false;
  });
}
document.addEventListener('click',function(ev){
  var a=ev.target.closest&&ev.target.closest('a[href]');if(!a)return;
  var k=keyOf(a.getAttribute('href'));if(!k)return;
  if(ev.button||ev.metaKey||ev.ctrlKey||ev.shiftKey)return;
  ev.preventDefault();open(k,(a.textContent||'').trim().replace(/[^\w.-]+/g,'_').slice(0,60)||null);
});
window.PdfB64={open:open,build:build,keyOf:keyOf};
})();
