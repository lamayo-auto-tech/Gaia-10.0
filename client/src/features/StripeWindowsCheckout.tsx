import {useEffect,useRef,useState,type FormEvent} from "react";
import {
  stripeWindowsTestConfigured,
  stripeWindowsEnroll,
  stripeWindowsRequest
} from "./stripeWindowsSession";

// Stripe TEST only. The hosted payment page is opened in the OS browser.
// This component MUST NOT decide license entitlement from a redirect.
const prices={starter:"R$ 39,90",pro:"R$ 79,90",studio:"R$ 159,90"} as const;
type Plan=keyof typeof prices;
const termsVersion=(import.meta.env.VITE_GAIA_APPROVED_TERMS_VERSION??"").trim();
const privacyVersion=(import.meta.env.VITE_GAIA_APPROVED_PRIVACY_VERSION??"").trim();
const termsUrl=(import.meta.env.VITE_GAIA_APPROVED_LEGAL_URL??"").trim();
const legalReady=/^gaia-[a-z0-9][a-z0-9.-]{7,79}$/.test(termsVersion)&&
  /^gaia-[a-z0-9][a-z0-9.-]{7,79}$/.test(privacyVersion)&&
  /^https:\/\//.test(termsUrl);

function safeStripeTestCheckoutUrl(value:unknown){
  if(typeof value!=="string"||value.length>8192)return null;
  try{
    const u=new URL(value);
    if(u.protocol!=="https:"||u.hostname!=="checkout.stripe.com"||
       !!u.port||!!u.username||!!u.password||!!u.search||
       !u.pathname.startsWith("/c/pay/"))return null;
    return u.href;
  }catch{return null;}
}
export default function StripeWindowsCheckout(){
  const [plan,setPlan]=useState<Plan>("starter");
  const [accepted,setAccepted]=useState(false);
  const [working,setWorking]=useState(false);
  const [message,setMessage]=useState("");
  const [link,setLink]=useState("");
  const attempt=useRef("");
  useEffect(()=>{
    const onSelect=(event:Event)=>{
      const p=(event as CustomEvent<{plan?:string}>).detail?.plan;
      if(p==="starter"||p==="pro"||p==="studio"){setPlan(p);attempt.current="";}
    };
    window.addEventListener("gaia-select-plan",onSelect);
    return ()=>window.removeEventListener("gaia-select-plan",onSelect);
  },[]);
  async function subscribe(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!stripeWindowsTestConfigured||!legalReady||!accepted||working||
       !window.gaiaGuestWallet?.openCheckout)return;
    setWorking(true);setMessage("");
    try{
      // TEST server is the source of readiness. No local boolean can enable
      // checkout without authenticated server acceptance.
      await stripeWindowsEnroll();
      const control=await stripeWindowsRequest("/v1/stripe/test-subscription/status");
      if(control.environment!=="test"||control.checkoutEnabled!==true){
        throw Error("GAIA_STRIPE_TEST_SERVER_NOT_READY");
      }
      if(!attempt.current)attempt.current=crypto.randomUUID();
      const response=await stripeWindowsRequest("/v1/stripe/test-subscription/checkout","POST",{
        planCode:plan,idempotencyKey:attempt.current,
        termsVersion,privacyVersion,acceptedPolicies:true
      });
      if(response.environment!=="test"||typeof response.checkoutSessionId!=="string"||
         !response.checkoutSessionId.startsWith("cs_test_")){
        throw Error("GAIA_STRIPE_TEST_CHECKOUT_UNTRUSTED");
      }
      const checkout=safeStripeTestCheckoutUrl(response.checkoutUrl);
      if(!checkout)throw Error("GAIA_STRIPE_TEST_URL_UNTRUSTED");
      setLink(checkout);
      try{
        await window.gaiaGuestWallet.openCheckout(checkout);
        setMessage("Checkout Stripe TEST aberto no navegador. Pagamento de teste não ativa licença comercial.");
      }catch{
        setMessage("Sessão de teste criada. Abra o link seguro abaixo.");
      }
    }catch{
      // Do not rotate idempotency on unknown provider outcome.
      setMessage("Stripe TEST indisponível ou pedido em conferência. Nenhuma nova cobrança será repetida automaticamente.");
    }finally{setWorking(false);}
  }
  return <section id="gaia-stripe-checkout" className="card" aria-label="Assinatura mensal Stripe em homologação">
    <h3>Stripe: assinatura mensal</h3>
    <p className="muted">Canal de homologação. O cartão é preenchido apenas na página segura do Stripe. A renovação Premium depende de fatura paga, verificação no servidor e licença assinada.</p>
    {!stripeWindowsTestConfigured
      ? <p className="notice" role="status">Stripe em preparação. A contratação mensal ainda não está liberada neste executável.</p>
      : <form onSubmit={e=>void subscribe(e)}>
          <fieldset disabled={working||!legalReady}>
            <label>Assinatura mensal
              <select value={plan} onChange={e=>{setPlan(e.target.value as Plan);attempt.current="";setLink("");}}>
                {Object.entries(prices).map(([code,amount])=>
                  <option value={code} key={code}>{code.toUpperCase()} · {amount}/mês</option>)}
              </select>
            </label>
            <label><input type="checkbox" required checked={accepted} onChange={e=>setAccepted(e.target.checked)}/>
              Li e aceito os <a href={termsUrl} target="_blank" rel="noopener noreferrer">Termos e a Política de Privacidade</a>.
            </label>
            <button type="submit" disabled={!accepted||working||!!link}>
              {working?"Consultando Stripe TEST...":"Abrir pagamento Stripe TEST"}
            </button>
          </fieldset>
          {link && <p><a href={link} target="_blank" rel="noopener noreferrer">Reabrir Checkout Stripe TEST existente</a></p>}
          {message && <p role="status" className="notice">{message}</p>}
        </form>}
  </section>;
}
