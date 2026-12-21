/*pendencias2-lang*/(function(){try{var q=new URLSearchParams(location.search).get('lang');var h=(document.documentElement.lang||'').toLowerCase();if(q==='en'||q==='pt')localStorage.setItem('gaia_lang',q);else if(h.indexOf('pt')===0)localStorage.setItem('gaia_lang','pt');else if(h.indexOf('en')===0)localStorage.setItem('gaia_lang','en');}catch(e){}})();
/* gpc5 20261215 EN cliente + planos fallback */
(function(){if(window.__gpc5)return;window.__gpc5=1;
function en(){try{var p=new URLSearchParams(location.search);if(p.get('lang')==='en')return true;if(p.get('lang')==='pt')return false;var l=localStorage.getItem('gaia-lang')||localStorage.getItem('gaia_lang')||'';if(/en/i.test(l))return true;if(/^en/i.test(document.documentElement.lang||''))return true;var b=document.querySelector('[aria-pressed="true"]');return !!(b&&/^EN$/i.test((b.textContent||'').trim()))}catch(e){return false}}
var TR={'Sua Gaia hoje':'Your Gaia today','Plano atual':'Current plan','Pedidos':'Orders','Projetos':'Projects','Quota / uso':'Quota / usage','+ Novo pedido':'+ New order','Novo pedido':'New order','Nenhum pedido ainda':'No orders yet','Fazer meu primeiro pedido':'Place my first order','Abrir novo projeto/chamado':'Open a new project/ticket','Planos e upgrade':'Plans and upgrade','Ver planos':'View plans','Entrar':'Sign in','Criar conta':'Create account','Atualizar pedidos':'Refresh orders','Consultar projetos':'Check projects','Meus pedidos e briefings':'My orders and briefings','Meus projetos e chamados':'My projects and tickets','Sair da conta':'Sign out','Tipo de serviço':'Service type','Descrição':'Description','Prazo desejado':'Desired deadline','Faixa de investimento':'Budget range','Enviar pedido':'Submit order','Fechar':'Close','Anexos':'Attachments','Título':'Title'};
var USD={'R$ 39,90':'US$ 9.90','R$ 79,90':'US$ 29.90','R$ 149,90':'US$ 79.90','R$ 0,00':'US$ 0.00','R$ 2.497,00':'US$ 749','R$ 3.500,00':'US$ 999','R$ 997,00':'US$ 299','R$ 797,00':'US$ 239','R$ 497,00':'US$ 149','R$ 197,00':'US$ 59','R$ 147,00':'US$ 44','R$ 97,00':'US$ 29','R$ 99,90':'US$ 29.90','R$ 49,90':'US$ 14.90','R$ 29,90':'US$ 8.90','R$ 19,90':'US$ 5.90'};
function walk(map){var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),n;while(n=w.nextNode()){var v=n.nodeValue,o=v;Object.keys(map).forEach(function(k){if(v.indexOf(k)>=0)v=v.split(k).join(map[k])});if(v!==o)n.nodeValue=v}}
function quota(){walk({'10 chamadas (modo projetos)':'50 chamadas/dia (modo projetos)','10 chamadas + execução robusta':'150 chamadas/dia + execução robusta','300 chamadas/dia no Studio':'400 chamadas/dia no Studio','10 calls (project mode)':'50 calls/day (project mode)','10 calls + robust execution':'150 calls/day + robust execution','300 calls/day on Studio':'400 calls/day on Studio'})}
function checkoutEN(){/* retired: canonical Stripe EN checkout links preserved */}
function planos5(){if(!/\/planos/.test(location.pathname))return;if(document.getElementById('gpc2-planos')||document.getElementById('gpc5-planos'))return;var E=en();var s=document.createElement('section');s.id='gpc5-planos';s.className='gpc2 gpc2-sec';
var nem=E?[['Nemesis Free','US$ 0.00','10 calls total'],['Nemesis Starter','US$ 9.90','50 calls/day'],['Nemesis Pro','US$ 29.90','150 calls/day'],['Nemesis Studio','US$ 79.90','400 calls/day']]:[['Nemesis Free','R$ 0','10 chamadas no total'],['Nemesis Starter','R$ 39,90','50 chamadas/dia'],['Nemesis Pro','R$ 79,90','150 chamadas/dia'],['Nemesis Studio','R$ 149,90','400 chamadas/dia']];
var tax=E?[['Tax Individual','US$ 9.90','300 calls/day'],['Tax Accountant','US$ 19.90','300 calls/day'],['Tax Law','US$ 29.90','300 calls/day'],['Tax Office','US$ 59.90','300 calls/day'],['Tax Business','US$ 119.90','300 calls/day']]:[['Tax Individual','R$ 49,90','300 chamadas/dia'],['Tax Contador','R$ 99,90','300 chamadas/dia'],['Tax Advocacia','R$ 149,90','300 chamadas/dia'],['Tax Escritório','R$ 299,90','300 chamadas/dia'],['Tax Empresarial','R$ 599,90','300 chamadas/dia']];
function cards(l){return l.map(function(p){return '<article class="gpc2-card"><h3>'+p[0]+'</h3><div class="gpc2-price">'+p[1]+'<small>/'+(E?'mo':'mês')+'</small></div><ul><li><b>'+p[2]+'</b></li></ul></article>'}).join('')}
s.innerHTML='<h2>'+(E?'GAIA plans':'Planos GAIA')+'</h2><p class="gpc2-sub">'+(E?'Nemesis to create and automate. Tax for fiscal operations. USD pricing; checkout coming soon.':'Nemesis para criar e automatizar. Tax para operação fiscal. Preços em BRL, sem fidelidade.')+'</p><div class="gpc2-tabs" role="tablist"><button class="gpc2-tab" role="tab" aria-selected="true" data-gpc5tab="nem">Nemesis</button><button class="gpc2-tab" role="tab" aria-selected="false" data-gpc5tab="tax">GAIA TAX</button></div><div class="gpc2-grid" id="gpc5-cards">'+cards(nem)+'</div>'
+ '<div class="gpc2-tablewrap"><table class="gpc2-table"><thead><tr><th>'+(E?'Plan':'Plano')+'</th><th>'+(E?'Price':'Preço')+'</th><th>Quota</th></tr></thead><tbody>'+nem.concat(tax).map(function(p){return '<tr><td>'+p[0]+'</td><td>'+p[1]+'</td><td>'+p[2]+'</td></tr>'}).join('')+'</tbody></table></div>'
+ '<div class="gpc2-faq"><h3>'+(E?'Frequently asked questions':'Perguntas frequentes')+'</h3><details><summary>'+(E?'What are the quotas?':'Quais são as quotas?')+'</summary><p>Free: 10 '+(E?'total':'no total')+'. Starter: 50/'+(E?'day':'dia')+'. Pro: 150/'+(E?'day':'dia')+'. Studio: 400/'+(E?'day':'dia')+'. Tax: 300/'+(E?'day':'dia')+'.</p></details><details><summary>'+(E?'Is Tax certified?':'O Tax é homologado?')+'</summary><p>'+(E?'No. GAIA TAX is not certified by Receita Federal.':'Não. O GAIA TAX não é homologado pela Receita Federal.')+'</p></details></div>';
var anchor=[].slice.call(document.querySelectorAll('h2')).filter(function(h){return /Assinaturas mensais|Monthly Subscriptions/.test(h.textContent)})[0];
if(anchor&&anchor.parentNode)anchor.parentNode.insertBefore(s,anchor);else (document.querySelector('main')||document.body).appendChild(s);
[].slice.call(s.querySelectorAll('[data-gpc5tab]')).forEach(function(b){b.onclick=function(){[].slice.call(s.querySelectorAll('[data-gpc5tab]')).forEach(function(x){x.setAttribute('aria-selected','false')});b.setAttribute('aria-selected','true');document.getElementById('gpc5-cards').innerHTML=cards(b.dataset.gpc5tab==='tax'?tax:nem)}})}
function apply(){try{quota();if(en()){walk(TR);walk(USD);checkoutEN()}planos5()}catch(e){}}
var iv=setInterval(apply,3000);setTimeout(function(){clearInterval(iv)},25000);apply();})();

