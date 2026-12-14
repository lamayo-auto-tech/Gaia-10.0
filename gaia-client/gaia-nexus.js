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
  const ec=document.createElement("link");ec.rel="stylesheet";ec.href="/gaia-experience.css?v=20261214w8";document.head.appendChild(ec);
  const es=document.createElement("script");es.src="/gaia-experience.js?v=20261214w8";es.defer=true;document.head.appendChild(es);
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

const langWrap=make("span","nx-lang-wrap");
const bPt=make("button","nx-lang-btn","PT");bPt.type="button";bPt.dataset.lang="pt";
const bEn=make("button","nx-lang-btn","EN");bEn.type="button";bEn.dataset.lang="en";
langWrap.append(bPt,bEn);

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
  document.documentElement.dataset.gaiaTheme=theme;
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
  bPt.setAttribute("aria-pressed",String(lang==="pt"));
  bEn.setAttribute("aria-pressed",String(lang==="en"));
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

bPt.addEventListener("click",()=>{lang="pt";applyLang();});
bEn.addEventListener("click",()=>{lang="en";applyLang();});
toggle.addEventListener("click",()=>{theme=theme==="dark"?"light":"dark";applyTheme();});

nav.append(pwaBtn,langWrap,toggle);
bar.append(brand,nav);
body.prepend(bar);

body.append(footer);
body.append(waBtn);

remember();
applyLang();
})();
