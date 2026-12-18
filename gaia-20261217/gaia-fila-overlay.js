/* gaia-fila-v1 START dashboards+mobile+voz */
(function(){try{if(window.__gaiaFila)return;window.__gaiaFila=1;
var lang=new URLSearchParams(location.search).get('lang')==='en'?'en':'pt';
window.__gaiaVoice={lang:lang,pt:'pf_dora',en:'af_heart',voice:lang==='en'?'af_heart':'pf_dora'};
var css=document.createElement('style');css.id='gaia-fila-v1-css';css.textContent=`
html[data-theme="light"] :is(.card,.panel,[class*=card],[class*=panel]){color:#141414}
html[data-theme="light"] :is(h1,h2,h3){color:#0b0b0b!important}
.card:empty,.panel:empty{min-height:0!important;height:auto!important}
section[id],main{scroll-margin-top:96px}
[class*=workspace]{position:static!important;max-width:100%}
[class*=suggest] :is(p,span,button){opacity:1}
#gaia-seletor-unico{white-space:nowrap;max-width:calc(100vw - 24px)}
#gaia-seletor-unico [aria-pressed="true"]{font-weight:800;text-decoration:underline}
@media (max-width:768px){html,body{overflow-x:hidden}
#gaia-lang-static,.gx-lang,#gaia-seletor-unico{position:fixed!important;top:10px;right:12px;left:auto;max-width:calc(100vw - 24px);white-space:nowrap;z-index:9999}
button,a.btn{min-height:44px;min-width:44px}
.dashboard-grid,.cliente-grid,.admin-grid{grid-template-columns:1fr!important;gap:12px}
table{display:block;overflow-x:auto;-webkit-overflow-scrolling:touch}
h1{font-size:clamp(28px,8vw,40px);line-height:1.1}canvas{max-width:100vw}.hero-3d{height:100svh;min-height:520px}}
@media (prefers-reduced-motion:reduce){*{animation-duration:.01ms!important;transition-duration:.01ms!important}}`;
document.head.appendChild(css);
function apply(){
 document.querySelectorAll('a[href^="/"]').forEach(function(a){try{var u=new URL(a.href,location.origin);if(!u.searchParams.get('lang')){u.searchParams.set('lang',lang);a.href=u.pathname+u.search+u.hash}}catch(e){}});
 var lum=function(c){var m=(c||'').match(/\d+/g);if(!m)return 0;return .2126*m[0]+.7152*m[1]+.0722*m[2]};
 document.querySelectorAll('h1,h2,h3,h4,p,li,a,button,span').forEach(function(el){if(el.dataset.gfila||!el.textContent.trim())return;el.dataset.gfila=1;var s=getComputedStyle(el),bg=s.backgroundColor;if(bg&&bg!=='rgba(0, 0, 0, 0)'&&Math.abs(lum(s.color)-lum(bg))<60)el.style.color=lum(bg)>140?'#111':'#f5f5f5';});
 document.querySelectorAll('i,span').forEach(function(el){if(/^[\uE000-\uF8FF\uFFFD\s]+$/.test(el.textContent||'')&&el.children.length===0){el.setAttribute('aria-hidden','true');el.textContent='';}});
 var logged=/session|auth|token/i.test(document.cookie);try{logged=logged||!!localStorage.getItem('gaia_session')}catch(e){}
 if(!logged)document.querySelectorAll('button,a').forEach(function(el){if(/exportar|excluir.*dados|export|delete.*data/i.test(el.textContent))el.style.display='none';});
 document.querySelectorAll('button,[role=button]').forEach(function(el){var t=(el.textContent||'')+' '+(el.getAttribute('aria-label')||'');if(/microfone|microphone|🎤/i.test(t))el.setAttribute('aria-label',lang==='en'?'Microphone':'Microfone');});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',apply);else apply();
setTimeout(apply,800);setTimeout(apply,2500);
}catch(e){}})();
/* gaia-fila-v1 END */