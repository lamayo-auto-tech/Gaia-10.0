/* gaia-canonical-v6 START */
(function(){try{if(window.__gaiaV6)return;window.__gaiaV6=1;
var q=new URLSearchParams(location.search),lang=q.get('lang');
if(lang!=='pt'&&lang!=='en'){try{lang=localStorage.getItem('gaia_lang')}catch(e){}}
if(lang!=='pt'&&lang!=='en')lang='pt';
function store(v){try{['gaia_lang','gaia-lang','gaia-lang-v1'].forEach(function(k){localStorage.setItem(k,v)})}catch(e){}
 try{document.cookie='gaia_lang='+v+';path=/;max-age=31536000;SameSite=Lax'}catch(e){}}
store(lang);document.documentElement.lang=lang==='en'?'en':'pt-BR';
var PLANS=[
[/\bstarter\b/i,'39,90','9.90','fZu7sN4Oa8iNbNN22EgnK0N'],
[/\bpro\b/i,'79,90','29.90','9B6dRb3K66aF0555eQgnK0O'],
[/\bstudio\b/i,'149,90','79.90','00w9AV4OaeHb199cHignK0P'],
[/\bindividual\b/i,'49,90','9.90','bJe6oJa8u8iN6ttePqgnK0U'],
[/contador|accountant/i,'99,90','19.90','28EcN7bcy9mR6tt22EgnK0V'],
[/advocacia|law\s*firm/i,'149,90','29.90','3cI5kF94qbuZ3hh6iUgnK0W'],
[/escrit(?:Ã³|o)rio|\boffice\b/i,'299,90','59.90','dRm7sN6Wi56B8BB36IgnK0X'],
[/empresarial|enterprise|corporate/i,'599,90','119.90','dRm7sNbcy7eJcRRbDegnK0Y']];
var SERVICES=[
[/legendas|social captions/i,'19,90','5.90'],[/calend[Ã¡a]rio|content calendar/i,'39,90','9.90'],
[/auditoria.*perfil|profile audit/i,'49,90','14.90'],[/relat[Ã³o]rio.*campanha|campaign performance report/i,'29,90','8.90'],
[/site profissional|professional website/i,'997,00','299.00'],[/landing/i,'497,00','149.00'],
[/loja|online store|e-?commerce/i,'2.497,00','749.00'],[/sistema web|web system/i,'3.500,00','999.00'],
[/e-?book/i,'197,00','59.00'],[/pdf/i,'97,00','29.00'],[/planilha|spreadsheet/i,'197,00','59.00'],
[/design|identidade visual|visual identity/i,'197,00','59.00'],[/automa[Ã§c][Ã£a]o de processos|process automation/i,'797,00','239.00'],
[/reda[Ã§c][Ã£a]o comercial|commercial copywriting/i,'147,00','44.00'],[/configura[Ã§c][Ã£a]o.*campanha|assisted campaign|campaign setup/i,'99,90','29.90']];
var DICT=[
["InteligÃªncia Corporativa","Corporate Intelligence"],["InteligÃªncia tributÃ¡ria e automaÃ§Ã£o para o seu escritÃ³rio","Tax intelligence and automation for your firm"],
["GAIA TAX, Pandora e agentes de IA em uma Ãºnica plataforma.","GAIA TAX, Pandora and AI agents in a single platform."],
["agentes de IA em uma Ãºnica plataforma","AI agents on a single platform"],["Criar conta grÃ¡tis","Create free account"],["Criar Conta","Create Account"],
["Ver planos","View plans"],["ComeÃ§ar agora","Get started"],["Saiba mais","Learn more"],["Explorar livremente","Explore freely"],
["InteligÃªncia corporativa moldada em","Corporate intelligence shaped by"],["precisÃ£o e execuÃ§Ã£o.","precision and execution."],
["01 Â· ECOSSISTEMA AUTÃNOMO EM ESCALA REAL","01 Â· AUTONOMOUS ECOSYSTEM AT REAL SCALE"],["Agentes Operacionais","Operational Agents"],
["Motores Fiscais","Tax Engines"],["10 chamadas grÃ¡tis","10 free calls"],["Planos Studio","Studio Plans"],["Baixar App","Download App"],
["Som ativo","Sound on"],["Som mudo","Sound off"],["Ativar som","Enable sound"],["Desativar som","Disable sound"],["Som","Sound"],
["Assinar GAIA TAX","Subscribe to GAIA TAX"],["Abrir Workspace TributÃ¡rio","Open Tax Workspace"],["Termos de Uso","Terms of Use"],
["PolÃ­tica de Privacidade (LGPD)","Privacy Policy (LGPD)"],["Ativar plano gratuito","Activate free plan"],["Entrar","Sign in"],
["Cadastrar","Sign up"],["Cadastro","Sign up"],["Ãrea do Cliente","Client Area"],["Ãrea do cliente","Client area"],
["Assinaturas","Subscriptions"],["Planos","Plans"],["Agentes","Agents"],["AutomaÃ§Ã£o","Automation"],["Auditoria","Audit"],
["InteligÃªncia tributÃ¡ria","Tax intelligence"],["Pular","Skip"],["Continuar","Continue"],["Falar no WhatsApp","Chat on WhatsApp"],
["Conhecer a GAIA NEMESIS","Discover GAIA NEMESIS"],["Conhecer o GAIA TAX","Discover GAIA TAX"],["Assinar","Subscribe"],
["Sua Gaia hoje","Your Gaia today"],["Meus pedidos","My orders"],["Meus projetos","My projects"],["ADMINISTRADOR","ADMINISTRATOR"],
["painel admin sem reutilizar o Mercado Pago da Gaia (integraÃ§Ãµes externas prÃ³prias sob orÃ§amento)","admin panel without reusing Gaia's payment account (your own external integrations, quoted separately)"],
["painel admin sem reutilizar o Mercado Pago da Gaia (integrations externas prÃ³prias sob quote)","admin panel without reusing Gaia's payment account (your own external integrations, quoted separately)"],
["antes de confirmar no Mercado Pago","before confirming in Stripe"],["confirming in Mercado Pago","confirming in Stripe"],
["estoque","inventory"],["workflow de ordens e trilha de auditoria","order workflow and audit trail"],
["NÃ£o acessa automaticamente contas externas do cliente","Does not automatically access the client's external accounts"],
["acssa automaticamente contas externas do client","automatically access the client's external accounts"],
["Pacote Editorial & Planilha DinÃ¢mica","Editorial Package & Dynamic Spreadsheet"],
["customizaÃ§Ã£o testada em 2 briefings distintos e manifesto","customization tested in 2 distinct briefings and manifest"],
["customizationl testada em 2 briefings distintos e manifesto","customization tested in 2 distinct briefings and manifest"],
["revisÃ£o automÃ¡tica QUALITY","automatic QUALITY review"],["revisÃ£o automÃ¡tica","automatic review"],
["suÃ­te de testes aprovada em sandbox","test suite approved in sandbox"],["suitees aprovada em sandbox","suite approved in sandbox"],
["integraÃ§Ãµes externas prÃ³prias","your own external integrations"],["sob orÃ§amento","quoted separately"],["sob quote","quoted separately"]];
function cardFor(node){var el=node&&node.parentElement;
 for(var i=0;i<8&&el;i++,el=el.parentElement){
  var h=el.querySelector&&el.querySelector('h1,h2,h3,h4,strong');
  var t=h?h.textContent.replace(/\s+/g,' ').trim():'';
  if(t&&t.length<140){var j;
   for(j=0;j<SERVICES.length;j++)if(SERVICES[j][0].test(t))return SERVICES[j];
   for(j=0;j<PLANS.length;j++)if(PLANS[j][0].test(t))return PLANS[j];}
  if(el.textContent&&el.textContent.length>3000)break;}
 return null;}
var PRICE=/(R\$|US\$|USD|BRL)\s*\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{2})?/g;
function fixText(){if(!document.body)return;
 var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),nodes=[],n;
 while(n=w.nextNode()){var p=n.parentElement;if(!p||/SCRIPT|STYLE|TEXTAREA/.test(p.tagName)||p.closest('#gaia-seletor-unico'))continue;nodes.push(n);}
 nodes.forEach(function(n){var v=n.nodeValue,o=v;
  if(lang==='en'){DICT.forEach(function(d){v=v.split(d[0]).join(d[1])});v=v.replace(/Mercado Pago/g,'Stripe');}
  else{DICT.slice().reverse().forEach(function(d){v=v.split(d[1]).join(d[0])});v=v.replace(/\bStripe\b/g,'Mercado Pago');}
  if(PRICE.test(v)){PRICE.lastIndex=0;var c=cardFor(n);
   if(c)v=v.replace(PRICE,lang==='en'?('US$ '+c[2]):('R$ '+c[1]));}
  PRICE.lastIndex=0;if(v!==o)n.nodeValue=v;});
 document.querySelectorAll('a[href]').forEach(function(a){var h=a.getAttribute('href')||'';
  if(lang==='pt'&&/buy\.stripe\.com/.test(h))a.setAttribute('href','/planos?lang=pt');
  if(lang==='en'&&/mercadopago/i.test(h)){var c=cardFor(a.firstChild||a);
   a.setAttribute('href',(c&&c[3])?('https://buy.stripe.com/'+c[3]+'?locale=en'):'/planos?lang=en');}
  else if(/^\/(planos|assinaturas|contratar|tax|cliente|pandora-one|cadastro|login|admin)/.test(h)&&!/lang=/.test(h))
   a.setAttribute('href',h+(h.indexOf('?')>=0?'&':'?')+'lang='+lang);});
 if(document.title){if(lang==='en')DICT.forEach(function(d){document.title=document.title.split(d[0]).join(d[1])});
  else DICT.slice().reverse().forEach(function(d){document.title=document.title.split(d[1]).join(d[0])});}
 document.querySelectorAll('[aria-label],[title],[placeholder]').forEach(function(e){
  ['aria-label','title','placeholder'].forEach(function(a){var s=e.getAttribute(a);if(!s)return;
   if(lang==='en')DICT.forEach(function(d){s=s.split(d[0]).join(d[1])});
   else DICT.slice().reverse().forEach(function(d){s=s.split(d[1]).join(d[0])});
   e.setAttribute(a,s)});});
}
function go(v){store(v);var u=new URL(location.href);u.searchParams.set('lang',v);location.assign(u.toString());}
document.addEventListener('click',function(ev){
 var b=ev.target.closest&&ev.target.closest('#gaia-seletor-unico button[data-l]');
 if(b){ev.preventDefault();ev.stopPropagation();ev.stopImmediatePropagation();go(b.getAttribute('data-l'));}},true);
function selector(){if(!document.body)return;
 var s=document.getElementById('gaia-seletor-unico');
 if(!s){s=document.createElement('div');s.id='gaia-seletor-unico';
  s.innerHTML='<button type="button" data-l="pt">PT</button><span>|</span><button type="button" data-l="en">EN</button>';
  document.body.appendChild(s);}
 var path=location.pathname,home=(path==='/'||path==='/index.html'),pan=/pandora/.test(path);
 var top=home?'112px':(pan?'68px':'12px');
 s.style.cssText='position:fixed!important;top:'+top+'!important;right:12px!important;z-index:2147483000!important;display:flex!important;visibility:visible!important;opacity:1!important;pointer-events:auto!important;align-items:center;flex-wrap:nowrap!important;white-space:nowrap!important;min-width:104px!important;width:auto!important;max-width:none!important;gap:2px;background:rgba(10,14,24,.96);color:#fff;border:1px solid rgba(255,255,255,.4);border-radius:999px;padding:3px 6px;font:600 13px system-ui';
 s.removeAttribute('aria-hidden');
 s.querySelectorAll('button').forEach(function(b){var on=b.getAttribute('data-l')===lang;
  b.style.cssText='border:0;border-radius:999px;min-width:38px!important;min-height:28px;white-space:nowrap!important;flex:none!important;cursor:pointer;pointer-events:auto!important;display:inline-block!important;visibility:visible!important;opacity:1!important;'+(on?'background:#fff;color:#111':'background:transparent;color:#fff');});
 document.querySelectorAll('div,nav,span').forEach(function(e){
  if(e===s||s.contains(e))return;
  var t=(e.textContent||'').replace(/\s+/g,' ').trim();
  if(t.length<=14&&/^(PT|EN|PT\s*[|\/]\s*EN|EN\s*[|\/]\s*PT|Language|Idioma)$/.test(t)&&e.querySelectorAll('button,a').length<=2)
   e.style.setProperty('display','none','important');});
}
function lum(c){var m=(c||'').match(/[\d.]+/g);if(!m||m.length<3)return null;
 if(m.length>3&&+m[3]===0)return null;return (+m[0]*299+ +m[1]*587+ +m[2]*114)/1000}
function bgLum(e){var n=e;while(n&&n!==document.documentElement){var l=lum(getComputedStyle(n).backgroundColor);if(l!==null)return l;n=n.parentElement}
 return document.body?lum(getComputedStyle(document.body).backgroundColor):null}
function contrast(){document.querySelectorAll('h1,h2,h3,h4,.card h3,section h2,section h3').forEach(function(e){
  if(e.closest('#gaia-seletor-unico')||!(e.textContent||'').trim())return;
  var fg=lum(getComputedStyle(e).color),bg=bgLum(e);
  if(fg===null||bg===null)return;
  if(Math.abs(fg-bg)<110)e.style.setProperty('color',bg>150?'#101828':'#f8fafc','important');});
 document.querySelectorAll('a[href*="wa.me"],a[href*="whatsapp"]').forEach(function(e){e.style.setProperty('color','#ffffff','important')});}
function cliente(){if(!/cliente/.test(location.pathname))return;
 var st=document.getElementById('gaia-v6-cliente');
 if(!st){st=document.createElement('style');st.id='gaia-v6-cliente';document.head.appendChild(st);}
 st.textContent='#gaia-seletor-unico{white-space:nowrap!important;min-width:104px!important;flex-wrap:nowrap!important}.grid{display:flex!important;flex-direction:column!important;gap:16px!important}.nx-panel{width:100%!important;box-sizing:border-box!important}.nx-summary,.nx-summary *{color:#f4f7ff!important}.nx-summary a{color:#9fd0ff!important}button,a{pointer-events:auto!important}';}
var busy=false;
function run(){if(busy||!document.body)return;busy=true;try{selector();cliente();fixText();contrast();}catch(e){}busy=false;}
run();document.addEventListener('DOMContentLoaded',run);
setTimeout(run,0);
try{var pending=null;new MutationObserver(function(){if(pending)return;pending=setTimeout(function(){pending=null;run();},180)}).observe(document.documentElement,{childList:true,subtree:true});}catch(e){}
}catch(e){}})();
/* gaia-canonical-v6 END */
