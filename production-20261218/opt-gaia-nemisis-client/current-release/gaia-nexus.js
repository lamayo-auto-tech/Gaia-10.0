/*pendencias-20261216 server-lang*/(function(){try{var q=new URLSearchParams(location.search).get('lang');var h=(document.documentElement.lang||'').toLowerCase();if(q==='en'||q==='pt')localStorage.setItem('gaia_lang',q);else if(h.indexOf('pt')===0)localStorage.setItem('gaia_lang','pt');else if(h.indexOf('en')===0)localStorage.setItem('gaia_lang','en');}catch(e){}})();
/*gpc9 cliente EN*/(function(){if(!/[?&]lang=en/.test(location.search)&&localStorage.getItem('gaia-lang')!=='en')return;var M={'Sua Gaia hoje':'Your Gaia today','Carregando dados reais da sessão…':'Loading real session data…','Plano':'Plan','Pedidos':'Orders','+ Novo pedido':'+ New order','Planos e upgrade':'Plans and upgrade','Nenhum pedido ainda.':'No orders yet.','Fazer meu primeiro pedido':'Place my first order','Nenhum projeto ainda.':'No projects yet.','Abrir novo projeto/chamado':'Open a new project/ticket','ver plan':'see plan'};function f(){var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),n;while(n=w.nextNode()){var v=n.nodeValue;Object.keys(M).forEach(function(k){if(v.indexOf(k)>=0)v=v.split(k).join(M[k])});if(v!==n.nodeValue)n.nodeValue=v}}setInterval(f,3000);f()})();
/* gpc5 20261215 EN cliente + planos fallback */
(function(){if(window.__gpc5)return;window.__gpc5=1;
function en(){try{var p=new URLSearchParams(location.search);if(p.get('lang')==='en')return true;if(p.get('lang')==='pt')return false;var l=localStorage.getItem('gaia-lang')||localStorage.getItem('gaia_lang')||'';if(/en/i.test(l))return true;if(/^en/i.test(document.documentElement.lang||''))return true;var b=document.querySelector('[aria-pressed="true"]');return !!(b&&/^EN$/i.test((b.textContent||'').trim()))}catch(e){return false}}
var TR={'Sua Gaia hoje':'Your Gaia today','Plano atual':'Current plan','Pedidos':'Orders','Projetos':'Projects','Quota / uso':'Quota / usage','+ Novo pedido':'+ New order','Novo pedido':'New order','Nenhum pedido ainda':'No orders yet','Fazer meu primeiro pedido':'Place my first order','Abrir novo projeto/chamado':'Open a new project/ticket','Planos e upgrade':'Plans and upgrade','Ver planos':'View plans','Entrar':'Sign in','Criar conta':'Create account','Atualizar pedidos':'Refresh orders','Consultar projetos':'Check projects','Meus pedidos e briefings':'My orders and briefings','Meus projetos e chamados':'My projects and tickets','Sair da conta':'Sign out','Tipo de serviço':'Service type','Descrição':'Description','Prazo desejado':'Desired deadline','Faixa de investimento':'Budget range','Enviar pedido':'Submit order','Fechar':'Close','Anexos':'Attachments','Título':'Title'};
var USD={'R$ 39,90':'US$ 9.90','R$ 79,90':'US$ 29.90','R$ 149,90':'US$ 79.90','R$ 0,00':'US$ 0.00','R$ 2.497,00':'US$ 749','R$ 3.500,00':'US$ 999','R$ 997,00':'US$ 299','R$ 797,00':'US$ 239','R$ 497,00':'US$ 149','R$ 197,00':'US$ 59','R$ 147,00':'US$ 44','R$ 97,00':'US$ 29','R$ 99,90':'US$ 29.90','R$ 49,90':'US$ 14.90','R$ 29,90':'US$ 8.90','R$ 19,90':'US$ 5.90'};
function walk(map){var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),n;while(n=w.nextNode()){var v=n.nodeValue,o=v;Object.keys(map).forEach(function(k){if(v.indexOf(k)>=0)v=v.split(k).join(map[k])});if(v!==o)n.nodeValue=v}}
function quota(){walk({'10 chamadas (modo projetos)':'50 chamadas/dia (modo projetos)','10 chamadas + execução robusta':'150 chamadas/dia + execução robusta','300 chamadas/dia no Studio':'400 chamadas/dia no Studio','10 calls (project mode)':'50 calls/day (project mode)','10 calls + robust execution':'150 calls/day + robust execution','300 calls/day on Studio':'400 calls/day on Studio'})}
function checkoutEN(){if(!en())return;var P=[['US$ 14.90','US$ 9.90'],['US$ 29.90','US$ 19.90'],['US$ 79.90','US$ 29.90'],['R$ 299,90','US$ 59.90'],['R$ 599,90','US$ 119.90'],['via Mercado Pago','via Stripe'],['Mercado Pago','Stripe']];var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);var n;while(n=w.nextNode()){var t=n.nodeValue;for(var i=0;i<P.length;i++)t=t.split(P[i][0]).join(P[i][1]);n.nodeValue=t;}var L=['https://buy.stripe.com/bJe6oJa8u8iN6ttePqgnK0U','https://buy.stripe.com/28EcN7bcy9mR6ttePqgnK0V','https://buy.stripe.com/3cI5kF94qbuZ3hh6iUgnK0W','https://buy.stripe.com/dRm7sN6Wi56B8BB36IgnK0X','https://buy.stripe.com/dRm7sNbcy7eJcRRbDegnK0Y'];var els=[].slice.call(document.querySelectorAll('a.tx-btn,a,button')).filter(function(a){return /USD checkout coming soon|request a quote|Subscribe with Stripe|Proceed to checkout|Ir para o pagamento|Assinar/i.test(a.textContent||'');});els.slice(0,5).forEach(function(a,i){if(a.tagName==='A'){a.href=L[i];a.target='_blank';a.rel='noopener';}a.disabled=false;a.removeAttribute('aria-disabled');a.style.pointerEvents='auto';a.style.opacity='1';a.textContent='Subscribe with Stripe';});}function planos5(){if(!/\/planos/.test(location.pathname))return;if(document.getElementById('gpc2-planos')||document.getElementById('gpc5-planos'))return;var E=en();var s=document.createElement('section');s.id='gpc5-planos';s.className='gpc2 gpc2-sec';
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

"use strict";
(()=>{
const body=document.body;
if(!body.matches(".gaia-portal,.gaia-recovery")||document.querySelector(".nx-topbar"))return;

// Apply synchronized theme immediately before building DOM
let theme="dark";
try{
  const saved=localStorage.getItem("gaia-flagship-theme-v3");
  if(saved==="dark"||saved==="light")theme=saved;
}catch{}
body.dataset.nxTheme=theme;
document.documentElement.dataset.gaiaTheme=theme;

// Inject matching geometric SVG favicon (allowed by img-src 'self' data:)
if(!document.querySelector('link[rel="icon"]')){
  const fav=document.createElement("link");
  fav.rel="icon";
  fav.type="image/svg+xml";
  fav.href="data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 40 40%27 fill=%27none%27%3E%3Crect x=%271%27 y=%271%27 width=%2738%27 height=%2738%27 rx=%2711%27 fill=%27%230B1324%27/%3E%3Cpath d=%27M29.4 15.1A10.4 10.4 0 1 0 30.4 20.1H22.2%27 stroke=%27%23F8FAFC%27 stroke-width=%272.5%27 stroke-linecap=%27round%27 stroke-linejoin=%27round%27/%3E%3Cpath d=%27M20 12.4L21.85 18.15L27.6 20L21.85 21.85L20 27.6L18.15 21.85L12.4 20L18.15 18.15L20 12.4Z%27 fill=%27%23F59E0B%27/%3E%3C/svg%3E";
  document.head.appendChild(fav);
}


if(!document.querySelector('link[rel="manifest"]')){
  const ml=document.createElement("link");ml.rel="manifest";ml.href="/manifest.webmanifest";document.head.appendChild(ml);
}
if(!document.querySelector('link[href^="/gaia-experience.css"]')){
  const ec=document.createElement("link");ec.rel="stylesheet";ec.href="/gaia-experience.css?v=20261217fix2";document.head.appendChild(ec);
  const es=document.createElement("script");es.src="/gaia-experience.js?v=20261217fix2";es.defer=true;document.head.appendChild(es);
}

const LOGO_SVG='<svg class="gx-logo-svg" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">'
  +'<defs><linearGradient id="gxMarkBg" x1="4" y1="2" x2="36" y2="38" gradientUnits="userSpaceOnUse"><stop stop-color="#0B1324"/><stop offset="1" stop-color="#142850"/></linearGradient>'
  +'<linearGradient id="gxMarkCore" x1="12" y1="12" x2="28" y2="28" gradientUnits="userSpaceOnUse"><stop stop-color="#FCD34D"/><stop offset="1" stop-color="#F59E0B"/></linearGradient></defs>'
  +'<rect x="1" y="1" width="38" height="38" rx="11" fill="url(#gxMarkBg)" stroke="#F59E0B" stroke-opacity="0.4" stroke-width="1.2"/>'
  +'<path d="M29.4 15.1A10.4 10.4 0 1 0 30.4 20.1H22.2" stroke="#F8FAFC" stroke-width="2.35" stroke-linecap="round" stroke-linejoin="round"/>'
  +'<path d="M20 12.4L21.85 18.15L27.6 20L21.85 21.85L20 27.6L18.15 21.85L12.4 20L18.15 18.15L20 12.4Z" fill="url(#gxMarkCore)"/>'
  +'</svg>';

const make=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e;};

const PT_EN={
  "Início":"Home",
  "Serviços e planos":"Plans & Services",
  "Área do cliente":"Client Portal",
  "Recuperar acesso":"Reset password",
  "Claro":"Light",
  "Escuro":"Dark",
  "Baixar App":"Get App",
  "Seu ambiente de trabalho":"Your digital workspace",
  "Gerencie projetos, acompanhe briefings e entregas em um espaço seguro e intuitivo.":"Manage projects, track briefings, and download deliveries in a secure, intuitive workspace.",
  "Multi-aba segura para navegação eficiente":"Secure multi-tab workflow navigation",
  "Briefings versionados e downloads de entregas ZIP":"Versioned briefings & secure ZIP delivery downloads",
  "Workspace personalizado por assinatura e suporte dedicado":"Plan-tailored workspace & dedicated support",
  "Bem-vindo à GAIA":"Welcome to GAIA",
  "Entre com o e-mail da sua conta verificada.":"Sign in with your verified account email.",
  "Entrar na minha conta":"Sign in to my account",
  "Catálogo e contratação":"Plans & Services catalog",
  "Resumo da sua conta":"Account overview",
  "Projetos":"Projects",
  "Chamados abertos":"Open tickets",
  "Atualizar dados":"Refresh data",
  "Contratar novo serviço":"Order new service",
  "Assinatura & Workspace Operacional":"Subscription & Operational Workspace",
  "Carregando dados da assinatura...":"Loading subscription details...",
  "Marcas":"Brands",
  "Canais":"Channels",
  "Tarefas no ciclo":"Tasks in cycle",
  "Recurso no workspace":"Workspace resource",
  "Minhas entregas":"My deliveries",
  "Meus pedidos e briefings":"My orders & briefings",
  "Meus projetos e chamados":"My projects & support tickets",
  "Acesso do titular":"Account holder access",
  "Crie sua conta":"Create your account",
  "Cadastre seus dados e confirme seu e-mail para acessar a área do cliente.":"Register your details and confirm your email to access the Client Portal.",
  "Dados do titular":"Account holder details",
  "Nome completo":"Full name",
  "E-mail":"Email",
  "Senha":"Password",
  "Mínimo de 12 caracteres.":"Minimum 12 characters.",
  "Confirme a senha":"Confirm password",
  "Criar minha conta":"Create my account",
  "Não recebeu? Reenviar link de confirmação":"Didn't receive it? Resend confirmation link",
  "Já tenho conta":"I already have an account",
  "Recuperar senha":"Reset password",
  "Segurança da conta":"Account security",
  "Recupere seu acesso":"Recover your access",
  "Use o e-mail cadastrado para solicitar um link de recuperação.":"Use your registered email to request a password recovery link.",
  "Recuperação de senha":"Password recovery",
  "Informe o e-mail cadastrado.":"Enter your registered email.",
  "Solicitar recuperação":"Request recovery link",
  "Escolha uma nova senha com pelo menos 12 caracteres.":"Choose a new password with at least 12 characters.",
  "Nova senha":"New password",
  "Confirme a nova senha":"Confirm new password",
  "Redefinir senha":"Reset password",
  "Solicitar novo link de recuperação":"Request a new recovery link",
  "Voltar ao login":"Back to sign in",
  "Entrar":"Sign in",
  "Sair":"Sign out",
  "Criar conta":"Create account",
  "Esqueci minha senha":"Forgot my password",
  "Confirmar e-mail":"Verify email",
  "Empresa":"Company",
  "Atualizar":"Refresh",
  "Consultar projetos":"View projects",
  "Listar entregas":"List deliveries",
  "Abrir chamado":"Open support ticket",
  "Enviar":"Submit",
  "GAIA NEMISIS · Plataforma Digital Inteligente":"GAIA NEMISIS · Intelligent Digital Platform"
};

let lang="pt";
try{
  const qp=new URLSearchParams(location.search).get("lang");
  if(qp && qp.toLowerCase().startsWith("en"))lang="en";
  else if(qp && qp.toLowerCase().startsWith("pt"))lang="pt";
  else if(localStorage.getItem("gaia-lang-v1")==="en")lang="en";
  else if(localStorage.getItem("gaia-lang-v1")==="pt")lang="pt";
  else if((navigator.language||"").toLowerCase().startsWith("en"))lang="en";
}catch{}

const bar=make("header","nx-topbar");
const brand=make("a","nx-brand");
brand.href="/";
brand.innerHTML=LOGO_SVG+'<span class="gx-brand-text"><strong class="gx-brand-gaia">GAIA</strong><i class="gx-brand-sep" aria-hidden="true"></i><em class="gx-brand-nemisis" style="font-style:normal">NEMISIS</em></span>';

const nav=make("nav","nx-nav");nav.setAttribute("aria-label","Main navigation");
const links=[
  ["Início","/"],
  ["Serviços e planos","/planos"],
  ["GAIA TAX","/tax"],
  ["Pandora One","/pandora-one"],
  ["Área do cliente","/cliente.html"],
  ["Recuperar acesso","/recuperar.html"]
];
for(const [label,url] of links){
  const a=make("a",null,label);
  a.href=url;
  a.dataset.nxOrig=label;
  if(location.pathname===url)a.setAttribute("aria-current","page");
  nav.append(a);
}

const pwaBtn=make("button","nx-toggle","Baixar App");
pwaBtn.type="button";
pwaBtn.id="nx-pwa-install-btn";
try{
  if((window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || (window.navigator && window.navigator.standalone===true) || localStorage.getItem("gaia-pwa-installed-v1")==="1"){
    pwaBtn.hidden=true;
  }
}catch{}
pwaBtn.addEventListener("click",()=>{
  if(typeof window.__gaiaOpenPwaModal==="function")window.__gaiaOpenPwaModal();
  else location.href="/";
});

const langWrap=null,bPt=null,bEn=null;

const toggle=make("button","nx-toggle");toggle.type="button";
const footer=make("footer","nx-footer");
const footerLabel=make("span",null,"GAIA NEMISIS · Portal digital contínuo e auditado");
footerLabel.dataset.nxOrig=footerLabel.textContent;
const footerLinks=make("span","nx-footer-links");
footerLinks.style.cssText="display:inline-flex;flex-wrap:wrap;gap:12px;margin-left:12px;";
for(const [flabel,fhref] of [
  ["Experiência 3D","/tax/experiencia/"],
  ["GAIA TAX","/tax"],
  ["Planos","/planos"],
  ["Assinaturas","/assinaturas"],
  ["Termos de Uso","/termos.html"],
  ["Privacidade (LGPD)","/privacidade.html"]
]){
  const fa=make("a",null,flabel);
  fa.href=fhref;
  footerLinks.append(fa);
}
footer.append(footerLabel,footerLinks);

function remember(){
  document.querySelectorAll("h1,h2,h3,label,button,a,p,span,li,summary,strong,small").forEach(el=>{
    if(el.closest(".nx-lang-wrap")||el.closest(".nx-brand")||el===toggle)return;
    if(el.childNodes.length===1 && el.childNodes[0].nodeType===3 && !el.dataset.nxOrig){
      el.dataset.nxOrig=el.textContent;
    }else if(el.tagName==="LABEL" && el.querySelector('input[type="checkbox"]') && !el.dataset.nxConsentOrig){
      for(const n of el.childNodes){
        if(n.nodeType===3 && n.textContent.trim().length>10){
          el.dataset.nxConsentOrig=n.textContent;
          break;
        }
      }
    }
  });
}

function applyTheme(){
  body.dataset.nxTheme=theme;
  body.dataset.gaiaTheme=theme;
  body.dataset.theme=theme;
  document.documentElement.dataset.gaiaTheme=theme;
  document.documentElement.dataset.theme=theme;
  document.documentElement.classList.toggle("dark",theme==="dark");
  toggle.textContent=theme==="dark"
    ?(lang==="en"?"Light":"Claro")
    :(lang==="en"?"Dark":"Escuro");
  toggle.setAttribute("aria-pressed",String(theme==="dark"));
  try{localStorage.setItem("gaia-flagship-theme-v3",theme);}catch{}
}

const waBtn=document.createElement("a");
waBtn.id="gx-wa-float";
waBtn.className="gx-wa-float";
waBtn.target="_blank";
waBtn.rel="noopener noreferrer";
waBtn.innerHTML='<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16.01 3C8.84 3 3 8.83 3 16c0 2.29.6 4.53 1.74 6.5L3 29l6.68-1.71A12.94 12.94 0 0 0 16.01 29C23.18 29 29 23.17 29 16S23.18 3 16.01 3zm7.58 18.42c-.32.9-1.88 1.72-2.61 1.83-.68.1-1.54.14-2.49-.16-.58-.19-1.33-.44-2.29-.86-4.03-1.74-6.66-5.82-6.86-6.09-.2-.27-1.64-2.18-1.64-4.16 0-1.98 1.04-2.95 1.4-3.35.37-.4.8-.5 1.07-.5h.77c.25 0 .58-.09.9.69.33.8 1.13 2.77 1.23 2.97.1.2.17.44.03.71-.13.27-.2.44-.4.67-.2.23-.42.52-.6.7-.2.2-.41.42-.18.82.23.4 1.04 1.72 2.24 2.79 1.54 1.37 2.84 1.8 3.24 2 .4.2.64.17.87-.1.23-.27 1-1.17 1.27-1.57.27-.4.53-.33.9-.2.37.13 2.34 1.1 2.74 1.3.4.2.67.3.77.47.1.17.1.97-.22 1.87z"/></svg><span>WhatsApp</span>';

function updateWa(){
  const msg=lang==="en"
    ?"Hello! I came from the GAIA NEMISIS Client Portal and need assistance."
    :"Olá! Vim pela Área do Cliente da GAIA NEMISIS e gostaria de falar com a equipe.";
  waBtn.href="https://wa.me/5521975867586?text="+encodeURIComponent(msg);
  waBtn.setAttribute("aria-label",lang==="en"?"Chat on WhatsApp":"Falar no WhatsApp");
}

function applyLang(){
  document.documentElement.lang=lang==="en"?"en-US":"pt-BR";
  if(bPt)bPt.setAttribute("aria-pressed",String(lang==="pt"));
  if(bEn)bEn.setAttribute("aria-pressed",String(lang==="en"));
  try{localStorage.setItem("gaia-lang-v1",lang);}catch{}
  document.querySelectorAll("[data-nx-orig]").forEach(el=>{
    const o=el.dataset.nxOrig.replace(/\s+/g," ").trim();
    el.textContent=(lang==="en" && PT_EN[o])?PT_EN[o]:el.dataset.nxOrig;
  });
  document.querySelectorAll("[data-nx-consent-orig]").forEach(el=>{
    for(const n of el.childNodes){
      if(n.nodeType===3 && n.textContent.trim().length>10){
        n.textContent=lang==="en"
          ?" I have read and agree to the Terms of Use (version 2026-12-01) and Privacy Policy."
          :el.dataset.nxConsentOrig;
        break;
      }
    }
  });
  updateWa();
  applyTheme();
}

if(bPt)bPt.addEventListener("click",()=>{lang="pt";applyLang();});
if(bEn)bEn.addEventListener("click",()=>{lang="en";applyLang();});
toggle.addEventListener("click",()=>{theme=theme==="dark"?"light":"dark";applyTheme();});

nav.append(pwaBtn,toggle);
bar.append(brand,nav);
body.prepend(bar);

body.append(footer);
body.append(waBtn);

remember();
applyLang();
})();
/* GAIA 2026-12-15 hamburguer + voltar (aditivo) */
(function(){function init(){var bar=document.querySelector(".nx-topbar");if(!bar||bar.dataset.gxMobile)return;bar.dataset.gxMobile="1";var nav=bar.querySelector(".nx-nav");var back=document.createElement("button");back.type="button";back.className="nx-back";back.setAttribute("aria-label","Voltar");back.textContent="\u2190";back.onclick=function(){if(history.length>1){history.back();}else{location.href="/";}};bar.insertBefore(back,bar.firstChild);if(nav){var b=document.createElement("button");b.type="button";b.className="nx-burger";b.setAttribute("aria-label","Abrir menu");b.setAttribute("aria-expanded","false");b.textContent="\u2630";b.onclick=function(){var open=nav.classList.toggle("nx-open");b.setAttribute("aria-expanded",open?"true":"false");b.textContent=open?"\u2715":"\u2630";};bar.insertBefore(b,nav);}}if(document.readyState==="loading"){document.addEventListener("DOMContentLoaded",init);}else{init();}setTimeout(init,3000);})();

/* GAIA 2026-12-15 login Google GIS - init deterministico, botao oficial */
(function(){
'use strict';
if(window.__gxGoogleGIS)return;window.__gxGoogleGIS=1;
var CID='486841067456-8pam2ad6ipi506sn231885qukha4vich.apps.googleusercontent.com';
var tries=0;
function cb(r){
 if(!r||!r.credential){alert('Login Google nao concluido. Tente novamente.');return;}
 fetch('/auth/google',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',body:JSON.stringify({credential:r.credential})})
 .then(function(x){return x.json().then(function(j){return{ok:x.ok,j:j};});})
 .then(function(o){
   if(o.ok&&o.j&&(o.j.success||o.j.token||o.j.user)){
     try{var _gt=(o.j.data&&o.j.data.token)||o.j.token;if(_gt){sessionStorage.setItem('gaia_session_token',_gt);localStorage.setItem('gaia_token',_gt);}}catch(e){}
     location.href='/cliente.html';
   }else{alert((o.j&&o.j.message)||'Falha no login Google. Tente novamente.');}
 })
 .catch(function(){alert('Falha de rede no login Google. Tente novamente.');});
}
function isAuthPage(){return /\/(cliente|cadastro)\.html$/.test(location.pathname);}
function container(){
 var old=document.getElementById('gx-google-btn');if(old)return old;
 var d=document.createElement('div');d.id='gx-google-btn';
 if(isAuthPage()){
   d.style.cssText='margin:18px 0;display:flex;justify-content:flex-start;min-height:44px';
   var h=document.querySelector('main h1');
   if(h&&h.parentNode){h.parentNode.insertBefore(d,h.nextSibling);return d;}
   return null;
 }
 d.style.cssText='display:inline-flex;align-items:center;margin-left:8px';
 var nav=document.querySelector('.nx-nav,nav');
 if(nav){nav.appendChild(d);return d;}
 return null;
}
function ready(){
 if(!window.google||!google.accounts||!google.accounts.id)return false;
 var d=container();if(!d)return false;
 if(d.dataset.done)return true;
 google.accounts.id.initialize({client_id:CID,callback:cb,ux_mode:'popup',auto_select:false,cancel_on_tap_outside:true});
 if(isAuthPage()){
   google.accounts.id.renderButton(d,{theme:'outline',size:'large',text:'continue_with',shape:'pill',width:320,locale:'pt-BR'});
 }else{
   google.accounts.id.renderButton(d,{theme:'outline',size:'medium',text:'continue_with',shape:'pill',width:220,locale:'pt-BR'});
 }
 d.dataset.done='1';
 var a=document.getElementById('gx-google-link');if(a)a.style.display='none';
 return true;
}
function load(){
 if(ready())return;
 var ex=document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
 if(ex){ex.addEventListener('load',ready);return;}
 var s=document.createElement('script');
 s.src='https://accounts.google.com/gsi/client';s.async=true;s.defer=true;
 s.onload=function(){ready();};
 s.onerror=function(){if(++tries<3)setTimeout(load,1500);};
 document.head.appendChild(s);
}
function start(){
 load();
 var n=0;var iv=setInterval(function(){if(ready()||++n>40)clearInterval(iv);},500);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
})();

(function(){'use strict';if(window.__gpc)return;window.__gpc=1;
var css=document.createElement('style');css.textContent='.gpc-wrap{max-width:1180px;margin:28px auto;padding:0 18px}.gpc-tabs{display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin:18px 0}.gpc-tab{border:1px solid #f59e0b;background:rgba(245,158,11,.08);color:inherit;padding:12px 22px;border-radius:999px;font-weight:800;cursor:pointer}.gpc-tab[aria-selected=true]{background:#f59e0b;color:#111}.gpc-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:16px}.gpc-card{border:1px solid rgba(245,158,11,.35);border-radius:18px;padding:20px}.gpc-price{font-size:30px;font-weight:900;color:#f59e0b}.gpc-card ul{padding-left:18px;line-height:1.55}.gpc-btn{display:inline-block;margin-top:12px;background:#f59e0b;color:#111!important;font-weight:900;padding:12px 18px;border-radius:12px;text-decoration:none;border:0;cursor:pointer}.gpc-proof{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;margin:22px 0}.gpc-proof div{border:1px solid #888;border-radius:16px;padding:16px}.gpc-faq details{border:1px solid #888;border-radius:14px;padding:14px 18px;margin:10px 0}.gpc-faq summary{font-weight:800;cursor:pointer}.gpc-panel{border:1px solid #f59e0b;border-radius:18px;padding:20px;margin:18px auto;max-width:1180px}.gpc-badge{background:#f59e0b;color:#111;font-weight:900;border-radius:999px;padding:6px 14px}.gpc-links{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px}.gpc-links a{border:1px solid #f59e0b;padding:10px 16px;border-radius:999px;text-decoration:none;color:inherit;font-weight:700}#gpc-ws-btn{position:fixed;left:14px;bottom:86px;z-index:9998;background:#f59e0b;color:#111;font-weight:900;border:0;border-radius:999px;padding:12px 18px;cursor:pointer}#gpc-ws{position:fixed;left:14px;bottom:140px;z-index:9999;width:min(430px,calc(100vw - 28px));max-height:72vh;overflow:auto;background:#111827;color:#fff;border:1px solid #f59e0b;border-radius:18px;padding:18px}#gpc-ws input{width:100%;padding:10px;margin:4px 0 10px;border-radius:10px;box-sizing:border-box}#gpc-intro{position:fixed;inset:0;z-index:9997;pointer-events:none;display:flex;align-items:center;justify-content:center;animation:gpcFade 2.6s ease forwards}.gpc-box{position:relative;width:150px;height:110px}.gpc-boxbase{position:absolute;bottom:0;width:150px;height:74px;background:linear-gradient(145deg,#78350f,#f59e0b);border-radius:10px}.gpc-lid{position:absolute;bottom:70px;width:150px;height:26px;background:#fbbf24;border-radius:8px;transform-origin:left bottom;animation:gpcLid 1.1s ease forwards}.gpc-orb{position:absolute;left:38px;bottom:52px;width:74px;height:74px;border-radius:50%;background:radial-gradient(circle at 32% 28%,#fff7ed,#fbbf24 38%,#b45309 72%);box-shadow:0 0 55px 18px rgba(245,158,11,.65);animation:gpcOrb 2.3s ease forwards}#gpc-skip{position:absolute;right:18px;top:18px;pointer-events:auto;background:rgba(0,0,0,.55);color:#fff;border:1px solid #fff;border-radius:999px;padding:9px 16px;cursor:pointer}@keyframes gpcOrb{0%{transform:translateY(46px) scale(.35);opacity:0}35%{opacity:1}100%{transform:translateY(-190px) scale(1.55);opacity:0}}@keyframes gpcLid{to{transform:rotate(-58deg)}}@keyframes gpcFade{0%,78%{opacity:1}100%{opacity:0;visibility:hidden}}@media(prefers-reduced-motion:reduce){#gpc-intro{display:none}}';document.head.appendChild(css);
function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;')}
var QUOTA=[['Developer Core & Antigravity: 10 chamadas incluídas (modo projetos)','Developer Core & Antigravity: 50 chamadas/dia (modo projetos)'],['Developer Core & Antigravity: 10 chamadas incluídas (projetos/código)','Developer Core & Antigravity: 150 chamadas/dia (projetos/código)'],['Developer Core & Antigravity: 400 chamadas/dia no Studio e 300/dia no GAIA TAX pago','Developer Core & Antigravity: 400 chamadas/dia'],['400 chamadas/dia no Studio e 300/dia no GAIA TAX pago • Modo robusto + anexos','400 chamadas/dia • Modo robusto + anexos'],['Studio/GAIA TAX: 300/dia robustos','Starter 50/dia, Pro 150/dia, Studio 400/dia, GAIA TAX pago 300/dia'],['Visitantes e planos Free, Starter e Pro incluem 10 chamadas combinadas no Developer Core + Antigravity. Studio e assinantes GAIA TAX','Visitante/Free: 10 iniciais. Starter: 50/dia, Pro: 150/dia, Studio: 400/dia e GAIA TAX pagos'],['Free/Starter/Pro/visitante: 10 chamadas combinadas','Visitante/Free: 10 iniciais; Starter: 50/dia; Pro: 150/dia'],['Studio/GAIA TAX: 400 chamadas/dia no Studio e 300/dia no GAIA TAX pago','Studio: 400/dia; GAIA TAX pago: 300/dia']];
function fixQuota(){try{var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),n,c=[];while(n=w.nextNode()){if(n.parentElement&&n.parentElement.closest('#gpc-planos,#gpc-cliente,#gpc-ws'))continue;var t=n.nodeValue,o=t;QUOTA.forEach(function(p){t=t.split(p[0]).join(p[1])});if(t!==o)n.nodeValue=t;if(t.trim()==='10 chamadas')c.push(n)}if(c.length>=3){c[1].nodeValue='50 chamadas/dia';c[2].nodeValue='150 chamadas/dia'}}catch(e){}}
var RS='R'+String.fromCharCode(36)+' ';
var NEM=[['Free',RS+'0,00',['1 marca, 1 canal, 10 tarefas/mês','10 chamadas iniciais'],'Ativar gratuito'],['Starter',RS+'39,90',['1 marca, 3 canais, 60 tarefas/mês','50 chamadas/dia'],'Ir para o pagamento'],['Pro',RS+'79,90',['2 marcas, 6 canais, 250 tarefas/mês','150 chamadas/dia'],'Ir para o pagamento'],['Studio',RS+'149,90',['5 marcas, 12 canais, 800 tarefas/mês','400 chamadas/dia e anexos'],'Ir para o pagamento']];
var TAX=[['Individual',RS+'49,90',['1 CNPJ, 100 XMLs/mês, 1 usuário','400 chamadas/dia no Studio e 300/dia no GAIA TAX pago']],['Contador',RS+'99,90',['10 CNPJs, 1.000 XMLs/mês, 3 usuários','400 chamadas/dia no Studio e 300/dia no GAIA TAX pago']],['Advocacia',RS+'149,90',['15 CNPJs, 1.500 XMLs/mês, 5 usuários','400 chamadas/dia no Studio e 300/dia no GAIA TAX pago']],['Escritório',RS+'299,90',['50 CNPJs, 5.000 XMLs/mês, 10 usuários','400 chamadas/dia no Studio e 300/dia no GAIA TAX pago']],['Empresarial',RS+'599,90',['150 CNPJs, 15.000 XMLs/mês, 25 usuários','400 chamadas/dia no Studio e 300/dia no GAIA TAX pago']]];
function cards(list,tax){return list.map(function(p){var b=tax?'<a class="gpc-btn" href="/tax/app">Assinar '+esc(p[0])+'</a>':'<button class="gpc-btn" data-gpc-plan="'+esc(p[0])+'">'+esc(p[3])+'</button>';return '<article class="gpc-card"><h3>'+esc(p[0])+'</h3><div class="gpc-price">'+esc(p[1])+'<small>/mês</small></div><ul>'+p[2].map(function(i){return '<li>'+esc(i)+'</li>'}).join('')+'</ul>'+b+'</article>'}).join('')}
function planos(){if(document.getElementById('gpc-planos'))return;var hs=document.querySelectorAll('h2'),h=null;for(var i=0;i<hs.length;i++){if(hs[i].textContent.trim()==='Assinaturas mensais')h=hs[i]}if(!h)return;var s=document.createElement('section');s.id='gpc-planos';s.className='gpc-wrap';
s.innerHTML='<h2 style="text-align:center">Escolha sua frente Gaia</h2><p style="text-align:center">Alterne entre Nemesis/Studio e Tax. Preços e checkout são os já publicados.</p><div class="gpc-tabs"><button class="gpc-tab" aria-selected="true" data-gpc-tab="nem">Gaia Nemesis / Studio</button><button class="gpc-tab" aria-selected="false" data-gpc-tab="tax">Gaia Tax</button></div><div class="gpc-grid" data-gpc-pane="nem">'+cards(NEM,false)+'</div><div class="gpc-grid" data-gpc-pane="tax" hidden>'+cards(TAX,true)+'</div>';
s.innerHTML+='<div class="gpc-proof"><div><strong>Entregas homologadas</strong><br>Portal 24/7, PT e EN, sem fidelidade.</div><div><strong>Limites fiscais</strong><br>Motor MIT da Receita, não homologado, revisão profissional exigida.</div><div><strong>Rastreabilidade</strong><br>PDF SHA-256, XML NF-e 55, multi-CNPJ RBAC.</div></div>';
s.innerHTML+='<div class="gpc-faq"><h2>Perguntas frequentes</h2><details><summary>Como funciona a assinatura?</summary><p>Pague pelo fluxo existente (Mercado Pago) e acompanhe na Área do Cliente.</p></details><details><summary>Limites?</summary><p>Free/visitante 10 iniciais, Starter 50/dia, Pro 150/dia, Studio 400/dia, Tax pago 300/dia.</p></details><details><summary>Nemesis ou Tax?</summary><p>Nemesis: marketing e entregas digitais. Tax: CBS/IBS/IS, XML, Simples, DANFSe.</p></details><details><summary>Visitante testa?</summary><p>Sim, 10 chamadas iniciais.</p></details><details><summary>Cancelar?</summary><p>Sem fidelidade. Pela Área do Cliente ou suporte.</p></details><details><summary>Tax homologado?</summary><p>Não, exige revisão profissional.</p></details></div>';
h.parentNode.insertBefore(s,h);s.addEventListener('click',function(ev){var t=ev.target.closest('[data-gpc-tab]');if(t){s.querySelectorAll('[data-gpc-tab]').forEach(function(b){b.setAttribute('aria-selected',b===t?'true':'false')});s.querySelectorAll('[data-gpc-pane]').forEach(function(p){p.hidden=p.getAttribute('data-gpc-pane')!==t.getAttribute('data-gpc-tab')});return}var b=ev.target.closest('[data-gpc-plan]');if(b){var name=b.getAttribute('data-gpc-plan');var arts=[].slice.call(document.querySelectorAll('article')).filter(function(a){return !a.closest('#gpc-planos')});var hit=arts.filter(function(a){var hh=a.querySelector('h3');return hh&&hh.textContent.trim()===name})[0];var ob=hit&&hit.querySelector('button');if(ob){ob.scrollIntoView({block:'center'});setTimeout(function(){ob.click()},350)}else location.href='/cliente.html'}});}
function cliente(){if(document.getElementById('gpc-cliente')||document.getElementById('gpc2-cliente')||window.__gpc2Cliente)return;var main=document.querySelector('main')||document.body;var s=document.createElement('section');s.id='gpc-cliente';s.className='gpc-panel';s.innerHTML='<h2>Sua Gaia hoje</h2><p>Carregando dados reais da sessão…</p>';main.insertBefore(s,main.firstChild);
var links='<div class="gpc-links"><a href="/pandora-one">Gaia Nemesis</a><a href="/tax/app">Gaia Tax</a><a href="/pandora-one">Pandora One</a><a href="/planos">Planos / upgrade</a><a href="https://wa.me/5521975867586">Suporte</a></div>';
function quota(p){p=String(p||'').toLowerCase();if(p.indexOf('studio')>-1)return '400/dia';if(p.indexOf('pro')>-1)return '150/dia';if(p.indexOf('starter')>-1)return '50/dia';if(p.indexOf('tax')>-1)return '300/dia';return '10 iniciais'}
function render(d){var plan=(d&&(d.plan_sku||d.plan||d.plano))||'';if(!plan){var m=document.body.textContent.match(/Plano:\s*([A-Za-z]+)/);plan=m?m[1]:''}if(!plan){s.innerHTML='<h2>Sua Gaia hoje</h2><p>Entre para ver plano e uso reais.</p><div class="gpc-links"><a href="/cadastro.html">Criar conta</a><a href="/cliente.html">Entrar</a><a href="/planos">Planos</a></div>';return}var u=d&&d.usage?'<p>Uso: marcas '+esc(d.usage.marcas)+' · canais '+esc(d.usage.canais)+' · tarefas '+esc(d.usage.tarefas)+'</p>':'<p>Uso do dia sem contador público nesta sessão.</p>';s.innerHTML='<h2>Sua Gaia hoje</h2><span class="gpc-badge">Plano '+esc(String(plan).toUpperCase())+'</span><p>Limite: <strong>'+quota(plan)+' chamadas</strong>'+(d&&d.status?' · '+esc(d.status):'')+'</p>'+u+links}
fetch('/api/portal/resumo',{credentials:'same-origin'}).then(function(r){return r.ok?r.json():null}).then(render).catch(function(){render(null)});}
function workspace(){if(document.getElementById('gpc-ws-btn'))return;var btn=document.createElement('button');btn.id='gpc-ws-btn';btn.textContent='Workspace Nemesis';document.body.appendChild(btn);var p=document.createElement('div');p.id='gpc-ws';p.hidden=true;p.innerHTML='<h3>Workspace Nemesis</h3><p>Arquivos, projetos e simulador, mesmos gates vigentes.</p><p><button class="gpc-btn" id="gpc-files">Enviar arquivos</button> <button class="gpc-btn" id="gpc-proj">Meus projetos</button></p><h4>Simulador de cenários e custos</h4><label>Receita mensal<input id="gpc-rev" type="number" value="10000"></label><label>Custos fixos<input id="gpc-fix" type="number" value="4000"></label><label>Variáveis %<input id="gpc-var" type="number" value="20"></label><label>Investimento<input id="gpc-inv" type="number" value="12000"></label><button class="gpc-btn" id="gpc-sim">Simular</button><div id="gpc-out"></div>';document.body.appendChild(p);btn.onclick=function(){p.hidden=!p.hidden};
function clickText(txt){var els=[].slice.call(document.querySelectorAll('button,a'));var el=els.filter(function(e){return e.textContent.trim().indexOf(txt)>-1&&!e.closest('#gpc-ws')})[0];if(el){p.hidden=true;el.click()}else document.getElementById('gpc-out').innerHTML='Disponível após entrar com plano ativo.'}
document.getElementById('gpc-files').onclick=function(){clickText('Anexar arquivos')};document.getElementById('gpc-proj').onclick=function(){clickText('Projetos')};
document.getElementById('gpc-sim').onclick=function(){var rev=+document.getElementById('gpc-rev').value||0,fix=+document.getElementById('gpc-fix').value||0,vr=(+document.getElementById('gpc-var').value||0)/100,inv=+document.getElementById('gpc-inv').value||0;function fmt(v){return v.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}function scen(n,f){var r=rev*f,pr=r-fix-r*vr;return n+': '+fmt(r)+' resultado '+fmt(pr)}var base=rev-fix-rev*vr;document.getElementById('gpc-out').innerHTML=scen('Conservador',0.9)+'<br>'+scen('Base',1)+'<br>'+scen('Otimista',1.1)+'<br>Payback: '+(base>0?Math.ceil(inv/base)+' meses':'sem payback')};}
function intro(){try{if(sessionStorage.getItem('gpc-intro'))return;sessionStorage.setItem('gpc-intro','1')}catch(e){}if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;var d=document.createElement('div');d.id='gpc-intro';d.innerHTML='<button id="gpc-skip">Pular</button><div class="gpc-box"><div class="gpc-orb"></div><div class="gpc-lid"></div><div class="gpc-boxbase"></div></div>';document.body.appendChild(d);d.querySelector('#gpc-skip').onclick=function(){d.remove()};setTimeout(function(){d.remove()},2700);}
function init(){fixQuota();var path=location.pathname;if(path.indexOf('/planos')>-1)planos();if(path.indexOf('cliente')>-1)cliente();if(path.indexOf('pandora-one')>-1)workspace();if(path==='/'||path.indexOf('experiencia')>-1)intro();}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();var tries=0;var iv=setInterval(function(){init();if(++tries>20)clearInterval(iv)},3000);try{new MutationObserver(fixQuota).observe(document.body,{childList:true,subtree:true})}catch(e){}
})();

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
function cliente(force){if(!/cliente/.test(location.pathname))return;if(clienteStarted&&!force)return;var dash=q('#dashboard');if(dash&&dash.hidden){return}clienteStarted=true;window.__gpc2Cliente=1;document.querySelectorAll('#gpc-panel,#gpc-cliente,section.gpc-panel').forEach(function(e){e.remove()});var sec=q('#gpc2-cliente');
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

/* Gaia login/sessao guard 2026-12-15: um unico painel Sua Gaia hoje; sem Google logado; sem dashboard no cadastro. Aditivo, nao altera render existente. */
(function(){'use strict';if(window.__gaiaSessaoGuard)return;window.__gaiaSessaoGuard=1;
function logged(){try{if(sessionStorage.getItem('gaia_session_token'))return true;}catch(e){}var t=document.body?(document.body.innerText||''):'';return /Resumo da sua conta|Sair da conta|Account overview|Sair da account|Cadastro verificado/.test(t);}
function hideGoogle(){document.querySelectorAll('button,a').forEach(function(el){if(/Continuar com o Google|Continue with Google/.test(el.textContent||''))el.style.display='none';});document.querySelectorAll('iframe').forEach(function(f){if(/Google/.test(f.title||'')){var p=f.parentElement;if(p)p.style.display='none';f.style.display='none';}});}
function run(){var p=location.pathname;
if(/cadastro\.html$/.test(p)){document.querySelectorAll('#gpc-panel,#gpc-cliente,#gpc2-cliente,section.gpc-panel,section.gpc2-panel').forEach(function(e){e.remove();});if(logged())hideGoogle();return;}
if(!/cliente\.html$/.test(p))return;
var entrar=null;document.querySelectorAll('#gpc-cliente a').forEach(function(a){if((a.textContent||'').trim()==='Entrar')entrar=a;});
try{if(logged())localStorage.setItem('gaia_logged_hint','1');}catch(e){}var keep=document.getElementById('gpc2-cliente')||document.getElementById('gpc-cliente');
document.querySelectorAll('#gpc-panel,#gpc-cliente,#gpc2-cliente,section.gpc-panel,section.gpc2-panel').forEach(function(e){if(e!==keep)e.remove();});
if(keep&&!logged()&&entrar&&!keep.querySelector('[data-gaia-entrar]')){var has=false;keep.querySelectorAll('a').forEach(function(a){if((a.textContent||'').trim()==='Entrar')has=true;});if(!has){var c=entrar.cloneNode(true);c.setAttribute('data-gaia-entrar','1');var ref=keep.querySelector('a');if(ref)c.className=ref.className;keep.appendChild(c);}}
if(logged())hideGoogle();}
var n=0;var iv=setInterval(function(){try{run();}catch(e){}if(++n>20)clearInterval(iv);},500);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',run);else run();})();

/* Gaia sessao entre paginas 2026-12-15: dica booleana local (sem token) para cadastro nao empurrar login de novo. */
(function(){'use strict';if(window.__gaiaSessaoHint)return;window.__gaiaSessaoHint=1;
function run(){var p=location.pathname,t=document.body?(document.body.innerText||''):'';
if(/cliente\.html$/.test(p)){if(/Resumo da sua conta|Account overview|Cadastro verificado/.test(t)){try{localStorage.setItem('gaia_logged_hint','1');}catch(e){}}else if(/Entre para ver plano e uso reais/.test(t)){try{localStorage.removeItem('gaia_logged_hint');}catch(e){}}}
if(/cadastro\.html$/.test(p)){var h=false;try{h=localStorage.getItem('gaia_logged_hint')==='1'||!!sessionStorage.getItem('gaia_session_token');}catch(e){}if(h){document.querySelectorAll('button,a').forEach(function(el){if(/Continuar com o Google|Continue with Google/.test(el.textContent||''))el.style.display='none';});document.querySelectorAll('#gx-google-btn,#gx-google-link').forEach(function(el){el.style.display='none';});document.querySelectorAll('iframe').forEach(function(f){if(/Google/.test(f.title||'')){var pp=f.parentElement;if(pp)pp.style.display='none';f.style.display='none';}});if(!document.getElementById('gx-logged-note')){var d=document.createElement('div');d.id='gx-logged-note';d.style.cssText='margin:16px 0;padding:14px 18px;border:1px solid #f5a400;border-radius:14px;font-weight:700';d.innerHTML="Voce ja esta conectado. <a href=\"/cliente.html\">Abrir o portal do cliente</a>";var hh=document.querySelector('main h1,h1');if(hh&&hh.parentElement)hh.parentElement.insertBefore(d,hh.nextSibling);}}}}
var n=0,iv=setInterval(function(){try{run();}catch(e){}if(++n>240)clearInterval(iv);},500);run();})();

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
function checkoutEN(){if(!en())return;[].slice.call(document.querySelectorAll('a,button')).forEach(function(a){var t=(a.textContent||'').trim();var h=a.getAttribute&&a.getAttribute('href')||'';if(/Proceed to checkout|Ir para o pagamento|Assinar|Subscribe/i.test(t)&&!/quote/i.test(t)){a.textContent='USD checkout coming soon — request a quote';if(a.tagName==='A'){a.removeAttribute('href');a.style.pointerEvents='none';a.style.opacity='.65'}else{a.disabled=true}}if(/mercadopago/i.test(h)){a.removeAttribute('href');a.style.pointerEvents='none'}})}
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
/*gpc9 cliente EN*/(function(){if(!/[?&]lang=en/.test(location.search)&&localStorage.getItem('gaia-lang')!=='en')return;var M={'Sua Gaia hoje':'Your Gaia today','Carregando dados reais da sessão…':'Loading real session data…','Plano':'Plan','Pedidos':'Orders','+ Novo pedido':'+ New order','Planos e upgrade':'Plans and upgrade','Nenhum pedido ainda.':'No orders yet.','Fazer meu primeiro pedido':'Place my first order','Nenhum projeto ainda.':'No projects yet.','Abrir novo projeto/chamado':'Open a new project/ticket','ver plan':'see plan'};function f(){var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),n;while(n=w.nextNode()){var v=n.nodeValue;Object.keys(M).forEach(function(k){if(v.indexOf(k)>=0)v=v.split(k).join(M[k])});if(v!==n.nodeValue)n.nodeValue=v}}setInterval(f,3000);f()})();/*audit-fix-i18n-login-voice*/
(function(){try{
var q=new URLSearchParams(location.search);var lang=(q.get('lang')||localStorage.getItem('gaia-lang')||localStorage.getItem('gaia-lang-v1')||document.documentElement.lang||'pt').toLowerCase();var en=lang.indexOf('en')===0;var path=location.pathname;
var EN=[['Área do cliente','Client area'],['SEU AMBIENTE DE TRABALHO','YOUR WORKSPACE'],['Continuar com o Google','Continue with Google'],['Painel contínuo em múltiplas abas','Continuous multi-tab panel'],['Briefings versionados e pacotes ZIP auditados','Versioned briefings and audited ZIP packages'],['Workspace dedicado e suporte inteligente 24/7','Dedicated workspace and 24/7 smart support'],['Entre para view plan, quota, pedidos e projetos reais da sua conta.','Sign in to view your plan, quota, orders and real projects.'],['Bem-vindo à GAIA','Welcome to GAIA'],['Entre com o e-mail da sua conta verificada.','Sign in with your verified account email.'],['Senha','Password'],['Entrar na minha conta','Sign in to my account'],['Esqueci minha senha','Forgot my password'],['Criar conta','Create account'],['Confirmar e-mail','Confirm email'],['Catálogo e contratação','Catalog and hiring'],['Privacidade e LGPD','Privacy and LGPD'],['Exporte os dados da sua conta ou exclua sua conta definitivamente. Registros de pagamento and theuditoria são retidos por obrigação legal.','Export your account data or permanently delete your account. Payment and audit records are retained as required by law.'],['Exportar meus dados (JSON)','Export my data (JSON)'],['Excluir minha conta','Delete my account'],['Falar no WhatsApp','Chat on WhatsApp'],['Início','Home'],['Services e planos','Services and plans'],['Serviços e planos','Services and plans'],['Recuperar acesso','Recover access'],['Claro','Light'],['for Contadores','for Accountants'],['para Contadores','for Accountants'],['subscription monthly','monthly subscription'],['assinatura mensal','monthly subscription'],['Pronto for operar','Ready to operate'],['Assinatura without fidelidade','Subscription with no lock-in'],['sem fidelidade','with no lock-in'],['/mês','/mo'],['R$ 299,90','US$ 59.90'],['R$ 299.90','US$ 59.90'],['R$ 599,90','US$ 119.90'],['R$ 599.90','US$ 119.90'],['via Mercado Pago','via Stripe'],['Mercado Pago','Stripe'],['Fontes e Limites','Sources and Limits'],['Política de Privacidade','Privacy Policy'],['Termos de Uso','Terms of Use'],['Experiência 3D','3D Experience'],['Ouvir','Listen'],['Som ativo','Sound on'],['Ativar som','Enable sound']];
var PT=[['Track your projects in real time, send structured briefings, download verified ZIP deliveries e conte com suporte contínuo.','Acompanhe seus projetos em tempo real, envie briefings estruturados, baixe entregas ZIP verificadas e conte com suporte contínuo.'],['Your Gaia today','Sua Gaia hoje'],['Entre para view plan, quota, pedidos e projetos reais da sua conta.','Entre para ver plano, cota, pedidos e projetos reais da sua conta.'],['+ New order','+ Novo pedido'],['Plans','Planos'],['Download App','Baixar app'],['Services e planos','Serviços e planos'],['and theuditoria','e auditoria'],['GAIA NEMISIS · Continuous, audited digital portal','GAIA NEMISIS · Portal digital contínuo e auditado'],['3D Experience','Experiência 3D'],['Subscriptions','Assinaturas'],['Terms of Use','Termos de Uso'],['Privacy (LGPD)','Privacidade (LGPD)']];
function apply(){if(!document.body)return;var R=en?EN:PT;var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);var n;while(n=w.nextNode()){var t=n.nodeValue,o=t;for(var i=0;i<R.length;i++){if(t.indexOf(R[i][0])>=0)t=t.split(R[i][0]).join(R[i][1]);}if(t!==o)n.nodeValue=t;}
var loginVisible=!!document.querySelector('input[type="password"]');
if(loginVisible&&(path.indexOf('cliente')>=0||path.indexOf('cadastro')>=0)){document.querySelectorAll('button,a').forEach(function(el){var tx=(el.textContent||'').trim();if(/Exportar meus dados|Excluir minha conta|Export my data|Delete my account|\+ Novo pedido|\+ New order|Download App|Baixar app/.test(tx)){el.style.display='none';el.setAttribute('data-audit-hidden-login','1');}});}}
if(en&&window.speechSynthesis&&!speechSynthesis.__gaiaEnVoice){speechSynthesis.__gaiaEnVoice=1;var orig=speechSynthesis.speak.bind(speechSynthesis);speechSynthesis.speak=function(u){try{u.lang='en-US';var v=speechSynthesis.getVoices().filter(function(x){return /^en/i.test(x.lang);})[0];if(v)u.voice=v;}catch(e){}return orig(u);};}
apply();setTimeout(apply,3000);setTimeout(apply,1800);setTimeout(apply,3500);
}catch(e){}})();
/*audit-fix-legal-admin-en*/
(function(){try{var q=new URLSearchParams(location.search);var lang=(q.get('lang')||localStorage.getItem('gaia-lang')||localStorage.getItem('gaia-lang-v1')||'pt').toLowerCase();if(lang.indexOf('en')!==0)return;var R=[['Termos de Uso — GAIA TAX, GAIA NEMISIS & Pandora One','Terms of Use — GAIA TAX, GAIA NEMISIS & Pandora One'],['Objeto, Legislação Aplicável e Aceitação','Purpose, Applicable Law and Acceptance'],['Limites dos Planos e Developer Core / Antigravity','Plan Limits and Developer Core / Antigravity'],['Sem Fidelidade e Arrependimento em 7 Dias (Art. 49 do CDC)','No Lock-In and 7-Day Withdrawal (Consumer Code Art. 49)'],['Transparência Fiscal MIT / RFB (Não Homologado)','Tax Transparency MIT / RFB (Not Certified)'],['Termos Legais — GAIA TAX','Legal Terms — GAIA TAX'],['Política de Privacidade (LGPD)','Privacy Policy (LGPD)'],['Fontes e Limites','Sources and Limits'],['Fontes oficiais','Official sources'],['Limites da ferramenta','Tool limits'],['Painel administrativo','Admin panel'],['Administração','Administration'],['Usuários','Users'],['Pedidos','Orders'],['Projetos','Projects'],['Configurações','Settings'],['Sair','Sign out'],['Salvar','Save'],['Cancelar','Cancel'],['Buscar','Search'],['Status','Status'],['Data','Date'],['Valor','Amount'],['Cliente','Client']];function apply(){if(!document.body)return;var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);var n;while(n=w.nextNode()){var t=n.nodeValue,o=t;for(var i=0;i<R.length;i++){if(t.indexOf(R[i][0])>=0)t=t.split(R[i][0]).join(R[i][1]);}if(t!==o)n.nodeValue=t;}document.title=document.title.replace('Termos de Uso','Terms of Use').replace('Política de Privacidade','Privacy Policy').replace('Fontes e Limites','Sources and Limits');}apply();setTimeout(apply,3000);setTimeout(apply,2000);}catch(e){}})();
/*stripe-tax-en-order*/
(function(){try{var q=new URLSearchParams(location.search);var lang=(q.get('lang')||localStorage.getItem('gaia-lang')||localStorage.getItem('gaia-lang-v1')||'pt').toLowerCase();if(lang.indexOf('en')!==0||location.pathname.indexOf('/tax')!==0)return;var L=['https://buy.stripe.com/bJe6oJa8u8iN6ttePqgnK0U','https://buy.stripe.com/28EcN7bcy9mR6ttePqgnK0V','https://buy.stripe.com/3cI5kF94qbuZ3hh6iUgnK0W','https://buy.stripe.com/dRm7sN6Wi56B8BB36IgnK0X','https://buy.stripe.com/dRm7sNbcy7eJcRRbDegnK0Y'];function apply(){var els=[].slice.call(document.querySelectorAll('a.tx-btn')).filter(function(el){return /checkout coming soon|request a quote|Subscribe with Stripe/i.test(el.textContent||'');});els.slice(0,5).forEach(function(el,i){el.href=L[i];el.target='_blank';el.rel='noopener';el.style.pointerEvents='auto';el.style.opacity='1';el.removeAttribute('aria-disabled');el.textContent='Subscribe with Stripe';});}apply();setTimeout(apply,800);setTimeout(apply,2200);setTimeout(apply,4500);}catch(e){}})();

/* gaia-correcoes-20261216 */
(function(){try{
if(window.__gaiaCorrecoes20261216)return;window.__gaiaCorrecoes20261216=1;
var q=new URLSearchParams(location.search);var qlang=(q.get('lang')||'').toLowerCase();
var stored='';try{stored=(localStorage.getItem('gaia-lang-v1')||'').toLowerCase();}catch(e){}
var path=location.pathname;
var isTax=(path==='/tax'||path==='/tax/'||path.indexOf('/tax/')===0);
var en = isTax ? (qlang==='en') : ((qlang==='en')||(qlang!=='pt'&&stored==='en'));
var CADASTRO=[
['GAIA NEMISIS | Criar conta','GAIA NEMISIS | Create account'],
['CRIE SUA CONTA GRATUITA','CREATE YOUR FREE ACCOUNT'],
['Acesso do titular','Account holder access'],
['Crie sua conta','Create your account'],
['Cadastre seus dados e confirme seu e-mail para acessar a área do cliente.','Enter your details and confirm your email to access the client area.'],
['Dados do titular','Account holder details'],
['Nome completo','Full name'],['E-mail','Email'],['Senha','Password'],
['Mínimo de 12 caracteres.','Minimum 12 characters.'],
['Confirme a senha','Confirm password'],
['Plano (opcional)','Plan (optional)'],
['Sem plano (grátis','No plan (free'],
['Li e concordo com os','I have read and agree to the'],
['Termos de Uso (versão','Terms of Use (version'],
['Política de Privacidade (versão','Privacy Policy (version'],
['autorizando o envio de e-mail transacional para ativação da conta.','and authorize transactional email for account activation.'],
['Ler termos por escrito','Read the terms'],
['Criar minha conta','Create my account'],
['Não recebeu? Reenviar link de confirmação','Did not receive it? Resend confirmation link'],
['Já tenho conta','I already have an account'],
['Recuperar senha','Recover password'],
['Termos Legais & LGPD','Legal Terms & LGPD'],
['Fechar','Close'],
['Termos de Uso (CDC / Software)','Terms of Use (Consumer Code / Software)'],
['Política de Privacidade (LGPD)','Privacy Policy (LGPD)'],
['Abrir página completa','Open full page'],
['Carregando documento legal...','Loading legal document...'],
['Li e concordo com os Termos','I have read and agree to the Terms'],
['Cadastro de conta','Account registration']];
var PLANOS=[
['GAIA NEMISIS | Plans & Services','GAIA NEMISIS | Plans and Services'],
['NOVA EXPANSÃO NACIONAL • REFORMA TRIBUTÁRIA (CBS • IBS • IS)','NEW NATIONAL EXPANSION • TAX REFORM (CBS • IBS • IS)'],
['NOVA EXPANSÃO GAIA NEMISIS','NEW GAIA NEMISIS EXPANSION'],
['GAIA TAX — Inteligência Tributária para Contadores e Advocacia','GAIA TAX — Tax Intelligence for Accountants and Law Firms (Portuguese workspace)'],
['Plataforma SaaS dedicada à auditoria automática de notas fiscais XML NF-e 55, simulação CBS/IBS Estadual/IBS Municipal/IS, fundamentação legal e gestão multi-CNPJ com isolamento por escritório.','SaaS platform for automatic auditing of NF-e 55 XML invoices, CBS/state IBS/municipal IBS/IS simulation, legal grounding and multi-CNPJ management isolated by firm. The workspace is in Portuguese.'],
['Calculadora CBS / IBS / IS','CBS / IBS / IS Calculator'],
['Simulação no motor Regime Regular com separação automática 2026 vs 2027+ e alíquotas nominais.','Simulation in the Regular Regime engine with automatic 2026 vs 2027+ separation and nominal rates.'],
['Auditoria XML NF-e 55','NF-e 55 XML Audit'],
['Upload de até 25 XMLs por lote com detecção de divergências item a item e revisão humana auditável.','Upload up to 25 XML files per batch with item-by-item divergence detection and auditable human review.'],
['Fundamentação & Dossiê PDF','Legal Grounding & PDF Dossier'],
['Consulta normativa do motor RTC, recálculo v2 e relatórios executivos PDF com SHA-256.','Regulatory lookup in the RTC engine, v2 recalculation and executive PDF reports with SHA-256.'],
['Gestão Multi-CNPJ (RBAC)','Multi-CNPJ Management (RBAC)'],
['Carteira isolada por empresa (CNPJ numérico e alfanumérico) com controle por papéis de equipe.','Isolated portfolio per company (numeric and alphanumeric CNPJ) with team role controls.'],
['Contador','Accountant'],['Advocacia','Law Firm'],['Escritório','Firm'],['Empresarial','Enterprise'],
['XMLs/mês','XML files/month'],['/mês','/month'],
['Abrir Workspace Tributário','Open Tax Workspace (Portuguese)'],
['Fontes e Limites MIT','MIT Sources and Limits'],
['Produto comercial independente da GAIA NEMISIS sobre motor open-source da Receita Federal (Licença MIT), não homologado pela Receita Federal; resultados exigem revisão profissional habilitada.','Independent commercial product by GAIA NEMISIS built on the Federal Revenue open-source engine (MIT License), not certified by the Federal Revenue Service; results require qualified professional review.'],
['painel admin sem reutilizar o Mercado Pago da Gaia (integrações externas próprias sob orçamento)','admin panel without reusing Gaia\u2019s payment account (your own external integrations quoted separately)'],
['flow de ordens e trilha de auditoria SQLite','order flow and SQLite audit trail'],
['alertas e controle de idempotência','alerts and idempotency controls'],
['Does not acssa automaticamente contas externas do cliente.','It does not automatically access the client\u2019s external accounts.'],
['antes de confirmar no Mercado Pago.','before confirming via Stripe.'],
['Mercado Pago','Stripe']];
var HOME=[
['Inteligência Corporativa 3D','3D Corporate Intelligence'],
['03 · GAIA TAX / Tributário','03 · GAIA TAX / Tax'],
['04 · SIMPLES/REGULADO','04 · SIMPLE / REGULATED'],
['Plataforma em expansão','Platform expanding'],
['Workspace tributário','Tax workspace (Portuguese)'],
['Área do cliente','Client area'],
['Todos os direitos reservados','All rights reserved'],
['Pagamento seguro via Mercado Pago','Secure payment via Stripe'],
['Mercado Pago','Stripe']];
var TAX_PT=[
['for Accountants','para Contadores'],['monthly subscription','assinatura mensal'],
['Área do Client','Área do Cliente'],['AMOUNT FINAL','VALOR FINAL'],
['Ready to operate','Pronto para operar'],['Subscription with no lock-in','Assinatura sem fidelidade'],
['Subscribe with Stripe','Assinar'],['Sources and Limits','Fontes e Limites'],
['US$ 9.90','R$ 49,90'],['US$ 19.90','R$ 99,90'],['US$ 29.90','R$ 149,90'],
['US$ 59.90','R$ 299,90'],['US$ 119.90','R$ 599,90'],
['/mo','/mês'],['/month','/mês']];
function pairs(){
 if(isTax&&!en)return TAX_PT;
 if(!en)return [];
 if(path.indexOf('cadastro')>=0||path.indexOf('cliente')>=0)return CADASTRO.concat([['GAIA NEMISIS | Portal do cliente','GAIA NEMISIS | Client Portal'],['Portal do cliente','Client Portal']]);
 if(path.indexOf('planos')>=0)return PLANOS;
 if(path==='/')return HOME;
 return CADASTRO.concat(PLANOS,HOME);
}
function apply(){
 if(!document.body)return;
 var R=pairs();
 if(R.length){
  var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),n;
  while(n=w.nextNode()){var t=n.nodeValue,o=t;
   for(var i=0;i<R.length;i++){if(t.indexOf(R[i][0])>=0)t=t.split(R[i][0]).join(R[i][1]);}
   if(t!==o)n.nodeValue=t;}
  var title=document.title;
  for(var j=0;j<R.length;j++){if(title.indexOf(R[j][0])>=0)title=title.split(R[j][0]).join(R[j][1]);}
  if(title!==document.title)document.title=title;
  document.querySelectorAll('[aria-label],[placeholder],[title]').forEach(function(el){
   ['aria-label','placeholder','title'].forEach(function(a){var v=el.getAttribute(a);if(!v)return;
    for(var k=0;k<R.length;k++){if(v.indexOf(R[k][0])>=0)v=v.split(R[k][0]).join(R[k][1]);}
    el.setAttribute(a,v);});});
 }
 if(path==='/'){
  document.querySelectorAll('body *').forEach(function(el){
   if(el.children.length===0&&/04\s*·/.test(el.textContent||'')){
    el.style.maxWidth='calc(100vw - 32px)';el.style.boxSizing='border-box';
    el.style.whiteSpace='normal';el.style.overflowWrap='anywhere';}});
 }
}
apply();setTimeout(apply,3000);setTimeout(apply,1800);setTimeout(apply,3500);
}catch(e){}})();


/* GAIA lang persistence + planos normalizer 20261217fix2 */
(function(){
 var keys=["gaia_lang","gaia-lang"];
 function save(l){try{keys.forEach(function(k){localStorage.setItem(k,l)})}catch(e){}}
 function stored(){try{for(var i=0;i<keys.length;i++){var v=localStorage.getItem(keys[i]);if(v==="pt"||v==="en")return v}}catch(e){}return null}
 var q=new URLSearchParams(location.search),lang=q.get("lang");
 if(lang==="pt"||lang==="en"){save(lang)}
 else{var s=stored();if(s){q.set("lang",s);location.replace(location.pathname+"?"+q.toString()+location.hash);return}}
 var cur=(lang==="en"||lang==="pt")?lang:(stored()||"pt");
 try{document.documentElement.lang=cur==="en"?"en":"pt-BR"}catch(e){}
 document.addEventListener("click",function(e){var t=e.target.closest?e.target.closest("a,button"):null;if(!t)return;var h=t.getAttribute&&t.getAttribute("href")||"";var m=h.match(/[?&]lang=(pt|en)/);var tx=(t.textContent||"").trim();if(m)save(m[1]);else if(tx==="PT")save("pt");else if(tx==="EN")save("en")},true);
 function cardPrice(node){
  var el=node.parentElement,map=[["Nemesis Starter","49","39"],["Nemesis Pro","149","79"],["Nemesis Studio","399","149"]];
  for(var d=0;el&&d<7;d++,el=el.parentElement){var t=el.textContent||"";
   for(var i=0;i<map.length;i++){if(t.indexOf(map[i][0])>-1&&t.length<2500){
    var re=new RegExp("(R\$\s*)"+map[i][1]+"([.,]90)","g");
    if(re.test(node.nodeValue)){node.nodeValue=node.nodeValue.replace(re,"$1"+map[i][2]+"$2");return}
    var re2=new RegExp("^\s*"+map[i][1]+"([.,]90)\s*$");
    if(re2.test(node.nodeValue)){node.nodeValue=node.nodeValue.replace(re2,map[i][2]+"$1");return}
   }}}
 }
 function fix(){
  if(!document.body)return;
  var onPlanos=/\/planos\/?$/.test(location.pathname);
  var w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),nodes=[];
  while(w.nextNode())nodes.push(w.currentNode);
  nodes.forEach(function(n){var v=n.nodeValue;if(!v)return;
   if(onPlanos&&cur==="pt"){v=v.replace(/Stripe/g,"Mercado Pago")}
   if(onPlanos&&cur==="en"){v=v.replace(/Mercado Pago/g,"Stripe")}
   if(v!==n.nodeValue)n.nodeValue=v;
   if(onPlanos&&cur==="pt"&&/(49|149|399)[.,]90/.test(n.nodeValue))cardPrice(n);
  });
 }
 function start(){fix();var mo=new MutationObserver(function(){mo.disconnect();fix();mo.observe(document.body,{childList:true,subtree:true,characterData:true})});
  if(document.body)mo.observe(document.body,{childList:true,subtree:true,characterData:true});
  [300,1000,2500,5000].forEach(function(ms){setTimeout(fix,ms)});}
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start);else start();
})();
