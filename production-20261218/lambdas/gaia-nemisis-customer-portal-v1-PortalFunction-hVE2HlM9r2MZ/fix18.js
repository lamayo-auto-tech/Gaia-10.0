(function(){var EN=/lang=en/.test(location.search);
function walk(fn){var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);var n,a=[];while(n=w.nextNode())a.push(n);a.forEach(fn)}
function rep(map){walk(function(n){var t=n.nodeValue;for(var k in map)if(t.indexOf(k)>-1)t=t.split(k).join(map[k]);n.nodeValue=t})}
function dedup(){var els=[].slice.call(document.querySelectorAll('a,button')).filter(function(e){return /^(PT|EN)$/.test(e.textContent.trim())});var groups=[];els.forEach(function(e){var p=e.parentElement;if(p&&groups.indexOf(p)<0)groups.push(p)});if(groups.length<2)return;var keep=groups.filter(function(g){return g.closest('header,nav')})[0]||groups[0];groups.forEach(function(g){if(g!==keep)g.remove()})}
function quota(){var seq={'10 chamadas incluídas':['10 chamadas no total incluídas','50 chamadas/dia incluídas','150 chamadas/dia incluídas'],'10 trial calls included':['10 total trial calls included','50 calls/day included','150 calls/day included']};for(var k in seq){var i=0;walk(function(n){if(n.nodeValue.indexOf(k)>-1&&i<3)n.nodeValue=n.nodeValue.split(k).join(seq[k][i++])})}
var cells=[].slice.call(document.querySelectorAll('td'));var vals=EN?['10 total calls','50 calls/day','150 calls/day']:['10 chamadas no total','50 chamadas/dia','150 chamadas/dia'];var j=0;cells.forEach(function(c){if(/^(10 chamadas|10 trial calls|10 calls)$/.test(c.textContent.trim())&&j<3)c.textContent=vals[j++]});
rep({'300 chamadas/dia + execução robusta':'400 chamadas/dia + execução robusta','300 chamadas/dia • Modo robusto':'400 chamadas/dia • Modo robusto','300 calls/day + robust':'400 calls/day + robust','Studio & TAX: 300 req/dia':'Studio: 400 req/dia · TAX: 300 req/dia','Studio & TAX 300 req/dia':'Studio 400 · TAX 300 req/dia','Visitantes e planos Free, Starter e Pro incluem 10 chamadas combinadas':'Free: 10 chamadas no total · Starter: 50/dia · Pro: 150/dia (Developer Core + Antigravity combinadas)','Visitors and Free, Starter and Pro plans include 10 combined calls':'Free: 10 total calls · Starter: 50/day · Pro: 150/day (combined Developer Core + Antigravity)','Studio e assinantes GAIA TAX':'Studio (400/dia) e assinantes GAIA TAX (300/dia)','Studio and GAIA TAX subscribers':'Studio (400/day) and GAIA TAX subscribers (300/day)'})}
function taxapp(){rep({'Clienteeeee':'Cliente','pending_payment':'Pagamento pendente','auditoria automatica':'auditoria automática','simulacao':'simulação','gestao':'gestão','relatorios':'relatórios','fundamentacao':'fundamentação','dossie':'dossiê','tributaria':'tributária','automatica':'automática','Area do Cliente':'Área do Cliente'})}
function links(){[].slice.call(document.querySelectorAll('a[href]')).forEach(function(a){var h=a.getAttribute('href');if(h=='/login'||h=='/login.html')a.setAttribute('href','/cliente.html');if(h=='/contratar.html')a.setAttribute('href','/contratar');if(h=='/tax/contratar')a.setAttribute('href','/planos')})}
function en(){if(!EN)return;rep({'Inteligência fiscal com auditoria, simulação e dossiê':'Tax intelligence with audit, simulation and dossier','Um sistema operacional para inteligência corporativa':'An operating system for corporate intelligence','Automação, marketing, desenvolvimento e soluções profissionais em uma única plataforma.':'Automation, marketing, development and professional services on a single platform.','Consultoria, tecnologia e crescimento digital para empresas.':'Consulting, technology and digital growth for companies.','NOVA EXPANSÃO NACIONAL':'NEW NATIONAL EXPANSION','REFORMA TRIBUTÁRIA':'TAX REFORM','Inteligência Tributária para Contadores e Advocacia':'Tax Intelligence for Accountants and Law Firms','Auditoria XML':'XML Audit','Fundamentação & Dossiê PDF':'Legal Basis & PDF Dossier','Gestão Multi-CNPJ':'Multi-CNPJ Management','Fontes e Limites MIT':'MIT Sources and Limits','Ver planos':'See plans','Falar no WhatsApp':'Chat on WhatsApp','Falar com a GAIA NEMISIS no WhatsApp':'Chat with GAIA NEMISIS on WhatsApp','Comparar Benefícios':'Compare Benefits','Conformidade Legal Brasil:':'Brazil Legal Compliance:','Pular introdução (Espaço)':'Skip intro (Space)','e Testar Agora':'and Try Now','NOVO':'NEW','Ver no app':'Open in app','Contratar':'Subscribe','por mês':'per month','Área do cliente':'Client area','Área do Cliente':'Client Area','Inteligência e tecnologia':'Intelligence and technology','Plataforma SaaS dedicada à auditoria automática de notas fiscais':'SaaS platform for automated tax invoice auditing','Simulação no motor Regime Regular':'Simulation in the Regular Regime engine','Upload de até 25 XMLs por lote':'Upload up to 25 XMLs per batch','Consulta normativa do motor RTC':'RTC engine regulatory lookup','Carteira isolada por empresa':'Isolated portfolio per company','Produto comercial independente':'Independent commercial product'})}
var busy=false;function run(){if(busy||!document.body)return;busy=true;try{dedup();quota();taxapp();links();en()}catch(e){}busy=false}
run();document.addEventListener('DOMContentLoaded',run);[300,800,1600,3000].forEach(function(t){setTimeout(run,t)});new MutationObserver(function(){setTimeout(run,50)}).observe(document.documentElement,{childList:true,subtree:true});})();
(function(){function q(){var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),n,a=[];while(n=w.nextNode())a.push(n);a.forEach(function(x){if(x.nodeValue.trim()=='Studio & TAX')x.nodeValue='Studio 400 · TAX 300';if(x.nodeValue.indexOf('300 req/dia')>-1)x.nodeValue=x.nodeValue.replace('300 req/dia','req/dia')})}q();setInterval(q,800)})();
(function(){if(!/lang=en/.test(location.search))return;var m={'ECOSSISTEMA AUTÔNOMO EM ESCALA REAL':'AUTONOMOUS ECOSYSTEM AT REAL SCALE','GAIA-NEMISIS orquestra 13 agentes especializados, GAIA TAX calcula a Reforma Tributária com motores oficiais RFB em tempo real e Pandora One unifica criação, código e operação.':'GAIA-NEMISIS orchestrates 13 specialized agents, GAIA TAX calculates the Tax Reform with official RFB engines in real time, and Pandora One unifies creation, code and operations.','TECNOLOGIA & ENGENHARIA FISCAL':'TECHNOLOGY & TAX ENGINEERING','Motores CBS, IBS e IS auditáveis em loopback isolado.':'Auditable CBS, IBS and IS engines in isolated loopback.','EXPERIÊNCIA INTERATIVA & COLABORAÇÃO':'INTERACTIVE EXPERIENCE & COLLABORATION','WebGL, OffscreenCanvas e presença em tempo real no navegador.':'WebGL, OffscreenCanvas and real-time presence in the browser.','CONTATO & ATIVAÇÃO IMEDIATA':'CONTACT & INSTANT ACTIVATION','Pronto para operar do rascunho à entrega assinada.':'Ready to operate from draft to signed delivery.','Subscribe Plano Agora':'Subscribe Now','em lote':'in batch','Presença':'Presence','Sincronia instantânea':'Instant sync','Isolamento':'Isolation','zero impacto na infra':'zero infrastructure impact','para seus projetos: visitantes':'for your projects: visitors','chamadas gratuitas':'free calls'};function r(){var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),n,a=[];while(n=w.nextNode())a.push(n);a.forEach(function(x){var t=x.nodeValue;for(var k in m)if(t.indexOf(k)>-1)t=t.split(k).join(m[k]);x.nodeValue=t})}r();setInterval(r,800)})();
(function(){if(!/lang=en/.test(location.search))return;var m={'ECOSSISTEMA AUTÔNOMO EM ESCALA REAL':'AUTONOMOUS ECOSYSTEM AT REAL SCALE','TECNOLOGIA & ENGENHARIA FISCAL':'TECHNOLOGY & TAX ENGINEERING','EXPERIÊNCIA INTERATIVA & COLABORAÇÃO':'INTERACTIVE EXPERIENCE & COLLABORATION','CONTATO & ATIVAÇÃO IMEDIATA':'CONTACT & INSTANT ACTIVATION','orquestra 13 agentes especializados':'orchestrates 13 specialized agents','calcula a Reforma Tributária com motores oficiais RFB em tempo real':'calculates the Tax Reform with official RFB engines in real time','unifica criação, código e operação':'unifies creation, code and operations','Simule o Regime Regular':'Simulate the Regular Regime','o Simples Nacional':'Simples Nacional','e gere PDFs oficiais':'and generate official PDFs','em milissegundos':'in milliseconds','começam com':'start with','e assinantes':'and subscribers','Assinatura sem fidelidade, ativação imediata pós-pagamento e suporte conversacional natural 24/7':'No-commitment subscription, instant activation after payment and natural 24/7 conversational support','req/dia':'req/day'};function r(){var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),n,a=[];while(n=w.nextNode())a.push(n);a.forEach(function(x){var t=x.nodeValue;for(var k in m)if(t.indexOf(k)>-1)t=t.split(k).join(m[k]);x.nodeValue=t})}r();setInterval(r,300)})();
(function(){if(!/lang=en/.test(location.search))return;var m={'01 · ECOSSISTEMA AUTÔNOMO EM ESCALA REAL':'01 · AUTONOMOUS ECOSYSTEM AT REAL SCALE','02 · TECNOLOGIA & ENGENHARIA FISCAL':'02 · TECHNOLOGY & TAX ENGINEERING','03 · EXPERIÊNCIA INTERATIVA & COLABORAÇÃO':'03 · INTERACTIVE EXPERIENCE & COLLABORATION','04 · CONTATO & ATIVAÇÃO IMEDIATA':'04 · CONTACT & INSTANT ACTIVATION','Pular introdução →':'Skip intro →'};function r(){[].slice.call(document.querySelectorAll('p,span,div,small,h2,h3,button')).forEach(function(e){var t=e.textContent.trim().replace(/\s+/g," ");if(m[t])e.textContent=m[t]})}r();setInterval(r,400)})();
(function(){if(location.pathname.indexOf('/tax/app')<0)return;var m={'Password (12+ caracteres)':'Senha (12+ caracteres)','Sign in e Continuar para Assinatura':'Entrar e continuar para assinatura','Create account gratuita':'Criar conta gratuita','Histórico de Orders & Assinaturas':'Histórico de pedidos e assinaturas','Date/Hora Fato Gerador':'Data/hora do fato gerador','Date de Vigência':'Data de vigência','Date do Fato Gerador':'Data do fato gerador','Amount IS':'Valor do IS','Terms of Use':'Termos de Uso','Privacy Policy':'Política de Privacidade'};function r(){var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),n,a=[];while(n=w.nextNode())a.push(n);a.forEach(function(x){var t=x.nodeValue;for(var k in m)if(t.indexOf(k)>-1)t=t.split(k).join(m[k]);x.nodeValue=t})}r();setInterval(r,800)})();
(function(){if(location.pathname.indexOf('/tax/app')<0)return;var m={'Clientee':'Cliente','Sign in':'Entrar','Date/':'Data/','Date ':'Data ','Amount do IS':'Valor do IS','Amount IS':'Valor do IS'};function r(){var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),n,a=[];while(n=w.nextNode())a.push(n);a.forEach(function(x){var t=x.nodeValue;for(var k in m)if(t.indexOf(k)>-1)t=t.split(k).join(m[k]);x.nodeValue=t})}r();setInterval(r,500)})();

