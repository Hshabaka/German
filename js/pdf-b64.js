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
var panel=null,curUrl=null;
function closePanel(){if(panel){panel.remove();panel=null;}if(curUrl){var u=curUrl;curUrl=null;setTimeout(function(){URL.revokeObjectURL(u);},60000);}document.documentElement.style.overflow='';}
function el(t,css,txt){var e=document.createElement(t);e.style.cssText=css||'';if(txt)e.textContent=txt;return e;}
function show(blob,name){
  closePanel();var url=curUrl=URL.createObjectURL(blob);var fname=(name||'document')+'.pdf';
  panel=el('div','position:fixed;inset:0;z-index:99998;background:#0f172a;display:flex;flex-direction:column');
  panel.setAttribute('role','dialog');panel.setAttribute('aria-label','PDF');
  var bar=el('div','display:flex;gap:8px;align-items:center;padding:8px 10px;flex:none');
  var bs='flex:1;min-height:44px;padding:0 12px;border:0;border-radius:10px;background:#e2e8f0;color:#0f172a;font:600 15px system-ui,sans-serif;text-align:center;text-decoration:none;display:flex;align-items:center;justify-content:center';
  var close=el('button',bs,'Close');close.type='button';close.onclick=closePanel;
  var openA=el('a',bs,'Open');openA.href=url;openA.target='_blank';openA.rel='noopener';
  var dl=el('a',bs,'Download');dl.href=url;dl.download=fname;
  bar.appendChild(close);bar.appendChild(openA);bar.appendChild(dl);
  var msg=el('div','flex:1;display:flex;align-items:center;justify-content:center;padding:24px;color:#e2e8f0;font:600 17px/1.5 system-ui,sans-serif;text-align:center','PDF ready. Tap Open to view it, or Download to save it. '+fname);
  panel.appendChild(bar);panel.appendChild(msg);document.body.appendChild(panel);document.documentElement.style.overflow='hidden';
}
function open(key,name){
  say('Preparing PDF...','busy');
  return build(key).then(function(blob){say('PDF ready','ok');show(blob,name||key.split('/').pop());return true;})
  .catch(function(e){say('Could not open this PDF ('+e.message+'). Check the connection and try again.','err');return false;});
}
document.addEventListener('click',function(ev){
  var a=ev.target.closest&&ev.target.closest('a[href]');if(!a)return;
  var k=keyOf(a.getAttribute('href'));if(!k)return;
  if(ev.button||ev.metaKey||ev.ctrlKey||ev.shiftKey)return;
  ev.preventDefault();open(k,(a.textContent||'').trim().replace(/[^\w.-]+/g,'_').slice(0,60)||null);
});
window.PdfB64={open:open,build:build,keyOf:keyOf};
})();
