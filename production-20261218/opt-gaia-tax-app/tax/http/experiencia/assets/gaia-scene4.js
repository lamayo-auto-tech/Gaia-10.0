if('serviceWorker' in navigator){navigator.serviceWorker.getRegistrations().then(function(r){r.forEach(function(x){x.unregister();});});}
(function(){
var c=document.getElementById('webgl-container');if(!c)return;
var lang=(new URLSearchParams(location.search).get('lang')||localStorage.getItem('gaia_lang')||'pt').slice(0,2);
var en=lang==='en';
var ui=document.getElementById('ui-overlay');
if(ui){ui.style.setProperty('background','transparent','important');ui.style.position='relative';ui.style.zIndex='2';ui.innerHTML='<section style="position:relative;z-index:2;max-width:640px;padding:120px 6vw 40px;color:#eef2ff;font-family:Inter,system-ui,sans-serif"><div style="letter-spacing:.35em;color:#d4af37;font-size:12px">GAIA NEMISIS</div><h1 style="font-size:clamp(34px,5vw,64px);line-height:1.05;margin:18px 0">'+(en?'Tax intelligence and automation for your firm':'Inteligência tributária e automação para o seu escritório')+'</h1><p style="font-size:18px;color:#cbd5e1">'+(en?'GAIA TAX, Pandora and AI agents in one platform.':'GAIA TAX, Pandora e agentes de IA em uma única plataforma.')+'</p><p><a href="/cadastro.html" style="display:inline-block;background:#d4af37;color:#111;padding:14px 22px;border-radius:999px;font-weight:700;text-decoration:none;margin-right:12px">'+(en?'Create free account':'Criar conta grátis')+'</a><a href="/tax/planos" style="display:inline-block;border:1px solid #d4af37;color:#fff;padding:14px 22px;border-radius:999px;text-decoration:none">'+(en?'View plans':'Ver planos')+'</a></p></section>';}
var cv=document.createElement('canvas');cv.style.cssText='position:absolute;inset:0;width:100%;height:100%;touch-action:pan-y';c.style.display='block';c.style.zIndex='1';c.style.position='fixed';c.style.inset='0';document.body.appendChild(cv);cv.style.zIndex='1';cv.style.pointerEvents='none';
var x=cv.getContext('2d');var W,H,DPR,t=0,run=true;
function size(){DPR=Math.min(devicePixelRatio||1,innerWidth<768?1.5:2);W=innerWidth;H=innerHeight;cv.width=W*DPR;cv.height=H*DPR;x.setTransform(DPR,0,0,DPR,0,0);}
new ResizeObserver(size).observe(c);addEventListener('resize',size);size();
document.addEventListener('visibilitychange',function(){run=!document.hidden;if(run)requestAnimationFrame(draw);});
var reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
var pts=[];for(var i=0;i<(innerWidth<768?90:220);i++)pts.push([Math.random(),Math.random(),Math.random()*1.6+.4]);
function draw(){if(!run)return;t+=reduced?0:0.008;
var g=x.createRadialGradient(W*.72,H*.42,50,W*.72,H*.42,Math.max(W,H));g.addColorStop(0,'#1e293b');g.addColorStop(.5,'#070b14');g.addColorStop(1,'#030712');x.fillStyle=g;x.fillRect(0,0,W,H);
x.fillStyle='rgba(212,175,55,.8)';pts.forEach(function(p,i){var px=(p[0]*W+Math.sin(t+i)*8+W)%W,py=p[1]*H;x.beginPath();x.arc(px,py,p[2],0,7);x.fill();});
var cx=W<768?W*.5:W*.72,cy=W<768?H*.68:H*.46,R=Math.min(W,H)*(W<768?.20:.26);
for(var k=0;k<4;k++){x.save();x.translate(cx,cy);x.rotate(t*(.25+k*.08)+k*.7);x.scale(1,.34);x.strokeStyle='rgba(212,175,55,'+(.75-k*.13)+')';x.lineWidth=1.6;x.beginPath();x.arc(0,0,R*(1+k*.22),0,7);x.stroke();var a=t*2+k*1.7;x.fillStyle='#f5d67b';x.beginPath();x.arc(Math.cos(a)*R*(1+k*.22),Math.sin(a)*R*(1+k*.22),4,0,7);x.fill();x.restore();}
var og=x.createRadialGradient(cx-R*.35,cy-R*.35,R*.1,cx,cy,R);og.addColorStop(0,'#fff7cc');og.addColorStop(.35,'#d4af37');og.addColorStop(.75,'#7c5a10');og.addColorStop(1,'#1a1205');x.fillStyle=og;x.beginPath();x.arc(cx,cy,R,0,7);x.fill();
x.strokeStyle='rgba(255,235,170,.55)';for(var j=-3;j<=3;j++){x.beginPath();x.ellipse(cx,cy+j*R/4,R*Math.sqrt(1-(j/4)*(j/4)),R*.16,0,0,7);x.stroke();}
requestAnimationFrame(draw);}
draw();
})();
;(function(){var n=0,t=performance.now();function f(){n++;var e=performance.now();if(e-t>=1000){document.title='FPS:'+n;window.__gaiaFps=n;n=0;t=e}requestAnimationFrame(f)}requestAnimationFrame(f)})();