/* gaia-lang-pay-fix 2026-12-17 */
(function(){try{var q=new URLSearchParams(location.search),l=q.get('lang');
function store(v){try{localStorage.setItem('gaia_lang',v);localStorage.setItem('gaia-lang-v1',v);localStorage.setItem('gaia-lang',v)}catch(e){}document.cookie='gaia_lang='+v+';path=/;max-age=31536000;SameSite=Lax'}
if(l==='pt'||l==='en'){store(l)}
else{var s=null;try{s=localStorage.getItem('gaia_lang')||localStorage.getItem('gaia-lang-v1')||localStorage.getItem('gaia-lang')}catch(e){}
if(!s){var m=document.cookie.match(/(?:^|;\s*)gaia_lang=(pt|en)/);if(m)s=m[1]}
if((s==='pt'||s==='en')&&/^\/(planos|tax|contratar|assinaturas)?\/?$/.test(location.pathname)){q.set('lang',s);location.replace(location.pathname+'?'+q.toString()+location.hash);return}}
document.addEventListener('click',function(e){var t=e.target.closest&&e.target.closest('a,button');if(!t)return;
var v=(t.textContent||'').trim();var h=(t.getAttribute&&t.getAttribute('href'))||'';
var m=h.match(/[?&]lang=(pt|en)/);var nl=m?m[1]:(v==='PT'?'pt':v==='EN'?'en':null);
if(nl){store(nl);if(!m&&(v==='PT'||v==='EN')){e.preventDefault();e.stopPropagation();var u=new URL(location.href);u.searchParams.set('lang',nl);location.href=u.toString()}}},true);
var lang=(l==='en')?'en':'pt';
var EN=[['GAIA TAX Individual','https://buy.stripe.com/bJe6oJa8u8iN6ttePqgnK0U?locale=en'],
['GAIA TAX Accountant','https://buy.stripe.com/28EcN7bcy9mR6tt22EgnK0V?locale=en'],
['GAIA TAX Law Firm','https://buy.stripe.com/3cI5kF94qbuZ3hh6iUgnK0W?locale=en'],
['GAIA TAX Office','https://buy.stripe.com/dRm7sN6Wi56B8BB36IgnK0X?locale=en'],
['GAIA TAX Enterprise','https://buy.stripe.com/dRm7sNbcy7eJcRRbDegnK0Y?locale=en'],
['NEMESIS Starter','https://buy.stripe.com/fZu7sN4Oa8iNbNN22EgnK0N?locale=en'],
['NEMESIS Pro','https://buy.stripe.com/9B6dRb3K66aF0555eQgnK0O?locale=en'],
['NEMESIS Studio','https://buy.stripe.com/00w9AV4OaeHb199cHignK0P?locale=en']];
var PT=[['GAIA TAX Individual R$ 49,90/mes','/tax?lang=pt'],
['GAIA TAX Contador R$ 99,90/mes','/tax?lang=pt'],
['GAIA TAX Advocacia R$ 149,90/mes','/tax?lang=pt'],
['GAIA TAX Escritorio R$ 299,90/mes','/tax?lang=pt'],
['GAIA TAX Empresarial R$ 599,90/mes','/tax?lang=pt'],
['NEMESIS Starter R$ 39,90/mes','/planos?lang=pt'],
['NEMESIS Pro R$ 79,90/mes','/planos?lang=pt'],
['NEMESIS Studio R$ 149,90/mes','/planos?lang=pt']];
function fix(){var heads=[].slice.call(document.querySelectorAll('h1,h2,h3,h4'));
var hd=heads.filter(function(x){return /via Stripe|via Mercado Pago/.test(x.textContent)})[0];
if(!hd||hd.dataset.gaiaFixed)return;hd.dataset.gaiaFixed='1';
hd.textContent=(lang==='en'?'Subscriptions via Stripe (USD)':'Assinaturas via Mercado Pago');
var box=hd.parentElement;var links=box?[].slice.call(box.querySelectorAll('a')):[];
var plans=(lang==='en'?EN:PT);
links.forEach(function(a,i){if(plans[i]){a.href=plans[i][1];a.textContent=plans[i][0];
if(lang!=='en'){a.removeAttribute('target')}}});}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',fix);else fix();
setTimeout(fix,500);setTimeout(fix,1500);}catch(e){}})();
;/* gaia-admin-p0-fix */
;(function(){/* gaia-admin-p0-fix */
  if (window.__gaiaAdminP0) return; window.__gaiaAdminP0 = 1;
  if (!/admin/i.test(location.pathname)) return; /* admin page only */
  function lang(){ try{
    var q = new URLSearchParams(location.search).get('lang');
    if (q) return q.toLowerCase().indexOf('en') === 0 ? 'en' : 'pt';
    var s = localStorage.getItem('gaia_lang') || localStorage.getItem('gaia-lang-v1') || localStorage.getItem('gaia-lang'); if (s) return s;
    var m = document.cookie.match(/(?:^|;\s*)gaia_lang=(pt|en)/); if (m) return m[1];
  }catch(e){} return 'pt'; }
  function saveLang(l){
    l = (l && String(l).toLowerCase().indexOf('en') === 0) ? 'en' : 'pt';
    try{ localStorage.setItem('gaia_lang', l); localStorage.setItem('gaia-lang-v1', l); localStorage.setItem('gaia-lang', l); }catch(e){}
    document.cookie = 'gaia_lang=' + l + '; path=/; max-age=31536000; SameSite=Lax';
    return l;
  }
  try{ var ql = new URLSearchParams(location.search).get('lang'); if (ql) saveLang(ql); }catch(e){}
  document.addEventListener('click', function(ev){
    var t = ev.target && ev.target.closest && ev.target.closest('button,a,[role="button"]');
    if (!t) return;
    var s = (t.textContent || '').trim().toUpperCase();
    if (s === 'PT' || s === 'PORTUGUES' || s === 'PORTUGUÊS') saveLang('pt');
    else if (s === 'EN' || s === 'ENGLISH') saveLang('en');
  }, true);
  document.addEventListener('change', function(ev){
    var t = ev.target;
    if (t && /lang|idioma/i.test((t.id||'') + ' ' + (t.className||'') + ' ' + (t.name||'')))
      saveLang(t.value);
  }, true);

  function cleanPlaceholders(){
    document.querySelectorAll('[placeholder]').forEach(function(el){
      var p = el.getAttribute('placeholder') || '';
      if (/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(p) &&
          p.indexOf('email@empresa.com') < 0 && p.indexOf('email@company.com') < 0)
        el.setAttribute('placeholder', lang() === 'en' ? 'email@company.com' : 'email@empresa.com');
    });
  }

  var authorized = false, checked = false, applying = false;
  function findUsersPanels(){
    var out = [], seen = new Set();
    document.querySelectorAll('section,article,aside,div,table,ul').forEach(function(el){
      if (el === document.body || el === document.documentElement) return;
      var idc = ((el.id || '') + ' ' + (typeof el.className === 'string' ? el.className : '')).toLowerCase();
      var head = el.querySelector ? el.querySelector('h1,h2,h3,h4,h5,legend,caption') : null;
      var ht = head ? (head.textContent || '').trim() : '';
      var isHead = /^(users|usuários|usuarios|utilizadores)\b/i.test(ht);
      var isId = /(^|[-_\s])(users|usuarios|usuários)([-_\s]|$)/.test(idc) ||
                 /user[-_]?panel|users[-_]?panel|admin[-_]?users/.test(idc);
      if (!isHead && !isId) return;
      if (el.querySelector('input[type="password"]')) return; /* nunca esconder login */
      if (el.querySelectorAll('h1,h2').length > 4) return; /* never hide whole page */
      if (!seen.has(el)) { seen.add(el); out.push(el); }
    });
    document.querySelectorAll('h1,h2,h3,h4').forEach(function(h){
      if (/^(users|usuários|usuarios)\b/i.test((h.textContent || '').trim())) {
        var p = (h.closest && h.closest('section,article,div')) || h.parentElement;
        if (p && p.querySelector && p.querySelector('input[type="password"]')) return;
        if (p && p !== document.body && !seen.has(p)) { seen.add(p); out.push(p); }
      }
    });
    return out;
  }
  function applyGuard(){
    if (applying) return; applying = true;
    try{
      cleanPlaceholders();
      if (!authorized) findUsersPanels().forEach(function(el){
        if (!el.dataset.gaiaAdminP0Hidden) {
          el.dataset.gaiaAdminP0Hidden = '1';
          el.dataset.gaiaAdminP0PrevDisplay = el.style.display || '';
        }
        el.style.display = 'none';
        el.setAttribute('aria-hidden', 'true');
      });
    }catch(e){}
    applying = false;
  }
  var guardTimer = null;
  function reveal(){
    authorized = true;
    if (guardTimer) { clearInterval(guardTimer); guardTimer = null; }
    document.querySelectorAll('[data-gaia-admin-p0-hidden]').forEach(function(el){
      el.style.display = el.dataset.gaiaAdminP0PrevDisplay || '';
      el.removeAttribute('aria-hidden');
      delete el.dataset.gaiaAdminP0Hidden; delete el.dataset.gaiaAdminP0PrevDisplay;
    });
  }
  var attempts = 0;
  function check(){
    /* v2: falha transitoria nao tranca o admin ate reload: ate 5 tentativas
       com backoff (login SPA sem reload tambem e detectado). */
    if (authorized || attempts >= 5) return; attempts++; checked = true;
    var ctrl = ('AbortController' in window) ? new AbortController() : null;
    var to = setTimeout(function(){ if (ctrl) ctrl.abort(); }, 8000);
    fetch('/api/admin/users', {credentials:'include',
      signal: ctrl ? ctrl.signal : undefined, headers:{'Accept':'application/json'}})
      .then(function(r){ clearTimeout(to); if (r && r.ok) reveal(); else { applyGuard(); setTimeout(check, attempts * 10000); } })
      .catch(function(){ clearTimeout(to); applyGuard(); setTimeout(check, attempts * 10000); });
  }
  function boot(){ applyGuard(); check(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  var pending = null;
  try{ new MutationObserver(function(){
    if (pending) return;
    pending = setTimeout(function(){ pending = null; applyGuard(); }, 300);
  }).observe(document.documentElement, {childList:true, subtree:true}); }catch(e){}
  guardTimer = setInterval(applyGuard, 1500);
})();
/* gaia-lote4-precos-checkout v1 START */
(function(){try{
if(window.__gaiaLote4)return;window.__gaiaLote4=1;
var path=(location.pathname||'/').replace(/\/+$/,'')||'/';
var TARGET={'/assinaturas':1,'/assinaturas.html':1,'/contratar':1,
'/contratar.html':1,'/termos':1,'/termos.html':1,'/planos':1,'/planos.html':1};
if(!TARGET[path])return;
var isTermos=/^\/termos/.test(path);
function store(v){try{localStorage.setItem('gaia_lang',v);
localStorage.setItem('gaia-lang-v1',v);localStorage.setItem('gaia-lang',v)}catch(e){}
try{document.cookie='gaia_lang='+v+';path=/;max-age=31536000;SameSite=Lax'}catch(e){}}
function stored(){try{var s=localStorage.getItem('gaia_lang')||
localStorage.getItem('gaia-lang-v1')||localStorage.getItem('gaia-lang');
if(s==='pt'||s==='en')return s}catch(e){}
var m=document.cookie.match(/(?:^|;\s*)gaia_lang=(pt|en)/);return m?m[1]:null}
var q=new URLSearchParams(location.search),param=q.get('lang');
if(param!=='pt'&&param!=='en')param=null;
if(param)store(param);
if(!param&&stored()==='en'){var g='gaia-lote4-redirect:'+path,go=true;
try{if(sessionStorage.getItem(g)==='1')go=false;else sessionStorage.setItem(g,'1')}catch(e){}
if(go){q.set('lang','en');location.replace(path+'?'+q.toString()+location.hash);return}}
var lang=param||stored()||
(/^en/i.test(document.documentElement.lang||'')?'en':'pt');
/* slug, rotulo, BRL, USD, stripeId, tax?, divergentes extras (numeros) */
var PLANS=[
['starter',/starter/i,'39,90','9.90','fZu7sN4Oa8iNbNN22EgnK0N',0,[19.9]],
['pro',/\bpro\b/i,'79,90','29.90','9B6dRb3K66aF0555eQgnK0O',0,[49.9]],
['studio',/studio/i,'149,90','79.90','00w9AV4OaeHb199cHignK0P',0,[]],
['tax-individual',/individual/i,'49,90','9.90','bJe6oJa8u8iN6ttePqgnK0U',1,[]],
['tax-contador',/contador|accountant/i,'99,90','19.90','28EcN7bcy9mR6tt22EgnK0V',1,[]],
['tax-advocacia',/advocacia|law\s*firm/i,'149,90','29.90','3cI5kF94qbuZ3hh6iUgnK0W',1,[]],
['tax-escritorio',/escrit(?:ó|o)rio|\boffice\b/i,'299,90','59.90','dRm7sN6Wi56B8BB36IgnK0X',1,[249.9]],
['tax-empresarial',/empresarial|enterprise/i,'599,90','119.90','dRm7sNbcy7eJcRRbDegnK0Y',1,[]]];
function num(s){s=String(s);return s.indexOf(',')>=0
?parseFloat(s.replace(/\./g,'').replace(',','.')):parseFloat(s)}
function canon(p){return lang==='en'?('US$ '+p[3]):('R$ '+p[2])}
function wrongFor(p,v){var other=num(lang==='en'?p[2]:p[3]);
if(Math.abs(v-other)<0.005)return true;
return p[6].some(function(x){return Math.abs(v-x)<0.005})}
function rightFor(p,v){return Math.abs(v-num(lang==='en'?p[3]:p[2]))<0.005}
var PRICE=/(R\$|US\$|USD|BRL)?\s*(\d{1,3}(?:[.,]\d{3})*[.,]\d{2}|\d+[.,]\d{2})/g;
function fixSegment(seg,p){
return seg.replace(PRICE,function(m,sym,val){
var v=num(val);
if(wrongFor(p,v))return canon(p);
if(sym&&rightFor(p,v))return canon(p); /* normaliza simbolo/formato */
return m})}
function plansIn(text){return PLANS.filter(function(p){return p[1].test(text)})}
function fixTextNode(node){
var text=node.nodeValue||'',out=text;
out=lang==='en'?out.replace(/\/m[êe]s\b/gi,'/month')
               :out.replace(/\/month\b/gi,'/mês');
var hits=[];
PLANS.forEach(function(p){var re=new RegExp(p[1].source,'gi'),m;
while((m=re.exec(out))!==null)hits.push({i:m.index,end:m.index+m[0].length,p:p})});
hits.sort(function(a,b){return a.i-b.i});
if(hits.length){
var res=out.slice(0,hits[0].i),pos=hits[0].i; /* preco antes do 1o plano: dono desconhecido, intocado */
hits.forEach(function(h,idx){
var segEnd=idx+1<hits.length?hits[idx+1].i:out.length;
res+=out.slice(pos,h.i);
res+=fixSegment(out.slice(h.i,segEnd),h.p);pos=segEnd});
res+=out.slice(pos);out=res;
}else{
/* preco sozinho no no: usa o ancestral curto com UM unico plano */
var anc=node.parentNode,depth=0;
while(anc&&depth<4){var t=anc.textContent||'';
if(t.length>600)break;
var ps=plansIn(t);
if(ps.length===1){out=fixSegment(out,ps[0]);break}
if(ps.length>1)break;
anc=anc.parentNode;depth++}}
if(out!==text)node.nodeValue=out}
function txt(el){return (el.textContent||'').replace(/\s+/g,' ').trim()}
function cardPlan(el){var anc=el,depth=0;
while(anc&&depth<6){var t=anc.textContent||'';
if(t.length<=900){var ps=plansIn(t);if(ps.length===1)return ps[0];
if(ps.length>1&&depth>0)return null}
anc=anc.parentElement;depth++}
return null}
function refParams(oldHref){var keep=[];
['client_reference_id','prefilled_email'].forEach(function(k){
var v=null;
try{if(oldHref)v=new URL(oldHref,location.href).searchParams.get(k)}catch(e){}
if(!v)v=q.get(k);
if(v)keep.push(k+'='+encodeURIComponent(v))});
return keep}
window.__gaiaLote4Evidence={ctaFixed:0,missingRef:0};
function fixCtas(){
if(isTermos)return;
var els=[].slice.call(document.querySelectorAll('a,button'));
els.forEach(function(el){
var label=txt(el),href=(el.getAttribute&&el.getAttribute('href'))||'';
var cta=/assinar|contratar|subscribe|checkout|come[çc]ar|start|comprar|buy|mercado\s*pago|stripe|coming\s*soon|em\s*breve/i.test(label)
||/buy\.stripe\.com|mercadopago/i.test(href);
if(!cta)return;
if(/anual|annual|\/ano\b|\/year\b/i.test(label))return; /* preco anual desconhecido */
var p=cardPlan(el);if(!p)return;
var dead=!href||href==='#'||/javascript:/i.test(href)
||/coming\s*soon|em\s*breve/i.test(label)
||el.hasAttribute('disabled')||el.getAttribute('aria-disabled')==='true';
var dest=null;
if(lang==='en'){
if(/buy\.stripe\.com/.test(href)&&href.indexOf(p[4])>=0)dest=null; /* ja certo */
else if(dead||/mercadopago/i.test(href)||/buy\.stripe\.com/.test(href)
||/^\/(contratar|assinaturas|planos|tax)/.test(href)){
var extra=refParams(href);
if(!extra.length)window.__gaiaLote4Evidence.missingRef++;
dest='https://buy.stripe.com/'+p[4]+'?locale=en'
+(extra.length?'&'+extra.join('&'):'')}}
else{
if(/mercadopago/i.test(href))dest=null; /* fluxo MP existente: preserva */
else if(dead||/buy\.stripe\.com/.test(href)){
dest=p[5]?('/tax?lang=pt&plan='+p[0])
:(path.indexOf('/contratar')===0?('/planos?lang=pt&plan='+p[0])
:('/contratar?lang=pt&plan='+p[0]))}}
if(dest){window.__gaiaLote4Evidence.ctaFixed++;
if(el.tagName==='A'){el.setAttribute('href',dest);
if(lang==='en')el.setAttribute('rel','noopener')}
else if(!el.dataset.gaiaLote4){el.dataset.gaiaLote4='1';
el.addEventListener('click',function(ev){ev.preventDefault();
location.href=dest},true)}
el.removeAttribute('disabled');el.removeAttribute('aria-disabled')}
if(/coming\s*soon|em\s*breve/i.test(label))
el.textContent=lang==='en'?'Subscribe with Stripe':'Assinar com Mercado Pago';
else if(lang==='en'&&/mercado\s*pago|assinar/i.test(label))
el.textContent='Subscribe with Stripe';
else if(lang==='pt'&&/stripe|subscribe/i.test(label))
el.textContent='Assinar com Mercado Pago'})}
function fixGateway(){
if(isTermos)return; /* termos pode citar os dois gateways legitimamente */
var walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
var nodes=[],n;while((n=walker.nextNode()))nodes.push(n);
nodes.forEach(function(node){var t=node.nodeValue||'',o=t;
if(lang==='en')o=o.replace(/Assinaturas via Mercado Pago/gi,'Subscriptions via Stripe (USD)')
.replace(/confirming in Mercado Pago/gi,'confirming in Stripe')
.replace(/via Mercado Pago/gi,'via Stripe')
.replace(/in Mercado Pago/gi,'in Stripe')
.replace(/on Mercado Pago/gi,'on Stripe')
.replace(/Mercado Pago checkout/gi,'Stripe checkout');
else o=o.replace(/Subscriptions via Stripe \(USD\)/gi,'Assinaturas via Mercado Pago')
.replace(/confirming in Stripe/gi,'confirmando no Mercado Pago')
.replace(/via Stripe/gi,'via Mercado Pago')
.replace(/in Stripe/gi,'no Mercado Pago')
.replace(/on Stripe/gi,'no Mercado Pago')
.replace(/Stripe checkout/gi,'checkout Mercado Pago');
if(o!==t)node.nodeValue=o})}
var applying=false;
function apply(){if(applying||!document.body)return;applying=true;
try{var walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT,{
acceptNode:function(node){var p=node.parentNode;
if(!p||/^(SCRIPT|STYLE|NOSCRIPT)$/.test(p.nodeName))
return NodeFilter.FILTER_REJECT;return NodeFilter.FILTER_ACCEPT}});
var nodes=[],n;while((n=walker.nextNode()))nodes.push(n);
nodes.forEach(fixTextNode);fixGateway();fixCtas()}catch(e){}
applying=false}
function boot(){apply();[500,1500,3000].forEach(function(ms){setTimeout(apply,ms)});
if(window.MutationObserver&&document.body){var runs=0,timer=null;
var obs=new MutationObserver(function(){if(applying||runs>=20)return;
clearTimeout(timer);timer=setTimeout(function(){runs++;apply()},250)});
obs.observe(document.body,{childList:true,subtree:true,characterData:true});
setTimeout(function(){obs.disconnect()},15000)}}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);
else boot();
}catch(e){}})();
/* gaia-lote4-precos-checkout v1 END */
/* gaia-lote6-ingles-links-voz v1 START */
(function(){try{
if(window.__gaiaLote6V1)return;window.__gaiaLote6V1=1;
function store(v){try{localStorage.setItem('gaia_lang',v);
localStorage.setItem('gaia-lang-v1',v);localStorage.setItem('gaia-lang',v)}catch(e){}
try{document.cookie='gaia_lang='+v+';path=/;max-age=31536000;SameSite=Lax'}catch(e){}}
function stored(){try{var s=localStorage.getItem('gaia_lang')||
localStorage.getItem('gaia-lang-v1')||localStorage.getItem('gaia-lang');
if(s==='pt'||s==='en')return s}catch(e){}
var m=document.cookie.match(/(?:^|;\s*)gaia_lang=(pt|en)/);return m?m[1]:null}
var param=new URLSearchParams(location.search).get('lang');
if(param!=='pt'&&param!=='en')param=null;
if(param)store(param);
var lang=param||stored()||'pt';
try{document.documentElement.lang=(lang==='en'?'en':'pt-BR')}catch(e){}
var EV=window.__gaiaLote6Evidence={path:location.pathname,lang:lang,
selector:'n/a',selectorFixes:0,reinserts:0,linksFixed:0,typosFixed:0,
voiceEls:0,voiceVisible:0};
function txt(el){return (el.textContent||'').replace(/\s+/g,' ').trim()}
function visible(el){try{if(!el.getClientRects().length)return false;
var s=getComputedStyle(el),r=el.getBoundingClientRect();
return s.display!=='none'&&s.visibility!=='hidden'&&+s.opacity>0&&
r.width>0&&r.height>0}catch(e){return false}}
/* 1) Dicionario EXATO (rotulos conhecidos). Sem traducao livre, sem
   preco, sem corpo juridico/de negocio inventado. */
var PT2EN={'Início':'Home','Inicio':'Home','Planos':'Plans','Preços':'Pricing',
'Serviços':'Services','Produtos':'Products','Suporte':'Support','Ajuda':'Help',
'Entrar':'Sign in','Cadastrar':'Sign up','Cadastro':'Sign up','Login':'Sign in',
'Área do cliente':'Customer area','Area do cliente':'Customer area',
'Painel':'Dashboard','Configurações':'Settings','Perfil':'Profile',
'Assinatura':'Subscription','Assinaturas':'Subscriptions','Plano':'Plan',
'Faturas':'Invoices','Pagamentos':'Payments','Usuários':'Users',
'Relatórios':'Reports','Documentos':'Documents','Enviar':'Send',
'Salvar':'Save','Cancelar':'Cancel','Voltar':'Back','Buscar':'Search',
'Carregando':'Loading','Carregando...':'Loading...','Sair':'Sign out',
'Senha':'Password','Nome':'Name','Telefone':'Phone','Endereço':'Address',
'Histórico':'History','Notificações':'Notifications','Projetos':'Projects',
'Conta':'Account','Minha conta':'My account','Meus dados':'My data',
'Exportar':'Export','Importar':'Import','Auditoria':'Audit',
'Notas fiscais':'Tax invoices','Nota fiscal':'Tax invoice',
'Simulação':'Simulation','Dossiê':'Dossier','Resumo':'Summary',
'Detalhes':'Details','Editar':'Edit','Excluir':'Delete','Adicionar':'Add',
'Novo':'New','Nova':'New','Atualizar':'Refresh','Baixar':'Download',
'Imprimir':'Print','Fechar':'Close','Confirmar':'Confirm',
'Continuar':'Continue','Anterior':'Previous','Próximo':'Next',
'Visão geral':'Overview','Ativo':'Active','Inativo':'Inactive',
'Pendente':'Pending','Aprovado':'Approved','Erro':'Error','Sucesso':'Success',
'Começar agora':'Get started','Saiba mais':'Learn more',
'Fale conosco':'Contact us','Automação':'Automation','Mensal':'Monthly',
/* juridico: so rotulos exatos, nunca o corpo do texto */
'Termos de uso':'Terms of use','Termos':'Terms',
'Política de privacidade':'Privacy policy','Privacidade':'Privacy',
'Todos os direitos reservados':'All rights reserved',
/* voz/microfone: so rotulos exatos de UI */
'Microfone':'Microphone','Voz':'Voice','Falar':'Speak','Ouvir':'Listen',
'Parar':'Stop','Gravar':'Record','Ativar microfone':'Enable microphone',
'Ativar voz':'Enable voice','Desativar voz':'Disable voice'};
var EN2PT={};Object.keys(PT2EN).forEach(function(k){
if(!(PT2EN[k] in EN2PT))EN2PT[PT2EN[k]]=k});
var DICT=(lang==='en')?PT2EN:EN2PT;
function swap(s){var t=(s||'').replace(/\s+/g,' ').trim();
return Object.prototype.hasOwnProperty.call(DICT,t)?DICT[t]:null}
/* Typos conhecidos (so EN; em PT nao reescreve, so o probe conta). */
var TYPOS=lang==='en'?[
[/\bautomátically\b/gi,'automatically'],
[/\bautomaticaly\b/gi,'automatically'],
[/\bcostmer\b/gi,'customer'],
[/\bdossiêr\b/gi,'dossier'],
[/\bdossierr\b/gi,'dossier']]:[];
function fixTypos(s){var out=s;
TYPOS.forEach(function(p){out=out.replace(p[0],function(m){
EV.typosFixed++;
return m.charAt(0)===m.charAt(0).toUpperCase()?
p[1].charAt(0).toUpperCase()+p[1].slice(1):p[1]})});
return out}
function fixText(root){try{
var w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{acceptNode:function(n){
var p=n.parentElement;if(!p)return NodeFilter.FILTER_REJECT;
if(/^(SCRIPT|STYLE|CODE|PRE|TEXTAREA|NOSCRIPT)$/.test(p.tagName))
return NodeFilter.FILTER_REJECT;return NodeFilter.FILTER_ACCEPT}});
var nodes=[];while(w.nextNode())nodes.push(w.currentNode);
nodes.forEach(function(n){var v=swap(n.nodeValue);
if(v!==null){var lead=(n.nodeValue.match(/^\s*/)||[''])[0],
tail=(n.nodeValue.match(/\s*$/)||[''])[0];n.nodeValue=lead+v+tail;return}
var t2=fixTypos(n.nodeValue);if(t2!==n.nodeValue)n.nodeValue=t2});
root.querySelectorAll&&root.querySelectorAll('[placeholder],[title],[aria-label],[alt]')
.forEach(function(el){['placeholder','title','aria-label','alt'].forEach(function(a){
var cur=el.getAttribute(a);if(!cur)return;var v=swap(cur);
if(v!==null){el.setAttribute(a,v);return}
var t2=fixTypos(cur);if(t2!==cur)el.setAttribute(a,t2)})});
if(document.title){var dt=fixTypos(document.title);
if(dt!==document.title)document.title=dt}
document.querySelectorAll('meta[name="description"],meta[property="og:description"]')
.forEach(function(m){var c=m.getAttribute('content');if(!c)return;
var t2=fixTypos(c);if(t2!==c)m.setAttribute('content',t2)});
}catch(e){}}
/* 2) Links internos preservam lang. Nunca externo/ancora/pagamento/form. */
function fixLinks(){try{var n=0;
document.querySelectorAll('a[href]').forEach(function(a){
var h=a.getAttribute('href');if(!h)return;
var label=txt(a);
if(label==='PT'||label==='EN')return; /* ancora do seletor: intocavel */
if(a.getAttribute('hreflang')||a.getAttribute('data-lang')||
a.getAttribute('lang'))return;
if(/^(português|portugues|english|pt|en)$/i.test(
(a.getAttribute('aria-label')||'').trim()))return;
if(/^(#|mailto:|tel:|javascript:)/i.test(h))return;
var u;try{u=new URL(h,location.href)}catch(e){return}
if(u.origin!==location.origin)return;
if(u.pathname.indexOf('/api/')===0)return;
if(/stripe\.com|mercadopago|mercado-pago/i.test(u.hostname))return;
var cur=u.searchParams.get('lang');
if(lang==='en'){if(cur==='en')return;u.searchParams.set('lang','en')}
else{if(cur===null||cur==='pt')return;u.searchParams.set('lang','pt')}
a.setAttribute('href',u.pathname+u.search+u.hash);n++});
EV.linksFixed=n}catch(e){}}
/* 3) Seletor: unico, legivel, persistente. Sem criar aparencia nova. */
function selGroups(){try{
var els=[].slice.call(document.querySelectorAll('a,button,[role="button"]'))
.filter(function(el){return txt(el)==='PT'||txt(el)==='EN'});
var out=[];
els.forEach(function(el){if(txt(el)!=='PT')return;var a=el.parentElement;
for(var i=0;i<5&&a;i++,a=a.parentElement){
if(/^(BODY|HTML|HEADER|NAV|MAIN|FOOTER)$/.test(a.tagName))break;
if(txt(a).length>24)break;
if(!els.some(function(x){return txt(x)==='EN'&&a.contains(x)}))continue;
if(a.querySelectorAll('a,button,[role="button"]').length>4)break;
if(a.querySelector('[class*="hamburger" i],[aria-label*="menu" i]'))break;
if(out.indexOf(a)<0)out.push(a);break}});
return out}catch(e){return[]}}
var kept=null,keptParent=null,keptNext=null,keptPath=null,reinserts=0;
function fixSelector(){try{
/* transitorio: hidratacao removeu o mantido -> reinsere o MESMO no,
   mesma rota, max 5x. Nao cria seletor novo nem muda aparencia. */
if(kept&&!document.contains(kept)&&keptParent&&
document.contains(keptParent)&&keptPath===location.pathname&&
reinserts<5){
try{keptParent.insertBefore(kept,
(keptNext&&keptNext.parentNode===keptParent)?keptNext:null);
reinserts++;EV.reinserts=reinserts;EV.selector='reinserted'}catch(e){}}
var gs=selGroups();
if(!gs.length){if(EV.selector==='n/a')EV.selector='absent';return}
var vis=gs.filter(visible);
if(!vis.length&&gs.some(function(g){return g.dataset.gaiaLote6Dupe==='1'})){
gs.forEach(function(g){if(g.dataset.gaiaLote6Dupe==='1'){
delete g.dataset.gaiaLote6Dupe;g.style.removeProperty('display')}});
gs=selGroups();vis=gs.filter(visible)}
if(!vis.length){gs[0].style.removeProperty('display');
gs[0].style.removeProperty('visibility');vis=[gs[0]];
EV.selector='unhidden'}
else if(EV.selector!=='reinserted')EV.selector='visible';
var keep=vis[0];
kept=keep;keptParent=keep.parentElement;keptNext=keep.nextSibling;
keptPath=location.pathname;
gs.forEach(function(g){if(g!==keep&&g.dataset.gaiaLote6Dupe!=='1'){
g.dataset.gaiaLote6Dupe='1';
g.style.setProperty('display','none','important')}});
/* legibilidade minima so no mantido (sem redesenhar) */
try{var cs=getComputedStyle(keep),fixes=0;
if(parseFloat(cs.fontSize)<12){keep.style.fontSize='12px';fixes++}
if(+cs.opacity<1){keep.style.opacity='1';fixes++}
if(cs.visibility==='hidden'){keep.style.visibility='visible';fixes++}
if(cs.color==='rgba(0, 0, 0, 0)'||cs.color==='transparent'){
keep.style.color='inherit';fixes++}
try{keep.querySelectorAll('a,button').forEach(function(c){
var s2=getComputedStyle(c);
if(parseFloat(s2.fontSize)<12){c.style.fontSize='12px';fixes++}
if(+s2.opacity<1){c.style.opacity='1';fixes++}})}catch(e){}
EV.selectorFixes=fixes}catch(e){}
}catch(e){}}
/* 4) Voz: guarda de UI + evidencia. Nunca esconde/desabilita voz por
   idioma, nunca troca voz/timbre (pf_dora/af_heart e do servico). */
function fixVoice(){try{
var els=[].slice.call(document.querySelectorAll(
'a,button,[role="button"],[aria-label],[title]')).filter(function(el){
var s=((el.getAttribute&&el.getAttribute('aria-label'))||'')+' '+
((el.getAttribute&&el.getAttribute('title'))||'')+' '+txt(el);
return /\b(microfone|microphone|mic|voz|voice|ouvir|listen|falar|speak|gravar|record)\b/i.test(s)&&s.length<120});
EV.voiceEls=els.length;
EV.voiceVisible=els.filter(visible).length}catch(e){}}
try{if(window.speechSynthesis&&!window.__gaiaLote6TtsGuard){
window.__gaiaLote6TtsGuard=1;
var origSpeak=window.speechSynthesis.speak.bind(window.speechSynthesis);
window.speechSynthesis.speak=function(u){try{
if(u&&!u.lang)u.lang=(lang==='en'?'en-US':'pt-BR')}catch(e){}
return origSpeak(u)}}}catch(e){}
function run(light){try{if(!document.body)return;
if(!light)fixText(document.body);
fixLinks();fixSelector();if(!light)fixVoice()}catch(e){}}
var timer=null;
function schedule(){if(timer)return;
timer=setTimeout(function(){timer=null;run()},300)}
function init(){run();
try{new MutationObserver(schedule)
.observe(document.body,{childList:true,subtree:true,characterData:true})}catch(e){}
/* janela do transitorio (~2-15s) com folga: 1s x 60s */
var n=0,iv=setInterval(function(){run(true);if(++n>=60)clearInterval(iv)},1000)}
if(document.readyState==='loading'&&!document.body)
document.addEventListener('DOMContentLoaded',init);else init();
}catch(e){}})();
/* gaia-lote6-ingles-links-voz v1 END */
/* gaia-lote3-dash-fix v1 START */
(function(){try{
if(window.__gaiaLote3DashV1)return;window.__gaiaLote3DashV1=1;
var path=location.pathname.replace(/\/+$/,'')||'/';
if(!/^(\/cliente(\.html)?|\/pandora-one(\.html)?|\/tax\/app(\/.*)?|\/admin(\.html)?)$/.test(path))return;
function store(v){try{localStorage.setItem('gaia_lang',v);
localStorage.setItem('gaia-lang-v1',v);localStorage.setItem('gaia-lang',v)}catch(e){}
try{document.cookie='gaia_lang='+v+';path=/;max-age=31536000;SameSite=Lax'}catch(e){}}
function stored(){try{var s=localStorage.getItem('gaia_lang')||
localStorage.getItem('gaia-lang-v1')||localStorage.getItem('gaia-lang');
if(s==='pt'||s==='en')return s}catch(e){}
var m=document.cookie.match(/(?:^|;\s*)gaia_lang=(pt|en)/);return m?m[1]:null}
var param=new URLSearchParams(location.search).get('lang');
if(param!=='pt'&&param!=='en')param=null;
if(param)store(param);
var lang=param||stored()||'pt';
try{document.documentElement.lang=(lang==='en'?'en':'pt-BR')}catch(e){}
/* 1) Residuos: rotulos EXATOS (texto inteiro do no/atributo). Nada livre. */
var PT2EN={'Área do cliente':'Customer area','Area do cliente':'Customer area',
'Painel':'Dashboard','Painel do cliente':'Customer dashboard','Início':'Home',
'Configurações':'Settings','Perfil':'Profile','Assinatura':'Subscription',
'Assinaturas':'Subscriptions','Plano':'Plan','Planos':'Plans','Faturas':'Invoices',
'Pagamentos':'Payments','Usuários':'Users','Usuário':'User','Relatórios':'Reports',
'Documentos':'Documents','Enviar':'Send','Salvar':'Save','Cancelar':'Cancel',
'Voltar':'Back','Buscar':'Search','Carregando':'Loading','Carregando...':'Loading...',
'Sair':'Sign out','Entrar':'Sign in','Cadastrar':'Sign up','Cadastro':'Sign up',
'Login':'Sign in','Senha':'Password','Nome':'Name','Telefone':'Phone',
'Endereço':'Address','Suporte':'Support','Ajuda':'Help','Histórico':'History',
'Notificações':'Notifications','Projetos':'Projects','Projeto':'Project',
'Serviços':'Services','Produtos':'Products','Pedidos':'Orders','Conta':'Account',
'Minha conta':'My account','Meus dados':'My data','Exportar':'Export',
'Importar':'Import','Importar XML':'Import XML','Auditoria':'Audit',
'Notas fiscais':'Tax invoices','Nota fiscal':'Tax invoice','Simulação':'Simulation',
'Dossiê':'Dossier','Resumo':'Summary','Detalhes':'Details','Editar':'Edit',
'Excluir':'Delete','Adicionar':'Add','Novo':'New','Nova':'New','Atualizar':'Refresh',
'Baixar':'Download','Imprimir':'Print','Fechar':'Close','Confirmar':'Confirm',
'Continuar':'Continue','Anterior':'Previous','Próximo':'Next','Visão geral':'Overview',
'Administrador':'Administrator','Administração':'Administration','Ativo':'Active',
'Inativo':'Inactive','Pendente':'Pending','Aprovado':'Approved','Erro':'Error',
'Sucesso':'Success','Olá':'Hello','Bem-vindo':'Welcome','Bem-vinda':'Welcome',
'Exportar meus dados':'Export my data','Excluir minha conta':'Delete my account',
'Excluir meus dados':'Delete my data','Excluir conta':'Delete account',
'Buscar...':'Search...','Pesquisar':'Search'};
var EN2PT={};Object.keys(PT2EN).forEach(function(k){if(!(PT2EN[k] in EN2PT))EN2PT[PT2EN[k]]=k});
/* v2: reverso preferido (colisoes: Sign in->Entrar, nao Login; New->Novo) */
EN2PT['Sign in']='Entrar';EN2PT['New']='Novo';EN2PT['Sign up']='Cadastrar';
var DICT=(lang==='en')?PT2EN:EN2PT;
function swap(s){var t=(s||'').replace(/\s+/g,' ').trim();
return Object.prototype.hasOwnProperty.call(DICT,t)?DICT[t]:null}
function fixText(root){try{
var w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{acceptNode:function(n){
var p=n.parentElement;if(!p)return NodeFilter.FILTER_REJECT;
if(/^(SCRIPT|STYLE|CODE|PRE|TEXTAREA|NOSCRIPT)$/.test(p.tagName))
return NodeFilter.FILTER_REJECT;return NodeFilter.FILTER_ACCEPT}});
var nodes=[];while(w.nextNode())nodes.push(w.currentNode);
nodes.forEach(function(n){var v=swap(n.nodeValue);
if(v!==null){var lead=(n.nodeValue.match(/^\s*/)||[''])[0],
tail=(n.nodeValue.match(/\s*$/)||[''])[0];n.nodeValue=lead+v+tail}});
root.querySelectorAll&&root.querySelectorAll('[placeholder],[title],[aria-label]')
.forEach(function(el){['placeholder','title','aria-label'].forEach(function(a){
var cur=el.getAttribute(a);if(!cur)return;var v=swap(cur);
if(v!==null)el.setAttribute(a,v)})})}catch(e){}}
/* 2) Seletor duplicado: mantem 1o visivel, esconde resto (sem criar novo). */
function txt(el){return (el.textContent||'').replace(/\s+/g,' ').trim()}
function visible(el){try{if(!el.getClientRects().length)return false;
var s=getComputedStyle(el),r=el.getBoundingClientRect();
return s.display!=='none'&&s.visibility!=='hidden'&&+s.opacity>0&&
r.width>0&&r.height>0}catch(e){return false}}
function groups(){try{
var els=[].slice.call(document.querySelectorAll('a,button,[role="button"]'))
.filter(function(el){return txt(el)==='PT'||txt(el)==='EN'});
var out=[];
els.forEach(function(el){if(txt(el)!=='PT')return;var a=el.parentElement;
for(var i=0;i<5&&a;i++,a=a.parentElement){
if(/^(BODY|HTML|HEADER|NAV|MAIN|FOOTER)$/.test(a.tagName))break;
if(txt(a).length>24)break;
if(!els.some(function(x){return txt(x)==='EN'&&a.contains(x)}))continue;
if(a.querySelectorAll('a,button,[role="button"]').length>4)break;
if(a.querySelector('[class*="hamburger" i],[aria-label*="menu" i]'))break;
if(out.indexOf(a)<0)out.push(a);break}});
return out}catch(e){return[]}}
function dedupe(){try{var gs=groups(),vis=gs.filter(visible);
if(!vis.length&&gs.some(function(g){return g.dataset.gaiaLote3Dupe==='1'})){
gs.forEach(function(g){if(g.dataset.gaiaLote3Dupe==='1'){
delete g.dataset.gaiaLote3Dupe;g.style.removeProperty('display')}});
gs=groups();vis=gs.filter(visible)}
if(vis.length)gs.forEach(function(g){
if(g!==vis[0]&&g.dataset.gaiaLote3Dupe!=='1'){
g.dataset.gaiaLote3Dupe='1';g.style.setProperty('display','none','important')}});
}catch(e){}}
/* 3) LGPD pre-login guard (front; backend segue autoridade). */
var LGPD=/^(exportar (meus )?dados|excluir (minha )?(conta|dados)|delete my (data|account)|export my data|delete account)$/i;
var sessionOK=false,probed=false;
function lgpdEls(){try{return [].slice.call(
document.querySelectorAll('a,button,[role="button"],input[type="button"],input[type="submit"]'))
.filter(function(el){return LGPD.test(txt(el)||el.value||'')})}catch(e){return[]}}
function applyLgpd(){try{lgpdEls().forEach(function(el){
if(sessionOK){if(el.dataset.gaiaLote3Lgpd==='1'){
el.style.display=el.dataset.gaiaLote3Prev||'';
el.removeAttribute('aria-hidden');el.disabled=false;
delete el.dataset.gaiaLote3Lgpd;delete el.dataset.gaiaLote3Prev}}
else{if(el.dataset.gaiaLote3Lgpd!=='1'){
el.dataset.gaiaLote3Lgpd='1';el.dataset.gaiaLote3Prev=el.style.display||''}
el.style.setProperty('display','none','important');
el.setAttribute('aria-hidden','true');try{el.disabled=true}catch(e){}}})}catch(e){}}
function signal(){try{
var els=document.querySelectorAll('a,button,[role="button"]');
for(var i=0;i<els.length;i++){var t=txt(els[i]);
if(/^(sair|sign out|logout|log out)$/i.test(t)&&visible(els[i]))return true}
var keys=[];try{for(var j=0;j<localStorage.length;j++)keys.push(localStorage.key(j));
for(var k=0;k<sessionStorage.length;k++)keys.push(sessionStorage.key(k))}catch(e){}
/* v2: chave existe nao basta (ex.: 'user_theme'); exige valor plausivel */
if(keys.some(function(x){if(!x||!/(token|auth|session|jwt)/i.test(x)||/lang/i.test(x))return false;
try{var v=localStorage.getItem(x)||sessionStorage.getItem(x);
return !!v&&v.length>=8&&!/^(null|undefined|false|0)$/i.test(v)}catch(e){return false}}))return true;
if(/(?:^|;\s*)(session|auth|token|jwt)[^=;]*=[^;]+/i.test(document.cookie))return true;
}catch(e){}return false}
function probeSession(){if(probed||sessionOK)return;probed=true;
var urls=['/api/me','/api/auth/me','/api/session'],i=0;
(function next(){if(i>=urls.length||sessionOK)return;
try{fetch(urls[i++],{credentials:'include',headers:{'Accept':'application/json'}})
.then(function(r){if(r&&r.ok){sessionOK=true;applyLgpd()}else next()})
.catch(next)}catch(e){next()}})()}
/* 4) Tofu: U+FFFD / caixa isolada -> '•' + fonte de simbolos so ali. */
function fixTofu(root){try{
var w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{acceptNode:function(n){
var p=n.parentElement;if(!p||/^(SCRIPT|STYLE|CODE|PRE|TEXTAREA)$/.test(p.tagName))
return NodeFilter.FILTER_REJECT;return NodeFilter.FILTER_ACCEPT}});
var nodes=[];while(w.nextNode())nodes.push(w.currentNode);
nodes.forEach(function(n){if(n.nodeValue.indexOf('�')<0&&
!/^\s*[□▯]\s*$/.test(n.nodeValue))return;
n.nodeValue=n.nodeValue.replace(/�/g,'•').replace(/^\s*[□▯]\s*$/,'•');
var p=n.parentElement;if(p){p.dataset.gaiaLote3Tofu='1';
p.style.fontFamily="'Segoe UI Symbol','Noto Sans Symbols 2','Apple Color Emoji',sans-serif"}});
}catch(e){}}

/* 5) Tema claro/contraste SO pandora-one+admin (cliente/tax = lote7/L3,
   dono unico p/ nao colidir): ratio WCAG <4.5 (grande <3) sobre fundo
   solido efetivo -> preto/branco de maior ratio, so folha com texto. */
function lum3(rgb){var m=String(rgb).match(/[\d.]+/g);if(!m||m.length<3)return null;
var c=m.slice(0,3).map(function(x){x=+x/255;
return x<=0.03928?x/12.92:Math.pow((x+0.055)/1.055,2.4)});
return 0.2126*c[0]+0.7152*c[1]+0.0722*c[2]}
function ratio3(a,b){var x=lum3(a),y=lum3(b);
if(x===null||y===null)return null;
return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05)}
function effBg3(el){var n=el;while(n&&n!==document.documentElement){
var s=getComputedStyle(n);
if(s.backgroundImage&&s.backgroundImage!=='none')return null;
var bg=s.backgroundColor;
if(bg&&!/rgba\(0, 0, 0, 0\)|transparent/.test(bg))return bg;
n=n.parentElement}return null}
var diag3={version:2,fixes:0,skipped:0};
window.__gaiaLote3Dash=diag3;
function contrastDash(){try{
if(!/^(\/pandora-one(\.html)?|\/admin(\.html)?)$/.test(path))return;
if(!document.getElementById('gaia-lote3-contrast-style')){
var st=document.createElement('style');st.id='gaia-lote3-contrast-style';
st.textContent='.gaia-lote3-contrast-dark{color:#111!important}'+
'.gaia-lote3-contrast-light{color:#fff!important}';
(document.head||document.documentElement).appendChild(st)}
var n=0;
[].slice.call(document.querySelectorAll(
'main p,main span,main li,main td,main th,main label,main h1,main h2,'+
'main h3,main h4,main a,main button,main small,main strong'))
.forEach(function(el){if(n>=40||!visible(el))return;
var own=[].slice.call(el.childNodes).some(function(c){
return c.nodeType===3&&c.nodeValue.trim().length>=2});
if(!own)return;
var s=getComputedStyle(el),bg=effBg3(el);if(!bg)return;
var r=ratio3(s.color,bg);if(r===null)return;
var fs=parseFloat(s.fontSize)||16,bold=(parseInt(s.fontWeight,10)||400)>=700;
if(r>=((fs>=24||(fs>=18.66&&bold))?3:4.5))return;
el.classList.add((ratio3('#000000',bg)||0)>=(ratio3('#ffffff',bg)||0)?
'gaia-lote3-contrast-dark':'gaia-lote3-contrast-light');n++});
diag3.fixes=n;if(!n)diag3.skipped++;
}catch(e){diag3.skipped++}}
function run(){try{if(!document.body)return;
if(!sessionOK&&signal())sessionOK=true;
fixText(document.body);dedupe();applyLgpd();fixTofu(document.body);contrastDash();
if(!sessionOK)probeSession()}catch(e){}}
var timer=null;
function schedule(){if(timer)return;
timer=setTimeout(function(){timer=null;run()},300)}
function init(){run();
try{new MutationObserver(schedule)
.observe(document.body,{childList:true,subtree:true,characterData:true})}catch(e){}
var n=0,iv=setInterval(function(){run();if(++n>=20)clearInterval(iv)},1500)}
if(document.readyState==='loading'&&!document.body)
document.addEventListener('DOMContentLoaded',init);else init();
}catch(e){}})();
/* gaia-lote3-dash-fix v1 END */
/* gaia-lote7-layout-fix v1 START */
(function(){try{
if(window.__gaiaLote7LayoutV1)return;window.__gaiaLote7LayoutV1=1;
var path=location.pathname.replace(/\/+$/,'')||'/';
var route=null;
if(/^(\/cliente(\.html)?|\/login(\.html)?)$/.test(path))route='cliente-login';
else if(/^\/cadastro(\.html)?$/.test(path))route='cadastro';
else if(/^\/(termos|privacidade)(\.html)?$/.test(path))route='legal';
else if(/^\/planos(\.html)?$/.test(path))route='planos';
else if(/^\/tax(\.html|\/app(\/.*)?)?$/.test(path))route='tax';
if(!route)return; /* home 3D e demais rotas: intocadas */
var diag={version:1,route:route,fixes:[],skipped:[]};
window.__gaiaLote7Layout=diag;
function fix(n){if(diag.fixes.indexOf(n)<0)diag.fixes.push(n)}
function skip(n){if(diag.skipped.indexOf(n)<0)diag.skipped.push(n)}
var root=document.documentElement;
root.classList.add('gaia-lote7-layout');
root.setAttribute('data-gaia-lote7-route',route);
function viewportBucket(){var w=window.innerWidth||0;
root.setAttribute('data-gaia-lote7-viewport',
w<=390?'360-390':w<=768?'768':w<=1024?'1024':'1440')}
viewportBucket();
window.addEventListener('resize',viewportBucket,{passive:true});
var css=[
'html.gaia-lote7-layout{scroll-padding-top:var(--gaia-lote7-header-h,0px)}',
'html.gaia-lote7-layout body{overflow-x:clip}',
'html.gaia-lote7-layout img,html.gaia-lote7-layout video{max-width:100%}',
/* colapso SO de elemento comprovadamente vazio (classe posta via JS) */
'html.gaia-lote7-layout .gaia-lote7-empty{display:none!important}',
/* pai grid do vazio: sem track fantasma (1 filho util=1fr; varios=auto-fit) */
'html.gaia-lote7-layout .gaia-lote7-empty-parent-single{',
'grid-template-columns:1fr!important}',
'html.gaia-lote7-layout .gaia-lote7-empty-parent{',
'grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr))!important}',
/* form abaixo da dobra: ancestrais sem respiro de topo exagerado */
'html.gaia-lote7-layout .gaia-lote7-form-ancestor{margin-top:0!important;',
'padding-top:min(24px,4vh)!important;min-height:0!important}',
'html.gaia-lote7-layout form{max-width:100%}',
'html.gaia-lote7-layout input,html.gaia-lote7-layout select,',
'html.gaia-lote7-layout textarea{max-width:100%;box-sizing:border-box}',
/* botao/link de termos que transborda (cadastro) */
'html.gaia-lote7-layout .gaia-lote7-wrap{white-space:normal!important;',
'overflow-wrap:anywhere;height:auto!important;min-height:44px;',
'max-width:100%;box-sizing:border-box;line-height:1.35}',
/* grade de precos planos/tax: sem orfao 4+1 esticado, alturas iguais */
'html.gaia-lote7-layout .gaia-lote7-grid{display:grid!important;',
'grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr))!important;',
'align-items:stretch;gap:16px;max-width:100%}',
'html.gaia-lote7-layout .gaia-lote7-grid>*{min-width:0;height:100%;',
'box-sizing:border-box}',
/* header fixo tax: main nao nasce sob o header */
'html.gaia-lote7-layout .gaia-lote7-below-header{',
'padding-top:calc(var(--gaia-lote7-header-h,0px) + 16px)!important}',
/* CTA tax com contraste baixo: reforco sem trocar cor da marca */
'html.gaia-lote7-layout .gaia-lote7-cta-contrast{font-weight:700!important;',
'text-decoration:underline!important;outline:2px solid currentColor;',
'outline-offset:2px}',
/* tema claro invertido no cliente: so o elemento afetado */
'html.gaia-lote7-layout .gaia-lote7-contrast-dark{color:#111!important}',
'html.gaia-lote7-layout .gaia-lote7-contrast-light{color:#fff!important}',
'@media (max-width:768px){',
'html.gaia-lote7-layout .gaia-lote7-grid{',
'grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr))!important}',
'html.gaia-lote7-layout form{width:100%}}',
'@media (max-width:390px){',
'html.gaia-lote7-layout .gaia-lote7-grid{grid-template-columns:1fr!important}}'
].join('');
function ensureStyle(){if(document.getElementById('gaia-lote7-layout-style'))return;
var s=document.createElement('style');s.id='gaia-lote7-layout-style';
s.textContent=css;(document.head||root).appendChild(s);fix('css-escopado')}
function txt(el){return (el&&el.textContent||'').replace(/\s+/g,' ').trim()}
function visible(el){try{if(!el||!el.getClientRects().length)return false;
var s=getComputedStyle(el),r=el.getBoundingClientRect();
return s.display!=='none'&&s.visibility!=='hidden'&&+s.opacity>0&&
r.width>0&&r.height>0}catch(e){return false}}
/* Vazio de verdade: sem texto, interativo, midia ou background. */
function trulyEmpty(el){try{
if(txt(el))return false;
if(el.querySelector('a,button,input,select,textarea,img,video,canvas,svg,'+
'iframe,[role="button"],form'))return false;
var s=getComputedStyle(el);
if(s.backgroundImage&&s.backgroundImage!=='none')return false;
return true}catch(e){return false}}
/* 1/2/6) Coluna/cartao vazio: irmao com conteudo + pai layout. */
function collapseEmpty(){try{
var sel='aside,section,div';
var els=[].slice.call(document.querySelectorAll(sel));
var done=0;
els.forEach(function(el){
if(done>=6||el.classList.contains('gaia-lote7-empty'))return;
if(!visible(el)||!trulyEmpty(el))return;
var r=el.getBoundingClientRect();
if(r.width<80||r.height<80)return; /* respiro pequeno: nao mexe */
var parent=el.parentElement;if(!parent)return;
var ps=getComputedStyle(parent);
if(!/grid|flex/.test(ps.display))return;
var siblings=[].slice.call(parent.children).filter(function(x){return x!==el});
if(!siblings.some(function(x){return txt(x).length>20}))return;
el.classList.add('gaia-lote7-empty');
el.setAttribute('data-gaia-lote7','empty-collapsed');done++;
if(/grid/.test(ps.display)){var util=siblings.filter(function(x){
return visible(x)&&txt(x).length>20}).length;
parent.classList.add(util<=1?'gaia-lote7-empty-parent-single':
'gaia-lote7-empty-parent')}});
if(done)fix('vazio-colapsado:'+done);else skip('sem-vazio-inequivoco');
}catch(e){skip('vazio-erro')}}
/* 1) Form abaixo da dobra (login/cadastro). */
function formBelowFold(){try{
if(route!=='cliente-login'&&route!=='cadastro')return;
var form=document.querySelector('form');
if(!form||!visible(form)){skip('form-ausente-ou-oculto');return}
var top=form.getBoundingClientRect().top;
if(top<=(window.innerHeight||0)*0.9){skip('form-acima-da-dobra');return}
var el=form.parentElement,n=0;
while(el&&n<4&&!/^(BODY|HTML)$/.test(el.tagName)){
el.classList.add('gaia-lote7-form-ancestor');el=el.parentElement;n++}
fix('form-abaixo-da-dobra:top='+Math.round(top));
}catch(e){skip('form-erro')}}
/* 7) Botao/link de termos transbordando (cadastro; inofensivo fora). */
function wrapTerms(){try{
var n=0;
[].slice.call(document.querySelectorAll('a,button,[role="button"]'))
.forEach(function(el){
if(!/termos|privacidade|terms|privacy/i.test(txt(el)))return;
if(el.scrollWidth>el.clientWidth+2||txt(el).length>40){
el.classList.add('gaia-lote7-wrap');n++}});
if(n)fix('termos-wrap:'+n);
}catch(e){skip('termos-erro')}}
/* 4) Hamburguer: nunca remover; so aria-label/expanded/controls. */
function hamburger(){try{
var cands=[].slice.call(document.querySelectorAll('a,button,[role="button"]'))
.filter(function(el){
var t=txt(el),al=(el.getAttribute('aria-label')||''),
cl=(el.className&&el.className.baseVal!==undefined?'':String(el.className||''));
return t==='☰'||/^(menu|abrir menu|open menu)$/i.test(al)||
/hamburger|menu-toggle|nav-toggle/i.test(cl)});
if(!cands.length){skip('hamburguer-ausente');return}
var navs=[].slice.call(document.querySelectorAll('nav'));
cands.forEach(function(el){
if(!el.getAttribute('aria-label'))el.setAttribute('aria-label','Menu');
var target=null;
var cid=el.getAttribute('aria-controls');
if(cid)target=document.getElementById(cid);
else if(navs.length===1){target=navs[0];
if(!target.id)target.id='gaia-lote7-nav';
el.setAttribute('aria-controls',target.id)}
else skip('hamburguer-nav-ambiguo:sem-aria-controls');
function sync(){if(target)el.setAttribute('aria-expanded',
visible(target)?'true':'false');
else if(!el.hasAttribute('aria-expanded'))
el.setAttribute('aria-expanded','false')}
sync();
/* listener ADICIONAL passivo, UMA vez (run() repete via observer/interval) */
if(!el.dataset.gaiaLote7Hamb){el.dataset.gaiaLote7Hamb='1';
el.addEventListener('click',function(){setTimeout(sync,50);setTimeout(sync,350)})}
});
fix('hamburguer-aria:'+cands.length);
}catch(e){skip('hamburguer-erro')}}
/* 3/5) Grade de precos (planos/tax) + planos EN sem cards. */
function pricingGrid(){try{
if(route!=='planos'&&route!=='tax')return;
var price=/R\$\s?\d|US\$\s?\d|\$\s?\d+[.,]\d{2}/;
/* v2: Map - objeto {} colidia (chave '[object HTMLDivElement]' p/ todos) */
var parents=new Map();
[].slice.call(document.querySelectorAll('div,section,article,li'))
.forEach(function(el){
if(!price.test(txt(el))||txt(el).length>600)return;
var p=el.parentElement;if(!p)return;
var v=parents.get(p)||{el:p,cards:0};v.cards++;parents.set(p,v)});
var best=null;
parents.forEach(function(v){
if(v.cards>=3&&(!best||v.cards>best.cards))best=v});
var lang=(new URLSearchParams(location.search).get('lang'))||
(document.documentElement.lang||'pt').slice(0,2);
if(!best){skip(route==='planos'&&lang==='en'?
'PLANOS_EN_SEM_CARDS:nao-inventar-nao-desocultar-PT(lote4)':
'sem-grade-de-precos-inequivoca');return}
var ps=getComputedStyle(best.el);
if(!/grid|flex/.test(ps.display)){skip('grade-pai-nao-grid-flex');return}
best.el.classList.add('gaia-lote7-grid');
fix('grade-precos:cards='+best.cards);
}catch(e){skip('grade-erro')}}
function lum(rgb){var m=String(rgb).match(/[\d.]+/g);if(!m||m.length<3)return null;
var c=m.slice(0,3).map(function(x){x=+x/255;
return x<=0.03928?x/12.92:Math.pow((x+0.055)/1.055,2.4)});
return 0.2126*c[0]+0.7152*c[1]+0.0722*c[2]}
function contrast(a,b){var x=lum(a),y=lum(b);
if(x===null||y===null)return null;
return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05)}
/* 5) Tax: header fixo cobre topo + contraste CTA. */
function taxHeaderCta(){try{
if(route!=='tax')return;
var heads=[].slice.call(document.querySelectorAll('header,[class*="header" i]'))
.filter(function(el){var s=getComputedStyle(el);
return (s.position==='fixed'||s.position==='sticky')&&visible(el)});
if(heads.length===1){
var h=Math.round(heads[0].getBoundingClientRect().height);
root.style.setProperty('--gaia-lote7-header-h',h+'px');
var main=document.querySelector('main')||document.body.firstElementChild;
if(main&&main.getBoundingClientRect().top<h){
main.classList.add('gaia-lote7-below-header');fix('tax-header-offset:'+h+'px')}
else fix('tax-scroll-padding:'+h+'px');
}else skip('tax-header-ambiguo:'+heads.length);
var n=0;
[].slice.call(document.querySelectorAll('a,button,[role="button"]'))
.forEach(function(el){if(!visible(el))return;
if(!/assinar|contratar|come[çc]ar|subscribe|start|plano|plan/i.test(txt(el)))return;
var s=getComputedStyle(el);
var bg=s.backgroundColor;
if(!bg||/rgba\(0, 0, 0, 0\)|transparent/.test(bg))return;
var ratio=contrast(s.color,bg);
if(ratio!==null&&ratio<4.5){el.classList.add('gaia-lote7-cta-contrast');
/* outline sozinho nao sobe o ratio: cor preto/branco de maior contraste */
el.classList.add((contrast('#000000',bg)||0)>=(contrast('#ffffff',bg)||0)?
'gaia-lote7-contrast-dark':'gaia-lote7-contrast-light');n++}});
if(n)fix('tax-cta-contraste:'+n);
}catch(e){skip('tax-erro')}}
/* 6) Tema claro/contraste (L3 dono; lote3 cobre pandora/admin):
   texto com ratio WCAG <4.5 (texto grande <3) sobre fundo solido efetivo
   (sobe ancestrais; gradiente/imagem = pula, nao adivinha) -> preto ou
   branco, o de MAIOR ratio. So elemento folha com texto proprio. */
function effBg(el){var n=el;while(n&&n!==document.documentElement){
var s=getComputedStyle(n);
if(s.backgroundImage&&s.backgroundImage!=='none')return null;
var bg=s.backgroundColor;
if(bg&&!/rgba\(0, 0, 0, 0\)|transparent/.test(bg))return bg;
n=n.parentElement}return null}
function temaClaroContrast(){try{
if(route==='tax')return; /* tax: CTA acima; resto e dashboard lote3 */
var n=0;
[].slice.call(document.querySelectorAll(
'main p,main span,main li,main td,main th,main label,main h1,main h2,'+
'main h3,main h4,main a,main button,main small,main strong'))
.forEach(function(el){if(n>=40||!visible(el))return;
var own=[].slice.call(el.childNodes).some(function(c){
return c.nodeType===3&&c.nodeValue.trim().length>=2});
if(!own)return;
var s=getComputedStyle(el),bg=effBg(el);if(!bg)return;
var ratio=contrast(s.color,bg);if(ratio===null)return;
var fs=parseFloat(s.fontSize)||16,bold=(parseInt(s.fontWeight,10)||400)>=700;
var min=(fs>=24||(fs>=18.66&&bold))?3:4.5;
if(ratio>=min)return;
el.classList.add((contrast('#000000',bg)||0)>=(contrast('#ffffff',bg)||0)?
'gaia-lote7-contrast-dark':'gaia-lote7-contrast-light');n++});
if(n)fix('tema-claro-contraste:'+n);else skip('contraste-ok-ou-sem-fundo-solido');
}catch(e){skip('contraste-erro')}}
function run(){try{if(!document.body)return;
ensureStyle();collapseEmpty();formBelowFold();wrapTerms();hamburger();
pricingGrid();taxHeaderCta();temaClaroContrast();
}catch(e){}}
var timer=null;
function schedule(){if(timer)return;
timer=setTimeout(function(){timer=null;run()},300)}
function init(){run();
try{new MutationObserver(schedule)
.observe(document.body,{childList:true,subtree:true})}catch(e){}
var n=0,iv=setInterval(function(){run();if(++n>=10)clearInterval(iv)},1500)}
if(document.readyState==='loading'&&!document.body)
document.addEventListener('DOMContentLoaded',init);else init();
}catch(e){}})();
/* gaia-lote7-layout-fix v1 END */
/* gaia-lote5-home-mobile-en v1 START */
(function(){try{
if(window.__gaiaLote5V1)return;window.__gaiaLote5V1=1;
var path=location.pathname.replace(/\/+$/,'')||'/';
var isHome=(path==='/'||path==='/index.html'||path==='/home'||path==='/home.html');
var isTax=(path==='/tax'||path==='/tax/planos'||path.indexOf('/tax/')===0);
if(!isHome&&!isTax)return;
function store(v){try{localStorage.setItem('gaia_lang',v);
localStorage.setItem('gaia-lang-v1',v);localStorage.setItem('gaia-lang',v)}catch(e){}
try{document.cookie='gaia_lang='+v+';path=/;max-age=31536000;SameSite=Lax;Secure'}catch(e){}}
function stored(){try{var s=localStorage.getItem('gaia_lang')||
localStorage.getItem('gaia-lang-v1')||localStorage.getItem('gaia-lang');
if(s==='pt'||s==='en')return s}catch(e){}
var m=document.cookie.match(/(?:^|;\s*)gaia_lang=(pt|en)/);return m?m[1]:null}
var param=new URLSearchParams(location.search).get('lang');
if(param!=='pt'&&param!=='en')param=null;
if(param)store(param);
var lang=param||stored()||'pt';
try{document.documentElement.lang=(lang==='en'?'en':'pt-BR')}catch(e){}
var EV=window.__gaiaLote5Evidence={path:path,lang:lang,selector:'n/a',
buttons:0,buttonsFixed:0,labels:0,overlaps:0,nudged:0,canvas:0,fps:null,
innerWidth:window.innerWidth,scrollWidth:0,dpr:window.devicePixelRatio||1};
function txt(el){return (el.textContent||'').replace(/\s+/g,' ').trim()}
function visible(el){try{if(!el.getClientRects().length)return false;
var s=getComputedStyle(el),r=el.getBoundingClientRect();
return s.display!=='none'&&s.visibility!=='hidden'&&+s.opacity>0&&
r.width>0&&r.height>0}catch(e){return false}}
/* Links internos preservam lang (EN aditivo; PT nao ganha parametro novo).
   Nunca toca externo, ancora, mailto/tel, nem checkout/pagamento. */
function fixLinks(){try{if(lang!=='en')return;
document.querySelectorAll('a[href]').forEach(function(a){
var h=a.getAttribute('href');if(!h)return;
if(/^(#|mailto:|tel:|javascript:)/i.test(h))return;
var u;try{u=new URL(h,location.href)}catch(e){return}
if(u.origin!==location.origin)return;
if(/stripe\.com|mercadopago|mercado-pago/i.test(u.hostname))return;
if(u.searchParams.get('lang')==='en')return;
u.searchParams.set('lang','en');
a.setAttribute('href',u.pathname+u.search+u.hash)})}catch(e){}}
/* Dicionario EXATO de rotulos da home (so EN; PT intacto). Sem preco,
   sem texto de negocio inventado, sem traducao livre. */
var PT2EN={'Início':'Home','Inicio':'Home','Planos':'Plans','Preços':'Pricing',
'Serviços':'Services','Produtos':'Products','Suporte':'Support','Ajuda':'Help',
'Entrar':'Sign in','Cadastrar':'Sign up','Cadastro':'Sign up','Login':'Sign in',
'Área do cliente':'Customer area','Area do cliente':'Customer area',
'Começar agora':'Get started','Saiba mais':'Learn more',
'Fale conosco':'Contact us','Automação':'Automation','Sites':'Websites',
'Inteligência artificial':'Artificial intelligence','Mensal':'Monthly',
'Assinatura':'Subscription','Conta':'Account','Minha conta':'My account',
'Voltar':'Back','Continuar':'Continue','Enviar':'Send','Fechar':'Close'};
function fixText(root){try{if(lang!=='en')return;
var w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{acceptNode:function(n){
var p=n.parentElement;if(!p)return NodeFilter.FILTER_REJECT;
if(/^(SCRIPT|STYLE|CODE|PRE|TEXTAREA|NOSCRIPT)$/.test(p.tagName))
return NodeFilter.FILTER_REJECT;return NodeFilter.FILTER_ACCEPT}});
var nodes=[];while(w.nextNode())nodes.push(w.currentNode);
nodes.forEach(function(n){var t=n.nodeValue.replace(/\s+/g,' ').trim();
if(Object.prototype.hasOwnProperty.call(PT2EN,t)){
var lead=(n.nodeValue.match(/^\s*/)||[''])[0],
tail=(n.nodeValue.match(/\s*$/)||[''])[0];n.nodeValue=lead+PT2EN[t]+tail}});
root.querySelectorAll&&root.querySelectorAll('[placeholder],[title],[aria-label]')
.forEach(function(el){['placeholder','title','aria-label'].forEach(function(a){
var cur=el.getAttribute(a);if(!cur)return;
var t=cur.replace(/\s+/g,' ').trim();
if(Object.prototype.hasOwnProperty.call(PT2EN,t))el.setAttribute(a,PT2EN[t])})});
}catch(e){}}
/* Seletor PT|EN existente: reexibe se oculto, esconde duplicatas.
   Se nao existe, NAO cria aparencia nova (pill e do lote-seletor). */
function selGroups(){try{
var els=[].slice.call(document.querySelectorAll('a,button,[role="button"]'))
.filter(function(el){return txt(el)==='PT'||txt(el)==='EN'});
var out=[];
els.forEach(function(el){if(txt(el)!=='PT')return;var a=el.parentElement;
for(var i=0;i<5&&a;i++,a=a.parentElement){
if(/^(BODY|HTML|HEADER|NAV|MAIN|FOOTER)$/.test(a.tagName))break;
if(txt(a).length>24)break;
if(!els.some(function(x){return txt(x)==='EN'&&a.contains(x)}))continue;
if(a.querySelectorAll('a,button,[role="button"]').length>4)break;
if(out.indexOf(a)<0)out.push(a);break}});
return out}catch(e){return[]}}
function fixSelector(){try{var gs=selGroups();
if(!gs.length){EV.selector='absent';return}
var vis=gs.filter(visible);
if(!vis.length){gs[0].style.removeProperty('display');
gs[0].style.removeProperty('visibility');vis=[gs[0]];EV.selector='unhidden'}
else EV.selector='visible';
gs.forEach(function(g){if(g!==vis[0]&&g.dataset.gaiaLote5Dupe!=='1'){
g.dataset.gaiaLote5Dupe='1';g.style.setProperty('display','none','important')}});
}catch(e){}}
/* Botoes [01]-[04]: acao visivel sem inventar destino nem redesenhar. */
function withLang(h){try{var u=new URL(h,location.href);
if(u.origin!==location.origin)return h;
if(lang==='en')u.searchParams.set('lang','en');
return u.pathname+u.search+u.hash}catch(e){return h}}
function fixButtons(){try{
var all=[].slice.call(document.querySelectorAll(
'a,button,[role="button"],div,span,li'));
var hits=all.filter(function(el){var t=txt(el);
return /^\[0[1-4]\](\s|·|-|$)/.test(t)&&t.length<80&&
![].slice.call(el.children).some(function(c){
return /^\[0[1-4]\](\s|·|-|$)/.test(txt(c))})});
EV.buttons=hits.length;var fixed=0;
hits.forEach(function(el){
var interactive=/^(A|BUTTON)$/.test(el.tagName)||
el.getAttribute('role')==='button';
try{if(getComputedStyle(el).pointerEvents==='none')
el.style.setProperty('pointer-events','auto')}catch(e){}
if(interactive)return;
if(el.dataset.gaiaLote5Btn==='1')return;
el.dataset.gaiaLote5Btn='1';fixed++;
el.setAttribute('role','button');el.setAttribute('tabindex','0');
el.style.cursor='pointer';
if(!el.getAttribute('aria-label'))el.setAttribute('aria-label',txt(el));
function act(){try{
var dh=el.getAttribute('data-href')||el.getAttribute('data-url');
var dt=el.getAttribute('data-target');
el.setAttribute('aria-pressed',
el.getAttribute('aria-pressed')==='true'?'false':'true');
var prev=el.style.outline;el.style.outline='2px solid currentColor';
setTimeout(function(){el.style.outline=prev},600);
try{document.dispatchEvent(new CustomEvent('gaia-lote5-action',
{detail:{label:txt(el)}}))}catch(e){}
if(dh){location.href=withLang(dh);return}
if(dt){var t=document.querySelector(dt);
if(t)t.scrollIntoView({behavior:'smooth',block:'start'})}
}catch(e){}}
el.addEventListener('click',act);
el.addEventListener('keydown',function(ev){
if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();act()}})});
EV.buttonsFixed=fixed}catch(e){}}
/* Rotulos orbitais: nao bloqueiam clique; sobreposicao desce <=48px.
   So label nao-interativo absoluto/fixo; interativo nunca e movido. */
function fixLabels(){try{
var els=[].slice.call(document.querySelectorAll(
'[class*="orbit" i],[id*="orbit" i],[class*="label" i],[class*="tag" i],'+
'[class*="chip" i],[class*="node" i]')).filter(function(el){
if(/^(A|BUTTON)$/.test(el.tagName)||el.getAttribute('role')==='button')
return false;
if(el.hasAttribute&&el.hasAttribute('onclick'))return false;
if(el.closest&&el.closest('header,nav,footer,a,button,[role="button"]'))return false;
var t=txt(el);if(!t||t.length>40)return false;
try{var p=getComputedStyle(el).position;
return (p==='absolute'||p==='fixed')&&visible(el)}catch(e){return false}});
EV.labels=els.length;
els.forEach(function(el){
try{if(getComputedStyle(el).pointerEvents!=='none')
el.style.setProperty('pointer-events','none')}catch(e){}});
var overlaps=0,nudged=0;
for(var i=0;i<els.length;i++)for(var j=i+1;j<els.length;j++){
var a=els[i].getBoundingClientRect(),b=els[j].getBoundingClientRect();
var ox=Math.min(a.right,b.right)-Math.max(a.left,b.left);
var oy=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top);
if(ox>4&&oy>4){overlaps++;
if(els[j].dataset.gaiaLote5Nudge!=='1'){
els[j].dataset.gaiaLote5Nudge='1';
var dy=Math.min(Math.ceil(oy)+4,48);
var cur=els[j].style.transform||'';
els[j].style.transform=(cur?cur+' ':'')+'translateY('+dy+'px)';
nudged++}}}
EV.overlaps=overlaps;EV.nudged=nudged}catch(e){}}
/* Mobile minimo aditivo: viewport se ausente + overflow-x <=500px.
   Nao toca canvas/hero/animacao. */
function fixMobile(){try{
if(!document.querySelector('meta[name="viewport"]')){
var m=document.createElement('meta');m.name='viewport';
m.content='width=device-width, initial-scale=1';
(document.head||document.documentElement).appendChild(m);
EV.viewportAdded=1}
if(!document.getElementById('gaia-lote5-mobile')){
var st=document.createElement('style');st.id='gaia-lote5-mobile';
st.textContent='@media (max-width:500px){html,body{overflow-x:hidden;overflow-x:clip}}';
(document.head||document.documentElement).appendChild(st)}
EV.innerWidth=window.innerWidth;
EV.scrollWidth=document.documentElement.scrollWidth}catch(e){}}
/* WebGL/FPS: SOMENTE coleta. Nunca criar contexto (colide com o
   renderer original), nunca mudar pixelRatio/animacao. */
var fpsDone=false;
function collectGl(){try{
var cs=document.querySelectorAll('canvas');EV.canvas=cs.length;
EV.canvasSizes=[].slice.call(cs).map(function(c){
return c.clientWidth+'x'+c.clientHeight});
if(fpsDone||!window.requestAnimationFrame)return;fpsDone=true;
var frames=0,t0=performance.now();
(function tick(){frames++;
if(performance.now()-t0<1000)requestAnimationFrame(tick);
else{EV.fps=Math.round(frames*1000/(performance.now()-t0));
try{document.documentElement.setAttribute(
'data-gaia-lote5-fps',String(EV.fps))}catch(e){}
try{console.info('[gaia-lote5] evidence',JSON.stringify(EV))}catch(e){}}})();
}catch(e){}}
function run(){try{if(!document.body)return;
fixLinks();
if(isHome){fixMobile();fixText(document.body);fixSelector();
fixButtons();fixLabels();collectGl()}
else{EV.taxRoute=path;fixText(document.body)}
}catch(e){}}
var timer=null;
function schedule(){if(timer)return;
timer=setTimeout(function(){timer=null;run()},300)}
function init(){run();
try{new MutationObserver(schedule)
.observe(document.body,{childList:true,subtree:true})}catch(e){}
var n=0,iv=setInterval(function(){run();if(++n>=8)clearInterval(iv)},1500)}
if(document.readyState==='loading'&&!document.body)
document.addEventListener('DOMContentLoaded',init);else init();
}catch(e){}})();
/* gaia-lote5-home-mobile-en v1 END */