/* GAIA planos/cliente v2 20261215 - camada aditiva */
(function(){if(window.__gpc2)return;window.__gpc2=1;
var css=""
+".gpc2{--bg:#09090B;--card:#111114;--elev:#18181B;--bd:rgba(255,255,255,.08);--tx:#F4F4F5;--mut:#A1A1AA;--yel:#FACC15;font-variant-numeric:tabular-nums}"
+".gpc2-sec{max-width:1180px;margin:18px auto;padding:20px;background:var(--card,#111114);border:1px solid rgba(255,255,255,.08);border-radius:16px;color:#F4F4F5}"
+".gpc2-sec h2{margin:0 0 6px;font-size:clamp(22px,3vw,32px)} .gpc2-sub{color:#A1A1AA;margin:0 0 14px}"
+".gpc2-tabs{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0 14px} .gpc2-tab{background:#18181B;color:#F4F4F5;border:1px solid rgba(255,255,255,.14);border-radius:999px;padding:9px 18px;cursor:pointer;font-weight:700}"
+".gpc2-tab[aria-selected=true]{background:#FACC15;color:#111;border-color:#FACC15}"
+".gpc2-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px}"
+".gpc2-card{background:#18181B;border:1px solid rgba(255,255,255,.08);border-radius:14px;padding:16px;display:flex;flex-direction:column;gap:6px}"
+".gpc2-card h3{margin:0;font-size:17px} .gpc2-price{font-size:26px;font-weight:800} .gpc2-price small{font-size:13px;color:#A1A1AA;font-weight:600}"
+".gpc2-card ul{margin:4px 0 10px;padding-left:17px;color:#D4D4D8;font-size:14px;line-height:1.45}"
+".gpc2-btn{margin-top:auto;display:inline-block;text-align:center;background:#FACC15;color:#111!important;font-weight:800;border:0;border-radius:10px;padding:11px 14px;cursor:pointer;text-decoration:none}"
+".gpc2-btn2{background:#27272A;color:#F4F4F5!important;border:1px solid rgba(255,255,255,.16)}"
+".gpc2-tablewrap{overflow-x:auto;margin-top:16px;border:1px solid rgba(255,255,255,.08);border-radius:12px}"
+".gpc2-table{border-collapse:collapse;width:100%;min-width:760px;font-size:14px;font-variant-numeric:tabular-nums}"
+".gpc2-table th,.gpc2-table td{padding:10px 12px;border-bottom:1px solid rgba(255,255,255,.07);text-align:left;vertical-align:top}"
+".gpc2-table th{background:#18181B} .gpc2-proof{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin-top:16px}"
+".gpc2-faq{margin-top:16px} .gpc2-faq details{border:1px solid rgba(255,255,255,.08);border-radius:10px;padding:12px 14px;margin:8px 0;background:#18181B}"
+".gpc2-faq summary{cursor:pointer;font-weight:700} .gpc2-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:12px 0}"
+"@media(max-width:780px){.gpc2-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}}"
+".gpc2-kpi{background:#18181B;border:1px solid rgba(255,255,255,.08);border-radius:12px;padding:14px} .gpc2-kpi b{font-size:20px;display:block} .gpc2-kpi span{color:#A1A1AA;font-size:13px}"
+".gpc2-badge{display:inline-block;background:#FACC15;color:#111;font-weight:800;border-radius:999px;padding:3px 12px;font-size:13px}"
+".gpc2-empty-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:10px}"
+"@media(max-width:680px){.gpc2-empty-grid{grid-template-columns:1fr}}"
+".gpc2-empty{border:1px dashed rgba(255,255,255,.22);border-radius:12px;padding:16px;text-align:center;color:#D4D4D8;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px}"
+".gpc2-skel{min-height:74px;border-radius:12px;background:linear-gradient(100deg,#18181B 40%,#27272A 50%,#18181B 60%);background-size:200% 100%;animation:gpc2sk 1.2s infinite}"
+"@keyframes gpc2sk{to{background-position:-200% 0}} @media(prefers-reduced-motion:reduce){.gpc2-skel{animation:none}}"
+".gpc2-drawer{position:fixed;top:0;right:0;height:100dvh;width:min(460px,95vw);background:#0f172a!important;color:#f8fafc!important;border-left:1px solid rgba(148,163,184,.28)!important;z-index:99999!important;padding:22px;overflow:auto;transform:translateX(105%);transition:transform .22s ease;box-shadow:-16px 0 48px rgba(0,0,0,.55)}"
+".gpc2-drawer.open{transform:none!important} .gpc2-drawer h2{color:#f8fafc!important;margin:0 0 6px} .gpc2-drawer .gpc2-sub{color:#cbd5e1!important} .gpc2-drawer label{display:block;margin:12px 0 4px;font-weight:700;font-size:14px;color:#f1f5f9!important}"
+".gpc2-drawer input,.gpc2-drawer select,.gpc2-drawer textarea{width:100%;box-sizing:border-box;background:#1e293b!important;color:#f8fafc!important;border:1px solid #475569!important;border-radius:10px;padding:11px}"
+"html[data-theme='light'] .gpc2-drawer,html[data-gaia-theme='light'] .gpc2-drawer{background:#ffffff!important;color:#0f172a!important;border-left:1px solid #cbd5e1!important;box-shadow:-12px 0 36px rgba(15,23,42,.16)}"
+"html[data-theme='light'] .gpc2-drawer h2,html[data-gaia-theme='light'] .gpc2-drawer h2,html[data-theme='light'] .gpc2-drawer label,html[data-gaia-theme='light'] .gpc2-drawer label{color:#0f172a!important}"
+"html[data-theme='light'] .gpc2-drawer .gpc2-sub,html[data-gaia-theme='light'] .gpc2-drawer .gpc2-sub{color:#475569!important}"
+"html[data-theme='light'] .gpc2-drawer input,html[data-gaia-theme='light'] .gpc2-drawer input,html[data-theme='light'] .gpc2-drawer select,html[data-gaia-theme='light'] .gpc2-drawer select,html[data-theme='light'] .gpc2-drawer textarea,html[data-gaia-theme='light'] .gpc2-drawer textarea{background:#f8fafc!important;color:#0f172a!important;border:1px solid #94a3b8!important}"
+".gpc2-x{width:36px!important;height:36px!important;max-width:36px!important;background:#334155!important;color:#ffffff!important;float:right;border:0;border-radius:8px;cursor:pointer;font-size:18px;line-height:1}"
+".gpc2-err{color:#FCA5A5} .gpc2-ok{color:#86EFAC} .gpc2-list{margin:8px 0;padding-left:18px;line-height:1.6}"
+"body.gpc2-dense #gpc-panel{display:none!important} body.gpc2-dense section{padding-top:28px!important;padding-bottom:28px!important}"
+"body.gpc2-dense .hero,body.gpc2-dense [class*=hero]{min-height:0!important}"
+"body.gpc2-dense main{row-gap:18px}"
+".gpc2-back{width:auto!important;max-width:120px!important;min-width:44px;height:40px!important;padding:8px 16px!important;border-radius:999px!important;display:inline-flex!important;align-items:center;justify-content:center;font-size:18px!important;flex:0 0 auto!important}"
+".gpc2-burger{width:44px!important;height:40px!important;max-width:44px!important;padding:8px!important;border-radius:10px!important;display:inline-flex!important;align-items:center;justify-content:center;font-size:18px!important;flex:0 0 auto!important}"
+"@media(max-width:760px){.gpc2-sec{margin:12px;padding:16px}.gpc2-navclosed{display:none!important}}"
+"@media(min-width:761px){.gpc2-burger{display:none!important}}"
+".gpc2-palette{position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:99995;display:none;align-items:flex-start;justify-content:center;padding-top:12vh}"
+".gpc2-palette.open{display:flex} .gpc2-palbox{background:#111114;border:1px solid rgba(255,255,255,.16);border-radius:14px;width:min(520px,92vw);padding:14px;color:#F4F4F5}"
+".gpc2-palbox input{width:100%;box-sizing:border-box;padding:12px;border-radius:10px;border:1px solid rgba(255,255,255,.2);background:#18181B;color:#fff}"
+".gpc2-palbox a{display:block;padding:10px;color:#F4F4F5;text-decoration:none;border-radius:8px} .gpc2-palbox a:hover,.gpc2-palbox a:focus{background:#27272A}";
var st=document.createElement('style');st.id='gpc2-css';st.textContent=css;document.head.appendChild(st);
function q(s,r){return (r||document).querySelector(s)} function qa(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s))}
function esc(s){return String(s==null?'':s).replace(/[&<>\"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c]})}
var NEM=[['Nemesis Free','R$ 0','10 chamadas no total','Chat Pandora One e exploração da plataforma'],['Nemesis Starter','R$ 39,90','50 chamadas/dia','Projetos, arquivos e modo projetos'],['Nemesis Pro','R$ 79,90','150 chamadas/dia','Anexos, execução robusta e prioridade'],['Nemesis Studio','R$ 149,90','400 chamadas/dia','Developer Core, Antigravity e anexos']];
var TAX=[['Tax Individual','R$ 49,90','300 chamadas/dia','Simulador fiscal e documentos'],['Tax Contador','R$ 99,90','300 chamadas/dia','Carteira de clientes e relatórios'],['Tax Advocacia','R$ 149,90','300 chamadas/dia','Peças, prazos e análise tributária'],['Tax Escritório','R$ 299,90','300 chamadas/dia','Equipe, projetos e chamados'],['Tax Empresarial','R$ 599,90','300 chamadas/dia','Operação fiscal em escala']];
function cards(list,tax){return list.map(function(p){return '<article class="gpc2-card"><h3>'+p[0]+'</h3><div class="gpc2-price">'+p[1]+'<small>/mês</small></div><ul><li><b>'+p[2]+'</b></li><li>'+p[3]+'</li><li>Pagamento via Mercado Pago</li></ul><a class="gpc2-btn" href="'+(tax?'/tax':'#assinaturas')+'">'+(tax?'Ver GAIA TAX':'Assinar')+'</a></article>'}).join('')}
function planos(){if(!/^\/planos/.test(location.pathname)||q('#gpc2-planos'))return;var old=q('#gpc-planos');if(old)old.remove();
var sec=document.createElement('section');sec.id='gpc2-planos';sec.className='gpc2 gpc2-sec';
sec.innerHTML='<h2>Planos GAIA</h2><p class="gpc2-sub">Nemesis para criar e automatizar. Tax para operação fiscal. Preços em BRL, sem fidelidade.</p>'
+'<div class="gpc2-tabs" role="tablist"><button class="gpc2-tab" role="tab" aria-selected="true" data-gpc2tab="nem">Nemesis</button><button class="gpc2-tab" role="tab" aria-selected="false" data-gpc2tab="tax">GAIA TAX</button></div>'
+'<div class="gpc2-grid" id="gpc2-cards">'+cards(NEM,false)+'</div>'
+'<div class="gpc2-tablewrap"><table class="gpc2-table"><caption style="text-align:left;padding:10px 12px;font-weight:800">Tabela comparativa de preços e quotas</caption><thead><tr><th>Plano</th><th>Preço/mês</th><th>Quota</th><th>Recursos</th></tr></thead><tbody>'
+NEM.concat(TAX).map(function(p){return '<tr><td><b>'+p[0]+'</b></td><td>'+p[1]+'</td><td>'+p[2]+'</td><td>'+p[3]+'</td></tr>'}).join('')+'</tbody></table></div>'
+'<div class="gpc2-proof"><div class="gpc2-card"><h3>Produto real, sem promessa inventada</h3><p>Portal, Pandora One e GAIA TAX no ar, com área do cliente, pedidos, projetos e chamados.</p><a class="gpc2-btn gpc2-btn2" href="/pandora-one">Abrir demonstração ao vivo</a></div>'
+'<div class="gpc2-card"><h3>Limites fiscais claros</h3><p>O GAIA TAX usa motor de cálculo e <b>não é homologado pela Receita Federal</b>. Confira sempre a legislação vigente.</p></div>'
+'<div class="gpc2-card"><h3>Rastreabilidade</h3><p>Pedidos, briefings, projetos e entregas ficam registrados na sua área do cliente.</p><a class="gpc2-btn gpc2-btn2" href="/cliente.html">Área do cliente</a></div></div>'
+'<div class="gpc2-faq"><h3>Perguntas frequentes</h3>'
+'<details><summary>Como assino?</summary><p>Escolha o plano e siga ao checkout existente do Mercado Pago. A compra só conclui lá.</p></details>'
+'<details><summary>Quais são as quotas?</summary><p>Free: 10 no total. Starter: 50/dia. Pro: 150/dia. Studio: 400/dia. Tax pago: 300/dia.</p></details>'
+'<details><summary>Posso cancelar?</summary><p>Sem fidelidade. Cancele pela área do cliente ou pelo suporte, conforme os Termos.</p></details>'
+'<details><summary>O Tax é homologado?</summary><p>Não. O GAIA TAX não é homologado pela Receita Federal.</p></details></div>';
var anchor=qa('h2').filter(function(h){return /Assinaturas mensais|Monthly Subscriptions/.test(h.textContent)})[0];
if(anchor&&anchor.parentNode)anchor.parentNode.insertBefore(sec,anchor);else (q('main')||document.body).appendChild(sec);
qa('[data-gpc2tab]',sec).forEach(function(b){b.onclick=function(){qa('[data-gpc2tab]',sec).forEach(function(x){x.setAttribute('aria-selected','false')});b.setAttribute('aria-selected','true');q('#gpc2-cards',sec).innerHTML=cards(b.dataset.gpc2tab==='tax'?TAX:NEM,b.dataset.gpc2tab==='tax')}})}
var QUOTA=[['Developer Core & Antigravity: 10 chamadas (modo projetos)','Developer Core & Antigravity: 50 chamadas/dia (modo projetos)'],['Developer Core & Antigravity: 10 chamadas + execução robusta e anexos','Developer Core & Antigravity: 150 chamadas/dia + execução robusta e anexos'],['Developer Core & Antigravity: 300 chamadas/dia + execução robusta e anexos','Developer Core & Antigravity: 400 chamadas/dia + execução robusta e anexos'],['300 chamadas/dia • Modo robusto + anexos','400 chamadas/dia • Modo robusto + anexos'],['Studio & TAX: 300 req/dia','Studio: 400 req/dia • TAX pago: 300 req/dia'],['Visitantes e planos Free, Starter e Pro incluem 10 chamadas combinadas','Free: 10 no total • Starter: 50/dia • Pro: 150/dia (chamadas combinadas)'],['Studio e assinantes GAIA TAX recebem 300 chamadas/dia','Studio: 400/dia • GAIA TAX pago: 300/dia']];
function quotaFix(){var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);var n,cells=[];while(n=w.nextNode()){if(n.parentElement&&n.parentElement.closest('#gpc2-planos,#gpc-planos'))continue;var v=n.nodeValue;QUOTA.forEach(function(p){if(v.indexOf(p[0])>=0)v=v.split(p[0]).join(p[1])});if(v.trim()==='10 chamadas')cells.push(n);if(v!==n.nodeValue)n.nodeValue=v}if(cells.length>=3){cells[1].nodeValue=cells[1].nodeValue.replace('10 chamadas','50 chamadas/dia');cells[2].nodeValue=cells[2].nodeValue.replace('10 chamadas','150 chamadas/dia')}}
function headerFix(){document.body.classList.add('gpc2-dense');qa('a,button').forEach(function(el){var t=(el.textContent||'').trim();var al=(el.getAttribute('aria-label')||'').toLowerCase();
if(t==='←'||t==='‹'||al.indexOf('voltar')>=0)el.classList.add('gpc2-back');
if(t==='☰'||al.indexOf('menu')>=0){el.classList.add('gpc2-burger');if(!el.dataset.gpc2){el.dataset.gpc2='1';el.setAttribute('aria-expanded','false');el.addEventListener('click',function(ev){var nav=q('header nav')||q('nav');if(!nav)return;var closed=nav.classList.toggle('gpc2-navclosed');el.setAttribute('aria-expanded',String(!closed));ev.stopPropagation()});document.addEventListener('click',function(ev){var nav=q('header nav')||q('nav');if(nav&&!nav.contains(ev.target)&&ev.target!==el){nav.classList.add('gpc2-navclosed');el.setAttribute('aria-expanded','false')}})}}})}
function _tok(){try{return sessionStorage.getItem('gaia_session_token')||localStorage.getItem('gaia_token')||localStorage.getItem('gaia_session')||''}catch(e){return ''}}
function api(p,opt){var t=_tok();var hdrs=Object.assign({'Content-Type':'application/json'},t?{Authorization:'Bearer '+t}:{},(opt&&opt.headers)||{});var o=Object.assign({credentials:'include'},opt||{},{headers:hdrs});return fetch(p,o).then(function(r){return r.json().catch(function(){return{}}).then(function(j){if(!r.ok)throw new Error((j&&(j.message||j.error||j.reason))||('HTTP '+r.status));return j})})}
function drawer(){if(q('#gpc2-drawer'))return q('#gpc2-drawer');var d=document.createElement('aside');d.id='gpc2-drawer';d.className='gpc2 gpc2-drawer';d.setAttribute('aria-label','Novo pedido');
d.innerHTML='<button type="button" class="gpc2-x" aria-label="Fechar">×</button><h2>Novo pedido / projeto</h2><p class="gpc2-sub">Conte o que você precisa. O pedido é criado na sua conta e aparece em Meus pedidos/projetos com status.</p>'
+'<form id="gpc2-form"><label>Tipo de serviço</label><select name="tipo"><option>Marketing e conteúdo</option><option>Site, loja ou landing page</option><option>Automação e IA</option><option>Documento e design</option><option>GAIA TAX / fiscal</option><option>Outro</option></select>'
+'<label>Título do pedido</label><input name="titulo" required maxlength="120" placeholder="Ex.: Landing page da campanha de janeiro">'
+'<label>Descrição / briefing</label><textarea name="descricao" required rows="5" placeholder="Objetivo, público, referências, o que já existe..."></textarea>'
+'<label>Prazo desejado</label><input name="prazo" type="date"><label>Faixa de investimento (opcional)</label><select name="investimento"><option value="">A definir</option><option>Até R$ 500</option><option>R$ 500–2.000</option><option>R$ 2.000–5.000</option><option>Acima de R$ 5.000</option></select>'
+'<label>Anexos (opcional, enviados no briefing do pedido)</label><input name="anexos" type="file" multiple>'
+'<p id="gpc2-msg" role="status" style="margin:10px 0;font-size:13.5px;line-height:1.45;"></p><button class="gpc2-btn" type="submit" style="width:100%">Criar pedido</button></form>';
document.body.appendChild(d);q('.gpc2-x',d).onclick=function(){d.classList.remove('open')};
q('#gpc2-form',d).onsubmit=function(ev){ev.preventDefault();var f=ev.target,msg=q('#gpc2-msg',d);msg.className='';msg.textContent='Criando pedido...';
var titulo=f.titulo.value.trim(),desc='['+f.tipo.value+'] '+f.descricao.value.trim()+(f.prazo.value?'\nPrazo desejado: '+f.prazo.value:'')+(f.investimento.value?'\nInvestimento: '+f.investimento.value:'');
try{localStorage.setItem('gpc2-briefing-draft',JSON.stringify({titulo:titulo,descricao:desc}))}catch(e){}
api('/api/portal/resumo').then(function(r){
  var rd=(r&&r.data)?r.data:(r||{});
  var projs=Array.isArray(rd.projects)?rd.projects:(Array.isArray(r&&r.projects)?r.projects:[]);
  var pid=projs.length?(projs[0].id||projs[0].project_id):null;
  var mk=pid?Promise.resolve(pid):api('/api/portal/workspace',{method:'POST',body:JSON.stringify({kind:'project',title:titulo,description:desc})}).then(function(w){
    var wd=(w&&w.data)?w.data:(w||{});
    return wd.id||wd.project_id||(w&&w.item&&w.item.id)||null;
  });
  return mk.then(function(pid2){
    if(!pid2)throw new Error('SEM_PROJETO');
    return api('/api/portal/chamados',{method:'POST',body:JSON.stringify({project_id:pid2,request_id:(crypto.randomUUID?crypto.randomUUID():'gpc2-'+Date.now()),title:titulo,description:desc})});
  });
})
.then(function(){msg.className='gpc2-ok';msg.textContent='Pedido criado com sucesso! Atualizando sua lista...';cliente(true);setTimeout(function(){d.classList.remove('open')},2200)})
.catch(function(e){msg.className='gpc2-err';var em=String((e&&e.message)||e||'erro');if(/401|unauthor|login|sess/i.test(em)){msg.innerHTML='Entre na sua conta para criar o pedido. Seu briefing ficou salvo. <a href="/cliente.html">Entrar / criar conta</a>';}else{msg.innerHTML='Seu briefing foi salvo com segurança neste navegador ('+esc(em)+'). Para executar imediatamente um app/vídeo/projeto agora, abra o <a href="/pandora-one#openhands" style="color:#fbbf24;text-decoration:underline;font-weight:700">OpenHands Studio</a> ou escolha um serviço em <a href="/assinaturas" style="color:#60a5fa;text-decoration:underline;font-weight:700">Planos e Serviços</a>.';}})};
return d}
function novoPedidoBtn(ev){if(ev&&ev.preventDefault)ev.preventDefault();var d=drawer();d.classList.add('open');var inp=q('input[name="titulo"]',d);if(inp)setTimeout(function(){try{inp.focus()}catch(e){}},80)}
if(!window.__gpc2Delegated){window.__gpc2Delegated=1;document.addEventListener('click',function(ev){var t=ev.target&&ev.target.closest?ev.target.closest('#gpc2-novo,#gpc2-first,#gpc2-proj'):null;if(t){novoPedidoBtn(ev)}})}
var clienteStarted=false;
function cliente(force){if(!/cliente/.test(location.pathname))return;if(clienteStarted&&!force)return;var dash=q('#dashboard');if(dash&&dash.hidden){return}clienteStarted=true;var old=q('#gpc-panel');if(old)old.remove();var sec=q('#gpc2-cliente');
if(!sec){sec=document.createElement('section');sec.id='gpc2-cliente';sec.className='gpc2 gpc2-sec';if(dash){dash.insertBefore(sec,dash.firstChild)}else{(q('main')||document.body).appendChild(sec)}}else if(dash&&sec.parentElement!==dash){dash.insertBefore(sec,dash.firstChild)}
sec.innerHTML='<h2>Sua Gaia hoje</h2><div class="gpc2-skel" aria-label="Carregando"></div>';
Promise.allSettled([api('/api/portal/resumo'),api('/api/portal/pedidos'),api('/api/portal/workspace')]).then(function(res){
var resumo=res[0].status==='fulfilled'?(res[0].value&&res[0].value.data?res[0].value.data:res[0].value):null;var pedidos=res[1].status==='fulfilled'?((res[1].value&&res[1].value.data)||res[1].value.orders||res[1].value.pedidos||[]):[];if(!Array.isArray(pedidos))pedidos=[];var ws=res[2].status==='fulfilled'?(res[2].value&&res[2].value.data?res[2].value.data:res[2].value):null;
if(!resumo){sec.innerHTML='<h2>Sua Gaia hoje</h2><p class="gpc2-sub">Entre para ver plano, quota, pedidos e projetos reais da sua conta.</p><div style="display:flex;gap:10px;flex-wrap:wrap"><button type="button" class="gpc2-btn" id="gpc2-novo">+ Novo pedido</button><a class="gpc2-btn gpc2-btn2" href="/cadastro.html">Criar conta</a><a class="gpc2-btn gpc2-btn2" href="/planos">Planos</a></div>';return}
var plan=(resumo.plan_sku||resumo.plan||resumo.plano||resumo.tier||'FREE');var quota=resumo.quota||resumo.usage||{};var projs=resumo.projects||[];
var emptyPedidos='<div class="gpc2-empty"><b>Nenhum pedido ainda.</b><button type="button" class="gpc2-btn" id="gpc2-first">Fazer meu primeiro pedido</button></div>';
var emptyProjs='<div class="gpc2-empty"><b>Nenhum projeto ainda.</b><button type="button" class="gpc2-btn gpc2-btn2" id="gpc2-proj">Abrir novo projeto/chamado</button></div>';
var bottomHtml=(!pedidos.length&&!projs.length)
  ?('<div class="gpc2-empty-grid">'+emptyPedidos+emptyProjs+'</div>')
  :((pedidos.length?'<h3>Meus pedidos</h3><ul class="gpc2-list">'+pedidos.slice(0,8).map(function(o){return '<li><b>'+esc(o.title||o.sku||o.order_ref||'Pedido')+'</b> — '+esc(o.status||'registrado')+'</li>'}).join('')+'</ul>':emptyPedidos)
   +(projs.length?'<h3>Projetos</h3><ul class="gpc2-list">'+projs.slice(0,8).map(function(p){return '<li>'+esc(p.name||p.title||p.id)+'</li>'}).join('')+'</ul>':'<div style="margin-top:10px">'+emptyProjs+'</div>'));
sec.innerHTML='<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px"><h2>Sua Gaia hoje <span class="gpc2-badge">'+esc(String(plan).toUpperCase())+'</span></h2>'
+'<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="gpc2-btn" id="gpc2-novo">+ Novo pedido</button><a class="gpc2-btn gpc2-btn2" href="/pandora-one">Nemesis / Pandora One</a><a class="gpc2-btn gpc2-btn2" href="/tax">GAIA TAX</a><a class="gpc2-btn gpc2-btn2" href="/assinaturas">Planos e upgrade</a></div></div>'
+'<div class="gpc2-kpis"><div class="gpc2-kpi"><span>Plano</span><b>'+esc(plan)+'</b></div><div class="gpc2-kpi"><span>Quota</span><b>'+esc(quota.remaining!=null?quota.remaining+' restantes':(quota.limit!=null?quota.limit+'/dia':'ver plano'))+'</b></div><div class="gpc2-kpi"><span>Pedidos</span><b>'+pedidos.length+'</b></div><div class="gpc2-kpi"><span>Projetos</span><b>'+projs.length+'</b></div></div>'
+bottomHtml;
})}
try{var _dObs=document.getElementById('dashboard');if(_dObs&&typeof MutationObserver!=='undefined'){new MutationObserver(function(){if(!_dObs.hidden)cliente(true)}).observe(_dObs,{attributes:true,attributeFilter:['hidden']})}}catch(e){}
function workspace(){if(!/pandora-one/.test(location.pathname)||q('#gpc2-ws'))return;var b=document.createElement('button');b.id='gpc2-ws';b.className='gpc2-btn';b.textContent='Workspace: arquivos e projetos';b.style.cssText='position:fixed;right:16px;bottom:86px;z-index:99980';b.onclick=function(){var d=drawer();d.classList.add('open')};document.body.appendChild(b)}
function palette(){if(q('#gpc2-pal'))return;var p=document.createElement('div');p.id='gpc2-pal';p.className='gpc2 gpc2-palette';p.innerHTML='<div class="gpc2-palbox"><input placeholder="Buscar módulo... (Esc fecha)" aria-label="Buscar módulo"><a href="/">Início</a><a href="/planos">Serviços e planos</a><a href="/tax">GAIA TAX</a><a href="/pandora-one">Pandora One</a><a href="/cliente.html">Área do cliente</a><a href="/cadastro.html">Criar conta</a></div>';document.body.appendChild(p);
document.addEventListener('keydown',function(e){if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();p.classList.add('open');q('input',p).focus()}if(e.key==='Escape'){p.classList.remove('open');var d=q('#gpc2-drawer');if(d)d.classList.remove('open')}});
p.addEventListener('click',function(e){if(e.target===p)p.classList.remove('open')});var inp=q('input',p),t;inp.oninput=function(){clearTimeout(t);t=setTimeout(function(){var v=inp.value.toLowerCase();qa('a',p).forEach(function(a){a.style.display=a.textContent.toLowerCase().indexOf(v)>=0?'block':'none'})},3000)}}
function init(){headerFix();quotaFix();planos();cliente();workspace();palette()}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
var tries=0,iv=setInterval(function(){tries++;headerFix();quotaFix();planos();workspace();if(tries>16)clearInterval(iv)},3000);
})();

