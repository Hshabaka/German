(function(){
'use strict';
var BASE=(function(){var s=document.currentScript&&document.currentScript.src;return s?s.replace(/js\/pdf-b64\.js.*$/,''):location.origin+'/Jarvis/';})();
var manifest=null,toast=null,timer=null;
function say(msg,kind){
  if(!toast){toast=document.createElement('div');toast.setAttribute('role','status');toast.setAttribute('aria-live','polite');
    var s=toast.style;s.position='fixed';s.left='12px';s.right='12px';s.bottom='16px';s.zIndex='99999';s.padding='12px 14px';s.borderRadius='12px';s.font='600 15px/1.35 system-ui,sans-serif';s.textAlign='center';s.boxShadow='0 6px 24px rgba(0,0,0,.25)';
    document.body.appendChild(toast);}
  toast.textContent=msg;toast.style.background=kind==='err'?'#7f1d1d':'#0f172a';toast.style.color='#fff';toast.style.display='block';
  clearTimeout(timer);if(kind!=='busy')timer=setTimeout(function(){toast.style.display='none';},kind==='err'?7000:2500);
}
function hideToast(){clearTimeout(timer);if(toast)toast.style.display='none';}
function hex(buf){var a=new Uint8Array(buf),o='';for(var i=0;i<a.length;i++)o+=(a[i]<16?'0':'')+a[i].toString(16);return o;}
function getManifest(){
  if(manifest)return Promise.resolve(manifest);
  return fetch(BASE+'data/pdf-manifest.json').then(function(r){if(!r.ok)throw new Error('manifest '+r.status);return r.json();}).then(function(m){manifest=m;return m;});
}
function keyOf(href){var m=String(href).match(/pdf\/((?:a1|a2|b1)\/[A-Za-z0-9._-]+)\.pdf(?:[?#].*)?$/);return m?m[1]:null;}
function build(key){
  if(key.indexOf('a1/')===0){return fetch(BASE+'pdf/'+key+'.pdf').then(function(r){if(!r.ok)throw new Error('file '+r.status);return r.arrayBuffer();}).then(function(ab){var u=new Uint8Array(ab);if(String.fromCharCode(u[0],u[1],u[2],u[3],u[4])!=='%PDF-')throw new Error('not a PDF');return new Blob([u],{type:'application/pdf'});});}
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
var panel=null,curUrl=null,pdfjs=null;
function closePanel(){if(panel){panel.remove();panel=null;}if(curUrl){var u=curUrl;curUrl=null;setTimeout(function(){URL.revokeObjectURL(u);},60000);}document.documentElement.style.overflow='';}
function el(t,css,txt){var e=document.createElement(t);e.style.cssText=css||'';if(txt)e.textContent=txt;return e;}
function fetchParts(base,n){var r=[];for(var i=1;i<=n;i++)r.push(fetch(BASE+base+'-'+i+'.txt').then(function(x){if(!x.ok)throw new Error('viewer file '+x.status);return x.text().then(function(t){return t.replace(/\n$/,'');});}));return Promise.all(r).then(function(a){return a.join('');});}
function inject(code){var s=document.createElement('script');s.text=code;document.head.appendChild(s);s.remove();}
function loadScript(u){return new Promise(function(res,rej){var s=document.createElement('script');s.src=u;s.onload=function(){res();};s.onerror=function(){rej(new Error('viewer script'));};document.head.appendChild(s);});}
/* Preferred: real script files, which work under a Content-Security-Policy without 'unsafe-inline' (so the page can be opened by the in-page router). Fallback: the old chunked text parts run as inline scripts. */
function loadPdfjs(){
  if(pdfjs)return Promise.resolve(pdfjs);
  return loadScript(BASE+'js/pdfjs/lib.js').then(function(){return loadScript(BASE+'js/pdfjs/worker.js');}).then(function(){
    var lib=window['pdfjs-lib'],wk=window['pdfjs-worker'];
    if(!lib||!wk)throw new Error('viewer init');
    window.pdfjsWorker=wk;lib.GlobalWorkerOptions.workerSrc=BASE+'js/pdfjs/worker.js';
    pdfjs=lib;return lib;
  }).catch(function(){return loadPdfjsInline();});
}
function loadPdfjsInline(){
  if(pdfjs)return Promise.resolve(pdfjs);
  return Promise.all([fetchParts('js/pdfjs/lib',3),fetchParts('js/pdfjs/worker',6)]).then(function(c){
    inject(c[0]);inject(c[1]);
    var lib=window['pdfjs-lib'],wk=window['pdfjs-worker'];
    if(!lib||!wk)throw new Error('viewer init');
    window.pdfjsWorker=wk;lib.GlobalWorkerOptions.workerSrc=BASE+'js/pdfjs/worker-1.txt';
    pdfjs=lib;return lib;
  });
}
function renderInto(host,bytes){
  return loadPdfjs().then(function(lib){
    return lib.getDocument({data:bytes.slice(),isEvalSupported:false,useSystemFonts:false}).promise;
  }).then(function(doc){
    var w=Math.max(260,Math.min(host.clientWidth-16,900)),dpr=Math.min(window.devicePixelRatio||1,2),chain=Promise.resolve();
    function page(n){return doc.getPage(n).then(function(pg){
      var v1=pg.getViewport({scale:1}),sc=w/v1.width,vp=pg.getViewport({scale:sc*dpr});
      var c=document.createElement('canvas');c.width=Math.floor(vp.width);c.height=Math.floor(vp.height);
      c.style.cssText='display:block;margin:0 auto 10px;background:#fff;width:'+Math.floor(vp.width/dpr)+'px;height:'+Math.floor(vp.height/dpr)+'px;max-width:100%';
      c.setAttribute('role','img');c.setAttribute('aria-label','PDF page '+n+' of '+doc.numPages);
      host.appendChild(c);return pg.render({canvasContext:c.getContext('2d'),viewport:vp}).promise;});}
    for(var n=1;n<=doc.numPages;n++)(function(n){chain=chain.then(function(){return page(n);});})(n);
    return chain.then(function(){return doc.numPages;});
  });
}
function show(blob,name,bytes){
  closePanel();var url=curUrl=URL.createObjectURL(blob);var fname=(name||'document')+'.pdf';
  panel=el('div','position:fixed;inset:0;z-index:99998;background:#0f172a;display:flex;flex-direction:column');
  panel.setAttribute('role','dialog');panel.setAttribute('aria-label','PDF');
  var bar=el('div','display:flex;gap:8px;align-items:center;padding:8px 10px;flex:none');
  var bs='flex:1;min-height:44px;padding:0 12px;border:0;border-radius:10px;background:#e2e8f0;color:#0f172a;font:600 15px system-ui,sans-serif;text-align:center;text-decoration:none;display:flex;align-items:center;justify-content:center';
  var close=el('button',bs,'Close');close.type='button';close.onclick=closePanel;
  var openA=el('a',bs,'Open');openA.href=url;openA.target='_blank';openA.rel='noopener';
  var dl=el('a',bs,'Download');dl.href=url;dl.download=fname;
  bar.appendChild(close);bar.appendChild(openA);bar.appendChild(dl);
  var host=el('div','flex:1;overflow:auto;-webkit-overflow-scrolling:touch;padding:8px 8px 24px');
  host.id='pdf-pages';
  var msg=el('div','padding:16px;color:#e2e8f0;font:600 15px/1.5 system-ui,sans-serif;text-align:center','Loading pages...');host.appendChild(msg);
  panel.appendChild(bar);panel.appendChild(host);document.body.appendChild(panel);document.documentElement.style.overflow='hidden';
  var mine=panel;
  renderInto(host,bytes).then(function(n){if(panel===mine){msg.remove();host.setAttribute('data-pages',String(n));}})
  .catch(function(e){if(panel===mine)msg.textContent='Could not show the pages here ('+e.message+'). Use Open or Download.';});
}
function open(key,name){
  say('Preparing PDF...','busy');
  return build(key).then(function(b){return b.arrayBuffer().then(function(ab){hideToast();show(b,name||key.split('/').pop(),new Uint8Array(ab));return true;});})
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
