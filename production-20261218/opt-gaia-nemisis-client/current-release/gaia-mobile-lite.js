/*pendencias2 mobile-lite home*/(function(){var en=(new URLSearchParams(location.search).get('lang')==='en')||(document.documentElement.lang||'').toLowerCase().indexOf('en')===0;function r(){var root=document.getElementById('root')||document.body;var links=[['/tax'+(en?'?lang=en':''),'GAIA TAX'],['/tax/planos',en?'Plans':'Planos'],['/cadastro.html',en?'Create account':'Criar conta'],['/cliente.html',en?'Client area':'Area do Cliente'],['/pandora-one','Pandora One'],['/assinaturas',en?'Subscriptions':'Assinaturas']];root.innerHTML='<main style="font-family:system-ui;background:#05070d;color:#fff;min-height:100vh;padding:28px 20px;box-sizing:border-box"><p style="color:#f5b301;font-weight:700">GAIA NEMISIS</p><h1>'+(en?'3D Corporate Intelligence, TAX and Pandora One':'Inteligencia Corporativa 3D, TAX e Pandora One')+'</h1><p style="color:#cbd5e1">'+(en?'Light mobile version for stability. Full 3D remains on desktop.':'Versao movel leve para estabilidade. O 3D completo continua no desktop.')+'</p><nav style="display:grid;gap:12px">'+links.map(function(x){return '<a href="'+x[0]+'" style="background:#111827;color:#fff;border:1px solid #334155;border-radius:14px;padding:16px;text-decoration:none;font-weight:700">'+x[1]+'</a>'}).join('')+'</nav><p><a style="color:#f5b301" href="/?lang=pt">PT</a> - <a style="color:#f5b301" href="/?lang=en">EN</a></p></main>';}if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',r);else r();})();
/* gpc6 2026-12-17: /planos PT->Mercado Pago (cadastro/tax), EN->Stripe, seletor persiste */
(function(){
if(window.__gpc6)return;window.__gpc6=1;
function norm(v){v=(v||'').toLowerCase();return v.indexOf('en')===0?'en':(v.indexOf('pt')===0?'pt':null);}
function stored(){try{return norm(localStorage.getItem('gaia_lang'));}catch(e){return null;}}
function qlang(){try{return norm(new URLSearchParams(location.search).get('lang'));}catch(e){return null;}}
function lang(){return qlang()||stored()||norm(document.documentElement.lang)||'pt';}
function persist(l){if(!l)return;try{localStorage.setItem('gaia_lang',l);}catch(e){}try{document.cookie='gaia_lang='+l+';path=/;max-age=31536000;SameSite=Lax';}catch(e){}document.documentElement.lang=(l==='en'?'en':'pt-BR');}
var q=qlang(),st=stored();
if(q){persist(q);}
else if(st){persist(st);try{if(!sessionStorage.getItem('gpc6redir')){sessionStorage.setItem('gpc6redir','1');var u=new URL(location.href);u.searchParams.set('lang',st);location.replace(u.toString());return;}}catch(e){}}
document.addEventListener('click',function(ev){var t=ev.target.closest?ev.target.closest('a,button,[data-lang],[role=button]'):null;if(!t)return;var l=norm(t.getAttribute&&t.getAttribute('data-lang'));if(!l&&t.href){try{l=norm(new URL(t.href).searchParams.get('lang'));}catch(e){}}if(!l){var tx=(t.textContent||'').trim().toUpperCase();if(tx==='PT'||tx==='PT-BR')l='pt';if(tx==='EN'||tx==='EN-US'||tx==='ENGLISH')l='en';}if(l){persist(l);setTimeout(apply,300);setTimeout(apply,1200);}},true);
function slug(s){return (s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,40);}
function apply(){
 if(!/\/planos\/?$/.test(location.pathname))return;
 var l=lang();persist(l);
 var walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),nodes=[];
 while(walker.nextNode())nodes.push(walker.currentNode);
 nodes.forEach(function(n){if(l==='pt'&&/Stripe/.test(n.nodeValue))n.nodeValue=n.nodeValue.replace(/Stripe/g,'Mercado Pago');if(l==='en'&&/Mercado Pago/.test(n.nodeValue))n.nodeValue=n.nodeValue.replace(/Mercado Pago/g,'Stripe');});
 if(l!=='pt')return;
 document.querySelectorAll('a[href*="buy.stripe.com"],a[href*="checkout.stripe.com"]').forEach(function(a){
  var card=a.closest('article,section,li,div');var tx=card?(card.textContent||''):'';
  var isTax=/tax/i.test(tx);
  var name=slug((tx.match(/(Tax [A-Za-z]+|Nemisis [A-Za-z]+|Starter|Pro|Business|Enterprise|Essencial|Profissional|Empresarial)/)||['plano'])[0]);
  a.href=(isTax?'/tax':'/cadastro')+'?lang=pt&plano='+encodeURIComponent(name)+'&pagamento=mercadopago';
  a.removeAttribute('target');a.setAttribute('data-gpc6','mp');
 });
 document.querySelectorAll('a[href*="/cadastro"],a[href*="/tax"]').forEach(function(a){try{var u=new URL(a.href);u.searchParams.set('lang','pt');a.href=u.toString();}catch(e){}});
}
var n=0;var iv=setInterval(function(){apply();if(++n>40)clearInterval(iv);},700);
try{new MutationObserver(function(){apply();}).observe(document.documentElement,{childList:true,subtree:true});}catch(e){}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',apply);else apply();
})();