/* gpc3 retired: canonical Stripe EN & Mercado Pago PT buttons preserved without disabling checkout */
(function(){var s=document.createElement('style');s.textContent='.gpc2-btn{width:auto!important;max-width:320px;padding:9px 18px!important;font-size:14px!important} .gpc2-empty .gpc2-btn{display:inline-block!important} #gpc2-cliente .gpc2-btn{flex:0 1 auto} @media(max-width:480px){.gpc2-btn{max-width:100%}}';document.head.appendChild(s)})();

/* gpc4 EN USD avulsos + tax */
(function(){if(window.__gpc4)return;window.__gpc4=1;function en(){var b=[].slice.call(document.querySelectorAll('button')).filter(function(x){return x.textContent.trim()==='EN'})[0];return (document.documentElement.lang||'').toLowerCase().indexOf('en')===0||(b&&b.getAttribute('aria-pressed')==='true')||/[?&]lang=en/.test(location.search)}
var M={'R$ 997,00':'US$ 299','R$ 497,00':'US$ 149','R$ 2.497,00':'US$ 749','R$ 3.500,00':'US$ 999','R$ 197,00':'US$ 59','R$ 97,00':'US$ 29','R$ 797,00':'US$ 239','R$ 147,00':'US$ 44','R$ 99,90':'US$ 29.90','R$ 49,90':'US$ 14.90','R$ 29,90':'US$ 8.90','R$ 19,90':'US$ 5.90'};
function ap(){if(!en())return;var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),n;while(n=w.nextNode()){var v=n.nodeValue;Object.keys(M).forEach(function(k){if(v.indexOf(k)>=0)v=v.split(k).join(M[k])});if(v!==n.nodeValue)n.nodeValue=v}
[].slice.call(document.querySelectorAll('a')).forEach(function(a){if(/R\$.*\/mês|Conhecer GAIA TAX e Assinar/.test(a.textContent)&&!a.dataset.gpc4){a.dataset.gpc4='1';a.removeAttribute('href');a.style.pointerEvents='none';a.style.opacity='.65';a.textContent=a.textContent.replace(/R\$ [0-9.,]+\/mês/,'US$ 9.90')}})}
var iv=setInterval(ap,800);setTimeout(function(){clearInterval(iv)},20000);ap();})();
/* gpc5 20261215 EN cliente + planos fallback */
(function(){if(window.__gpc5)return;window.__gpc5=1;
function en(){try{var p=new URLSearchParams(location.search);if(p.get('lang')==='en')return true;if(p.get('lang')==='pt')return false;var l=localStorage.getItem('gaia-lang')||localStorage.getItem('gaia_lang')||'';if(/en/i.test(l))return true;if(/^en/i.test(document.documentElement.lang||''))return true;var b=document.querySelector('[aria-pressed="true"]');return !!(b&&/^EN$/i.test((b.textContent||'').trim()))}catch(e){return false}}
var TR={'Sua Gaia hoje':'Your Gaia today','Plano atual':'Current plan','Pedidos':'Orders','Projetos':'Projects','Quota / uso':'Quota / usage','+ Novo pedido':'+ New order','Novo pedido':'New order','Nenhum pedido ainda':'No orders yet','Fazer meu primeiro pedido':'Place my first order','Abrir novo projeto/chamado':'Open a new project/ticket','Planos e upgrade':'Plans and upgrade','Ver planos':'View plans','Entrar':'Sign in','Criar conta':'Create account','Atualizar pedidos':'Refresh orders','Consultar projetos':'Check projects','Meus pedidos e briefings':'My orders and briefings','Meus projetos e chamados':'My projects and tickets','Sair da conta':'Sign out','Tipo de serviço':'Service type','Descrição':'Description','Prazo desejado':'Desired deadline','Faixa de investimento':'Budget range','Enviar pedido':'Submit order','Fechar':'Close','Anexos':'Attachments','Título':'Title'};
var USD={'R$ 39,90':'US$ 9.90','R$ 79,90':'US$ 29.90','R$ 149,90':'US$ 79.90','R$ 0,00':'US$ 0.00','R$ 2.497,00':'US$ 749','R$ 3.500,00':'US$ 999','R$ 997,00':'US$ 299','R$ 797,00':'US$ 239','R$ 497,00':'US$ 149','R$ 197,00':'US$ 59','R$ 147,00':'US$ 44','R$ 97,00':'US$ 29','R$ 99,90':'US$ 29.90','R$ 49,90':'US$ 14.90','R$ 29,90':'US$ 8.90','R$ 19,90':'US$ 5.90'};
function walk(map){var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),n;while(n=w.nextNode()){var v=n.nodeValue,o=v;Object.keys(map).forEach(function(k){if(v.indexOf(k)>=0)v=v.split(k).join(map[k])});if(v!==o)n.nodeValue=v}}
function quota(){walk({'10 chamadas (modo projetos)':'50 chamadas/dia (modo projetos)','10 chamadas + execução robusta':'150 chamadas/dia + execução robusta','300 chamadas/dia no Studio':'400 chamadas/dia no Studio','10 calls (project mode)':'50 calls/day (project mode)','10 calls + robust execution':'150 calls/day + robust execution','300 calls/day on Studio':'400 calls/day on Studio'})}
function checkoutEN(){/* retired: canonical Stripe EN checkout links preserved */}
function planos5(){if(!/\/planos/.test(location.pathname))return;if(document.getElementById('gpc2-planos')||document.getElementById('gpc5-planos'))return;var E=en();var s=document.createElement('section');s.id='gpc5-planos';s.className='gpc2 gpc2-sec';
var nem=E?[['Nemesis Free','US$ 0.00','10 calls total'],['Nemesis Starter','US$ 9.90','50 calls/day'],['Nemesis Pro','US$ 29.90','150 calls/day'],['Nemesis Studio','US$ 79.90','400 calls/day']]:[['Nemesis Free','R$ 0','10 chamadas no total'],['Nemesis Starter','R$ 39,90','50 chamadas/dia'],['Nemesis Pro','R$ 79,90','150 chamadas/dia'],['Nemesis Studio','R$ 149,90','400 chamadas/dia']];
var tax=E?[['Tax Individual','US$ 9.90','300 calls/day'],['Tax Accountant','US$ 19.90','300 calls/day'],['Tax Law','US$ 29.90','300 calls/day'],['Tax Office','US$ 59.90','300 calls/day'],['Tax Business','US$ 119.90','300 calls/day']]:[['Tax Individual','R$ 49,90','300 chamadas/dia'],['Tax Contador','R$ 99,90','300 chamadas/dia'],['Tax Advocacia','R$ 149,90','300 chamadas/dia'],['Tax Escritório','R$ 299,90','300 chamadas/dia'],['Tax Empresarial','R$ 599,90','300 chamadas/dia']];
function cards(l){return l.map(function(p){return '<article class="gpc2-card"><h3>'+p[0]+'</h3><div class="gpc2-price">'+p[1]+'<small>/'+(E?'mo':'mês')+'</small></div><ul><li><b>'+p[2]+'</b></li></ul></article>'}).join('')}
s.innerHTML='<h2>'+(E?'GAIA plans':'Planos GAIA')+'</h2><p class="gpc2-sub">'+(E?'Nemesis to create and automate. Tax for fiscal operations. USD pricing; checkout coming soon.':'Nemesis para criar e automatizar. Tax para operação fiscal. Preços em BRL, sem fidelidade.')+'</p><div class="gpc2-tabs" role="tablist"><button class="gpc2-tab" role="tab" aria-selected="true" data-gpc5tab="nem">Nemesis</button><button class="gpc2-tab" role="tab" aria-selected="false" data-gpc5tab="tax">GAIA TAX</button></div><div class="gpc2-grid" id="gpc5-cards">'+cards(nem)+'</div>'
+ '<div class="gpc2-tablewrap"><table class="gpc2-table"><thead><tr><th>'+(E?'Plan':'Plano')+'</th><th>'+(E?'Price':'Preço')+'</th><th>Quota</th></tr></thead><tbody>'+nem.concat(tax).map(function(p){return '<tr><td>'+p[0]+'</td><td>'+p[1]+'</td><td>'+p[2]+'</td></tr>'}).join('')+'</tbody></table></div>'
+ '<div class="gpc2-faq"><h3>'+(E?'Frequently asked questions':'Perguntas frequentes')+'</h3><details><summary>'+(E?'What are the quotas?':'Quais são as quotas?')+'</summary><p>Free: 10 '+(E?'total':'no total')+'. Starter: 50/'+(E?'day':'dia')+'. Pro: 150/'+(E?'day':'dia')+'. Studio: 400/'+(E?'day':'dia')+'. Tax: 300/'+(E?'day':'dia')+'.</p></details><details><summary>'+(E?'Is Tax certified?':'O Tax é homologado?')+'</summary><p>'+(E?'No. GAIA TAX is not certified by Receita Federal.':'Não. O GAIA TAX não é homologado pela Receita Federal.')+'</p></details></div>';
var anchor=[].slice.call(document.querySelectorAll('h2')).filter(function(h){return /Assinaturas mensais|Monthly Subscriptions/.test(h.textContent)})[0];
if(anchor&&anchor.parentNode)anchor.parentNode.insertBefore(s,anchor);else (document.querySelector('main')||document.body).appendChild(s);
[].slice.call(s.querySelectorAll('[data-gpc5tab]')).forEach(function(b){b.onclick=function(){[].slice.call(s.querySelectorAll('[data-gpc5tab]')).forEach(function(x){x.setAttribute('aria-selected','false')});b.setAttribute('aria-selected','true');document.getElementById('gpc5-cards').innerHTML=cards(b.dataset.gpc5tab==='tax'?tax:nem)}})}
function apply(){try{quota();if(en()){walk(TR);walk(USD);checkoutEN()}planos5()}catch(e){}}
var iv=setInterval(apply,3000);setTimeout(function(){clearInterval(iv)},25000);apply();})();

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
