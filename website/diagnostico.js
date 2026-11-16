'use strict';
(() => {
  const endpoint='https://mcyazcafcjefpqawepcy.supabase.co/functions/v1/gaia-commerce-sandbox-gateway';
  const button=document.getElementById('check');
  async function verify(path,element) {
    const status=document.getElementById(element+'-state');
    const detail=document.getElementById(element+'-detail');
    status.textContent='Consultando';status.className='state';
    try {
      const response=await fetch(endpoint+path,{
        method:'GET',cache:'no-store',credentials:'omit',redirect:'error',
        signal:AbortSignal.timeout(10000)
      });
      const payload=await response.json();
      const ok=path==='/health'
        ? response.ok&&payload.status==='staging'&&payload.paymentsEnabled===false&&payload.licensesEnabled===false
        : response.ok&&payload.ready===true&&payload.paymentsEnabled===false&&payload.licensesEnabled===false;
      status.textContent=ok?'Aprovado':'Não aprovado';
      status.className=ok?'state ok':'state bad';
      detail.textContent=ok
        ? path==='/health'
          ? 'Servidor HTTPS respondeu. Cobranças e licenças permanecem desligadas.'
          : 'Servidor confirmou uma consulta real ao banco. Cobranças e licenças permanecem desligadas.'
        : 'Não foi possível validar esta etapa. HTTP '+response.status+'.';
    } catch {
      status.textContent='Não verificado';status.className='state bad';
      detail.textContent='Não foi possível completar a consulta HTTP neste navegador. Verifique rede e configuração da API.';
    }
  }
  async function check() {
    button.disabled=true;
    try {await Promise.all([verify('/health','health'),verify('/ready','ready')]);}
    finally {button.disabled=false;}
  }
  button.addEventListener('click',()=>void check());
  void check();
})();
