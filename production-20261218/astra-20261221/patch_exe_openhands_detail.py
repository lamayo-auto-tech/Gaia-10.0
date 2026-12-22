import pathlib, re
idx = pathlib.Path('/opt/pandora-one/ui-v1/index.html')
s = idx.read_text()
# 1) remove static chat bar
s = re.sub(r'<div id="astra-tools-bar".*?</div>', '', s, count=1, flags=re.S)
# 2) neutralize JS that creates/wires chat bar: replace mount body segment markers
# Remove relocation/wiring interval targets by renaming ids in JS creation only is risky; instead inject guard script before inline tools that hides/removes bar and adds detail actions.
guard = r'''
<script id="oh-exe-detail-ui7">
(function(){
  function killBar(){var b=document.getElementById('astra-tools-bar'); if(b) b.remove();}
  function lang(){try{return localStorage.getItem('gaia-lang-v1')==='en'?'en':'pt'}catch(e){return 'pt'}}
  function inject(){
    killBar();
    var zip=document.getElementById('oh-det-zip')||document.getElementById('oh-det-share');
    if(!zip || document.getElementById('oh-exe-gen-btn')) return;
    var row=zip.parentNode; if(!row) return;
    var wrap=document.createElement('span');
    wrap.id='oh-exe-gen-wrap';
    wrap.style.cssText='display:inline-flex;gap:8px;flex-wrap:wrap;align-items:center;max-width:100%';
    var sel=document.createElement('select'); sel.id='oh-exe-gen-plat';
    sel.setAttribute('aria-label', lang()==='en'?'Executable platform':'Plataforma do executável');
    sel.innerHTML='<option value="windows">Windows .exe</option><option value="mobile">Mobile</option><option value="macos">macOS</option>';
    sel.style.cssText='appearance:none;border:1px solid rgba(245,158,11,.55);background:linear-gradient(135deg,rgba(245,158,11,.18),rgba(20,22,29,.94));color:#f8fafc;border-radius:999px;padding:9px 34px 9px 14px;font:600 13px/1.2 system-ui;min-height:40px;max-width:100%;box-shadow:0 8px 24px rgba(0,0,0,.28),inset 0 1px 0 rgba(255,255,255,.08);cursor:pointer';
    var btn=document.createElement('button'); btn.type='button'; btn.id='oh-exe-gen-btn';
    btn.textContent=lang()==='en'?'⚙ Generate executable':'⚙ Gerar executável';
    btn.style.cssText='appearance:none;border:1px solid rgba(251,191,36,.75);background:linear-gradient(135deg,#f59e0b,#b45309);color:#111827;border-radius:999px;padding:9px 16px;font:700 13px/1.2 system-ui;min-height:40px;max-width:100%;white-space:normal;box-shadow:0 10px 28px rgba(245,158,11,.28),inset 0 1px 0 rgba(255,255,255,.35);cursor:pointer';
    var status=document.createElement('span'); status.id='oh-exe-gen-status';
    status.style.cssText='font:600 12.5px/1.3 system-ui;color:#fbbf24;max-width:100%;overflow-wrap:anywhere';
    btn.onclick=async function(){
      var title=(document.querySelector('#openhands-page .oh-card div')||{}).textContent||'';
      var promptEl=[].slice.call(document.querySelectorAll('#openhands-page .oh-card div')).filter(function(d){return /^(Pedido:|Prompt:)/.test(d.textContent.trim())})[0];
      var prompt=promptEl?promptEl.textContent.replace(/^(Pedido:|Prompt:)\s*/,'').trim():'';
      if(!prompt) prompt=title.trim();
      btn.disabled=true; status.textContent=lang()==='en'?'Astra working…':'Astra trabalhando…';
      try{
        var r=await fetch('/v1/astra/tool',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:'executable',prompt:prompt,lang:lang(),platform:sel.value})});
        var d=await r.json().catch(function(){return{}});
        if(!r.ok||d.success===false) throw new Error(d.message||d.error||('HTTP '+r.status));
        status.textContent=(lang()==='en'?'Started — see My Projects. ':'Iniciado — veja Meus Projetos. ')+(d.run_id||'');
        var back=document.getElementById('oh-back-list'); if(back) setTimeout(function(){back.click()},1200);
      }catch(e){status.textContent=(lang()==='en'?'Failed: ':'Falha: ')+e.message;}
      btn.disabled=false;
    };
    wrap.appendChild(sel); wrap.appendChild(btn); wrap.appendChild(status);
    row.appendChild(wrap);
  }
  new MutationObserver(inject).observe(document.documentElement,{childList:true,subtree:true});
  document.addEventListener('DOMContentLoaded',inject); inject(); setInterval(inject,900);
})();
</script>
'''
s = re.sub(r'<script id="oh-exe-detail-ui7">.*?</script>', '', s, flags=re.S)
s = s.replace('</body>', guard + '</body>', 1)
s = s.replace('20261222ui6', '20261222ui7')
if 'oh-exe-detail-ui7-css' not in s:
    s = s.replace('</head>', '<style id="oh-exe-detail-ui7-css">#astra-tools-bar{display:none!important}@media(max-width:640px){#oh-exe-gen-wrap{width:100%}#oh-exe-gen-btn,#oh-exe-gen-plat{flex:1 1 140px;min-height:44px}}</style></head>', 1)
idx.write_text(s)
print('patched ui7', 'oh-exe-detail-ui7' in s, 'id="astra-tools-bar"' in s, len(s))
