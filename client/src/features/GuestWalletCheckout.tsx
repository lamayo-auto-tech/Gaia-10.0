import {useEffect,useRef,useState,type FormEvent} from "react";
import {
  guestWalletAvailable,guestWalletInit,guestWalletEnroll,
  guestWalletRequest,guestWalletSnapshot,safePicPayWalletUrl,
  type GuestWalletSnapshot
} from "./guestWalletSession";
import {activeCommerceTier} from "./commerceAccess";
import {validCpf} from "./validCpf";

// No email, password or commercial account form. An anonymous Supabase identity
// is silently created only at explicit purchase intent, then stored via Windows
// DPAPI to preserve the order and entitlements after restarting.
const prices={starter:"R$ 39,90",pro:"R$ 79,90",studio:"R$ 159,90"} as const;
type Plan=keyof typeof prices;
const openStates=["created","creating","pending","uncertain","needs_review"];
const termsVersion=(import.meta.env.VITE_GAIA_APPROVED_TERMS_VERSION??"").trim();
const privacyVersion=(import.meta.env.VITE_GAIA_APPROVED_PRIVACY_VERSION??"").trim();
const termsUrl=(import.meta.env.VITE_GAIA_APPROVED_LEGAL_URL??"").trim();
export default function GuestWalletCheckout(){
  const [ready,setReady]=useState(false);
  const [busy,setBusy]=useState(false);
  const [plan,setPlan]=useState<Plan>("starter");
  const [firstName,setFirstName]=useState("");
  const [lastName,setLastName]=useState("");
  const [cpf,setCpf]=useState("");
  const [accepted,setAccepted]=useState(false);
  const [message,setMessage]=useState("");
  const [subscription,setSubscription]=useState<GuestWalletSnapshot|null>(null);
  const [checkoutUrl,setCheckoutUrl]=useState("");
  const attempt=useRef("");
  const openOrder=subscription?.transactions.find(x=>openStates.includes(x.status));
  const validTerms=/^gaia-[a-z0-9][a-z0-9.-]{7,79}$/.test(termsVersion)&&
    /^gaia-[a-z0-9][a-z0-9.-]{7,79}$/.test(privacyVersion)&&
    /^https:\/\//.test(termsUrl);

  async function recoverLink(){
    try{
      const r=await guestWalletRequest("/v1/wallet/guest-pending-checkout");
      const safe=safePicPayWalletUrl(r.paymentUrl);
      if(safe)setCheckoutUrl(safe);
      return safe;
    }catch{return null;}
  }
  useEffect(()=>{
    let mounted=true;
    void (async()=>{
      try{
        // A transient /health failure must NOT prevent retrieval of a
        // previously purchased entitlement. New purchases remain disabled.
        let available=false;
        try{available=await guestWalletAvailable();}catch{}
        if(!mounted)return;
        setReady(available);
        const status=await guestWalletInit();
        if(!mounted||!status)return;
        setSubscription(status);
        if(status.transactions.some(x=>x.status==="pending"))
          await recoverLink();
      }catch{
        if(mounted)setMessage("Não foi possível recuperar a sessão de compra. Nenhum pagamento foi iniciado.");
      }
    })();
    const select=(event:Event)=>{
      const selected=(event as CustomEvent<{plan?:string}>).detail?.plan;
      if(selected==="starter"||selected==="pro"||selected==="studio"){
        setPlan(selected);attempt.current="";
      }
    };
    window.addEventListener("gaia-select-plan",select);
    return ()=>{
      mounted=false;
      window.removeEventListener("gaia-select-plan",select);
    };
  },[]);

  async function refresh(){
    setBusy(true);setMessage("");
    try{
      const current=await guestWalletSnapshot();
      const previous=current.transactions.find(x=>openStates.includes(x.status));
      let notice=previous?"Consultando o PicPay. Não gere outra cobrança.":"Nenhum pedido aberto para esta instalação.";
      if(previous){
        try{
          // Read/settle the EXISTING reference only; never create or repeat a payment.
          const result=await guestWalletRequest("/v1/wallet/guest-reconcile","POST",{
            referenceId:previous.referenceId
          });
          notice=result.status==="active"
            ?"Pagamento confirmado pelo servidor. Confira seu plano Premium."
            :"Pagamento ainda não confirmado. O pedido não foi repetido.";
        }catch(error){
          // The provider may be temporarily offline, deny a read or report
          // that a reference is missing. None permits a second charge.
          const code=error instanceof Error?error.message:"";
          notice=code==="PROVIDER_REFERENCE_NOT_FOUND_REVIEW_REQUIRED"
            ?"O PicPay não encontrou a referência do pedido. O suporte precisa revisar antes de outra cobrança."
            :code==="PROVIDER_AUTHORIZATION_DENIED"
              ?"O PicPay recusou a consulta do pedido (permissão 403). O suporte precisa conferir a integração."
              :"Consulta do PicPay indisponível. Seu pedido não foi repetido.";
        }
      }
      const next=await guestWalletSnapshot();
      setSubscription(next);
      if(next.transactions.some(x=>x.status==="pending")){
        const link=await recoverLink();
        if(!link)notice+=" Se o pedido estiver pendente, recupere o link abaixo.";
      }else if(!next.transactions.some(x=>openStates.includes(x.status))){
        setCheckoutUrl("");
      }
      setMessage(notice);
    }catch(e){
      setMessage(e instanceof Error&&e.message==="GAIA_GUEST_NO_SESSION"
        ?"Ainda não há compra nesta instalação."
        :"Não foi possível consultar o pedido agora. Não gere outra cobrança.");
    }finally{setBusy(false);}
  }
  async function recoverPending(){
    if(busy)return;
    setBusy(true);
    try{
      const url=await recoverLink();
      setMessage(url
        ?"Link do pedido existente recuperado. Clique em Abrir pagamento seguro no PicPay."
        :"Link ainda indisponível. Consulte o suporte do GAIA antes de pedir nova cobrança.");
    }finally{setBusy(false);}
  }
  async function start(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(busy||!ready||!accepted||!validTerms)return;
    setBusy(true);setMessage("");
    try{
      if(!validCpf(cpf)){
        setMessage("CPF inválido. Confira os 11 dígitos antes de abrir o PicPay. Nenhum pedido foi criado.");
        return;
      }
      // Reject invalid payer details before creating anonymous identities or
      // a financially durable payment intent.
      await guestWalletEnroll();
      const existing=await guestWalletSnapshot();
      setSubscription(existing);
      const previous=existing.transactions.find(x=>openStates.includes(x.status));
      if(previous){
        if(previous.status==="pending"){
          const url=await recoverLink();
          setMessage(url?"Pedido existente recuperado. Abra o pagamento abaixo.":"Pedido existente sem link disponível. Confira o status; não solicite outra cobrança.");
        }else setMessage("Há um pedido em conferência. Não será criada outra cobrança.");
        return;
      }
      // A confirmed terminal order may be followed by a fresh purchase.
      // Reusing its prior idempotency key would keep returning 409 forever.
      // Never reset the key for a created/pending/uncertain order.
      if(existing.transactions.length>0 &&
         existing.transactions.every(x=>!openStates.includes(x.status)))
        attempt.current="";
      if(!attempt.current)attempt.current=crypto.randomUUID();
      const created=await guestWalletRequest("/v1/wallet/guest-checkout","POST",{
        plan,idempotencyKey:attempt.current,
        termsVersion,privacyVersion,acceptedPolicies:true,
        buyer:{firstName:firstName.trim(),lastName:lastName.trim(),document:cpf}
      });
      const url=safePicPayWalletUrl(created.paymentUrl);
      if(!url)throw new Error("GAIA_WALLET_CHECKOUT_URL_INVALID");
      setCheckoutUrl(url);
      setCpf("");
      // Open the successfully created checkout BEFORE consulting the
      // subscription again. A transient snapshot outage must never prevent
      // the customer from reaching their existing PicPay payment page.
      setMessage("Pedido criado. Abra o PicPay pelo navegador. O GAIA não recebe dados do cartão.");
      try {
        if(window.gaiaGuestWallet?.openCheckout){
          await window.gaiaGuestWallet.openCheckout(url);
          setMessage("Pagamento aberto no navegador. Volte ao GAIA para atualizar o status.");
        } else {
          window.open(url,"_blank","noopener,noreferrer");
        }
      } catch {
        setMessage("Pedido salvo. O navegador não abriu automaticamente; use o link do PicPay abaixo.");
      }
      // Payment recovery is possible through the saved link even when
      // the follow-up subscription refresh temporarily fails.
      try{setSubscription(await guestWalletSnapshot());}catch{}
    }catch(e){
      const code=e instanceof Error?e.message:"";
      setMessage(
        ["RECONCILE_BEFORE_RETRY","ORDER_IN_PROGRESS","PAYMENT_CREATION_UNCERTAIN_DO_NOT_REPEAT"].includes(code)
          ?"Pedido em conferência. Não faça outra cobrança. Atualize o status ou procure o suporte GAIA."
          : code==="GAIA_GUEST_ANONYMOUS_AUTH_REQUIRED"||code==="GAIA_GUEST_AUTH_UNAVAILABLE"
            ?"Compra sem cadastro temporariamente indisponível. Nenhuma cobrança foi criada."
            :"Não foi possível abrir o pagamento. Confira o status antes de tentar novamente."
      );
      try{setSubscription(await guestWalletSnapshot());}catch{}
    }finally{setBusy(false);}
  }
  return (
    <section id="gaia-commerce-account" className="card" aria-label="Assinatura GAIA sem cadastro comercial">
      <h3>Escolha seu plano e pague pelo PicPay</h3>
      <p className="muted">Não é preciso criar outra conta comercial nem uma nova senha. A compra usa uma sessão protegida neste computador. O modo Free continua disponível.</p>
      <p className="muted">Plano atual: <strong>{activeCommerceTier().toUpperCase()}</strong>. O acesso pago só é liberado após confirmação do PicPay pelo servidor e verificação da licença.</p>
      {subscription && <p className="notice" role="status">Situação da assinatura: {subscription.status==="active"?"ativa":"sem pagamento confirmado"}.</p>}
      <form onSubmit={e=>void start(e)}>
        <fieldset disabled={busy||!ready||!validTerms}>
          <label>Plano escolhido
            <select value={plan} onChange={e=>{setPlan(e.target.value as Plan);attempt.current="";}}>
              {Object.entries(prices).map(([name,price])=>
                <option value={name} key={name}>{name.toUpperCase()} · {price} · 30 dias</option>)}
            </select>
          </label>
          <label>Nome
            <input required minLength={2} maxLength={80} value={firstName} onChange={e=>setFirstName(e.target.value)}/>
          </label>
          <label>Sobrenome
            <input required minLength={2} maxLength={80} value={lastName} onChange={e=>setLastName(e.target.value)}/>
          </label>
          <label>CPF para pagamento
            <input required autoComplete="off" inputMode="numeric" pattern="[0-9]{11}" title="Informe um CPF válido, com 11 dígitos"
              maxLength={11} value={cpf} onChange={e=>setCpf(e.target.value)}/>
          </label>
          <label>
            <input type="checkbox" checked={accepted} required onChange={e=>setAccepted(e.target.checked)}/>
            Li e aceito os <a href={termsUrl} rel="noopener noreferrer" target="_blank">Termos de Uso e a Política de Privacidade</a>.
          </label>
          {openOrder && <p className="notice">Existe um pedido {openOrder.status==="pending"?"pendente":"em conferência"}. A criação de outro pagamento fica bloqueada.</p>}
          <button type="submit" disabled={!accepted||!!openOrder||!!checkoutUrl}>
            Prosseguir para o PicPay
          </button>
        </fieldset>
      </form>
      {checkoutUrl && (
        <p className="notice">
          <a href={checkoutUrl} target="_blank" rel="noopener noreferrer">
            Abrir pagamento seguro no PicPay (pedido existente)
          </a>
        </p>
      )}
      {openOrder?.status==="pending" && !checkoutUrl && (
        <button type="button" className="secondary" disabled={busy} onClick={()=>void recoverPending()}>
          Recuperar link do pagamento existente
        </button>
      )}
      {subscription && <button type="button" className="secondary" disabled={busy} onClick={()=>void refresh()}>
        Atualizar status do pagamento
      </button>}
      {!ready && <p className="notice">Pagamento sem cadastro comercial ainda não habilitado no servidor. Nenhuma cobrança será iniciada.</p>}
      {!validTerms && <p className="notice">Contratação indisponível: termos aprovados não configurados.</p>}
      {message && <p className="notice" role="status">{message}</p>}
      <p className="muted">O PicPay oferece as formas de pagamento habilitadas para essa integração. Esta contratação é pré-paga por 30 dias, sem renovação automática.</p>
    </section>
  );
}
