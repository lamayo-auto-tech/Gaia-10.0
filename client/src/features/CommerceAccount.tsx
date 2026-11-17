import { completeCommercePasswordRecovery } from "./commerceRecovery";
import { commercialAuthErrorMessage } from "./commercialAuthErrors";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { updateCommerceSession,clearCommerceSession,activeCommerceTier } from "./commerceAccess";
import { t } from "../i18n";

type Mode = "login" | "signup" | "recover" | "reset";
type Subscription = {
  plan: string;
  status: string;
  expiresAt: string | null;
  deviceLinked: boolean;
  deviceLimit: number;
  paymentsEnabled: boolean;
  oneTimePayments?: boolean;
  automaticRecurrence?: boolean;
  transactions: Array<{orderId?:string;referenceId:string;plan:string;status:string;expiresAt:string|null}>;
};

/**
 * Separate Supabase Auth for GAIA commercial subscriptions, preserving the
 * existing GAIA LOCAL account. No passwords or access tokens in localStorage.
 * All URLs/keys below are NON-SECRET build time configuration. Do not ship
 * service_role or payment provider credentials with the Windows executable.
 */
let cachedCommerceSession:{token:string;receipt:Subscription}|undefined;
// PicPay Wallet checkout URLs can carry query parameters which must be kept.
// Only allow the trusted provider's HTTPS checkout origin and pathname.
function trustedPicPayCheckout(raw:unknown,oneTime=false):string|null {
  if(typeof raw!=="string")return null;
  try {
    const url=new URL(raw);
    if(url.protocol!=="https:"||url.username||url.password||url.port||url.hash)return null;
    if(oneTime) {
      if(url.hostname!=="link.picpay.com")return null;
    } else if(url.hostname!=="app.picpay.com"||
              !url.pathname.startsWith("/checkout/"))return null;
    return url.toString();
  } catch{return null;}
}
export default function CommerceAccount() {
  const authOrigin = (import.meta.env.VITE_GAIA_COMMERCE_AUTH_URL ?? "").trim();
  const publicKey = (import.meta.env.VITE_GAIA_COMMERCE_PUBLIC_KEY ?? "").trim();
  const apiOrigin = (import.meta.env.VITE_GAIA_LICENSING_API_URL ?? "").trim();
  const configured = import.meta.env.VITE_GAIA_COMMERCE_ENABLED === "true" &&
    /^https:\/\//.test(authOrigin) &&
    /^https:\/\//.test(apiOrigin) && publicKey.length > 10;
  const [mode,setMode]=useState<Mode>("login");
  const [email,setEmail]=useState("");
  const [password,setPassword]=useState("");
  const [recoveryCode,setRecoveryCode]=useState("");
  const otpConfigured=import.meta.env.VITE_GAIA_COMMERCE_RECOVERY_OTP_ENABLED === "true";
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const [accessToken,setAccessToken]=useState(()=>cachedCommerceSession?.token??"");
  const [subscription,setSubscription]=useState<Subscription|null>(()=>cachedCommerceSession?.receipt??null);
  const [selectedPlan,setSelectedPlan]=useState<"starter"|"pro"|"studio">("starter");
  const [buyerFirstName,setBuyerFirstName]=useState("");
  const [buyerLastName,setBuyerLastName]=useState("");
  const [buyerCpf,setBuyerCpf]=useState("");
  const [checkoutUrl,setCheckoutUrl]=useState("");
  const [linkOrderId,setLinkOrderId]=useState("");
  const [walletReferenceId,setWalletReferenceId]=useState("");
  const approvedTermsVersion=(import.meta.env.VITE_GAIA_APPROVED_TERMS_VERSION??"").trim();
  const approvedPrivacyVersion=(import.meta.env.VITE_GAIA_APPROVED_PRIVACY_VERSION??"").trim();
  const legalDocumentsUrl=(import.meta.env.VITE_GAIA_APPROVED_LEGAL_URL??"").trim();
  // The email confirmation page must be an HTTPS redirect URL allowlisted
  // in Supabase Auth. Do not fall back to a local loopback Site URL.
  const confirmationUrl="https://headless-tddgesyfvra-davidcruner-140b.wix-site-host.com/confirmacao-email.html";
  const policyVersionValid=(value:string)=>/^gaia-[a-z0-9][a-z0-9.-]{7,79}$/.test(value);
  const checkoutEnabled=import.meta.env.VITE_GAIA_COMMERCE_CHECKOUT_ENABLED === "true" &&
    policyVersionValid(approvedTermsVersion) &&
    policyVersionValid(approvedPrivacyVersion) &&
    /^https:\/\//.test(legalDocumentsUrl);
  const [acceptedPolicies,setAcceptedPolicies]=useState(false);
  const [acceptedOneTime,setAcceptedOneTime]=useState(false);
  const oneTimeAttemptKey=useRef<string>("");
  const openWalletOrder=subscription?.oneTimePayments?undefined:
    subscription?.transactions?.find(transaction=>
      ["created","creating","pending","uncertain","needs_review"].includes(transaction.status));
  // Never allow a second checkout while an order already exists,
  // including when its original URL has been recovered.
  const walletNeedsReview=Boolean(openWalletOrder || checkoutUrl);

  function licensingEndpoint(path:string): URL {
    const base=new URL(apiOrigin);
    // Supabase Edge Functions have a path prefix; a leading slash would
    // otherwise discard /functions/v1/<function-name>.
    if(base.pathname.startsWith("/functions/v1/")) {
      const href=base.href.endsWith("/")?base.href:base.href+"/";
      return new URL(path.replace(/^\/+/, ""),href);
    }
    return new URL(path,base);
  }
  async function accountRequest(path:string,body:object) {
    const res=await fetch(new URL(path,authOrigin),{
      method:"POST",cache:"no-store",redirect:"error",
      headers:{"Content-Type":"application/json",apikey:publicKey},
      body:JSON.stringify(body)
    });
    if(!res.ok) {
      const errorBody=await res.json().catch(()=>null) as
        {code?:unknown;error_code?:unknown}|null;
      const code=typeof errorBody?.code==="string"?errorBody.code:
        typeof errorBody?.error_code==="string"?errorBody.error_code:"";
      const operation=path.includes("/token?")?"login":
        path.startsWith("/auth/v1/signup")?"signup":"recover";
      throw new Error(commercialAuthErrorMessage(res.status,code,operation));
    }
    return res.json() as Promise<Record<string,unknown>>;
  }
  async function recoverPendingWalletCheckout(token:string,manual=false) {
    try {
      const response=await fetch(licensingEndpoint("/v1/wallet/pending-checkout"),{
        method:"GET",cache:"no-store",redirect:"error",
        headers:{Authorization:"Bearer "+token}
      });
      if(!response.ok){
        if(manual)setNotice("Não há link recuperável para esse pedido. Consulte o status ou procure o suporte GAIA. Não gere outra cobrança.");
        return;
      }
      const payload=await response.json() as {paymentUrl?:unknown};
      const url=trustedPicPayCheckout(payload.paymentUrl);
      if(!url){
        if(manual)setNotice("O endereço de pagamento recebido precisa de conferência. Não gere outra cobrança.");
        return;
      }
      setCheckoutUrl(url);
      if(manual)setNotice("Link do pedido existente recuperado. Clique em Continuar pagamento no PicPay.");
    } catch {
      if(manual)setNotice("Não foi possível recuperar o link agora. Não gere outra cobrança.");
    }
  }
  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if(!configured||busy)return;
    setBusy(true);setNotice("");
    try {
      if(mode==="reset") {
        if(!otpConfigured)throw new Error("Recuperação por código não configurada.");
        await completeCommercePasswordRecovery({authOrigin,publishableKey:publicKey,email,otp:recoveryCode,newPassword:password});
        setRecoveryCode("");
        setNotice("Senha atualizada. Entre com a nova senha.");
        setMode("login");
      } else if(mode==="signup") {
        if(password.length<12)throw new Error("Use uma senha de pelo menos 12 caracteres.");
        await accountRequest(
          "/auth/v1/signup?redirect_to="+encodeURIComponent(confirmationUrl),
          {email,password}
        );
        setNotice("Abra o e-mail de confirmação. O link deve levar à página de validação do GAIA; se abrir localhost, contate o suporte e tente entrar novamente, pois seu e-mail pode já estar confirmado.");
        setMode("login");
      } else if(mode==="recover") {
        await accountRequest("/auth/v1/recover",{email});
        setNotice(otpConfigured
          ? "Se o e-mail estiver cadastrado, insira o código de recuperação recebido."
          : "Se o e-mail estiver cadastrado, você receberá instruções de recuperação.");
        setMode(otpConfigured?"reset":"login");
      } else {
        const response=await accountRequest("/auth/v1/token?grant_type=password",{email,password});
        const token=response.access_token;
        if(typeof token!=="string"||token.length<40)throw new Error("Sessão não confirmada.");
        // Supabase identity is verified server-side before GAIA creates a
        // separate commerce tenant. The client cannot choose its own tenant.
        const enrolled=await fetch(licensingEndpoint("/v1/account/enroll"),{
          method:"POST",
          headers:{Authorization:"Bearer "+token},
          cache:"no-store",redirect:"error"
        });
        if(!enrolled.ok) {
          setNotice(enrolled.status===503
            ? "O serviço remoto de cadastro do GAIA ainda não está ativo."
            : "Confirme seu e-mail para concluir o cadastro da assinatura.");
          return;
        }
        // Validate commercial ownership on the private GAIA backend.
        const result=await fetch(licensingEndpoint("/v1/wallet/my-subscription"),{
          headers:{Authorization:"Bearer "+token},cache:"no-store"
        });
        if(!result.ok) {
          setNotice("Login realizado, mas a conta ainda não está vinculada a uma assinatura GAIA.");
          return;
        }
        const data=await result.json() as Subscription;
        setAccessToken(token);setSubscription(data);
        cachedCommerceSession={token,receipt:data};
        updateCommerceSession(token,data);
        const resumable=data.transactions?.find(x=>["pending","paid_observed","needs_review"].includes(x.status));
        setLinkOrderId(resumable?.orderId??"");
        setWalletReferenceId(data.transactions?.find(x=>["pending","paid","uncertain","needs_review"].includes(x.status))?.referenceId??"");
        if(!data.oneTimePayments&&data.transactions?.some(x=>x.status==="pending"))
          await recoverPendingWalletCheckout(token);
        setNotice(data.status==="active"
          ? "Conta conectada. Seu plano pago foi reconhecido pelo servidor GAIA."
          : "Conta conectada. O modo Free permanece disponível até a confirmação de um pagamento.");
      }
    } catch(err) {
      // A blocked CSP, network outage or preflight failure is not a wrong
      // password and must not be mistaken for a denied PicPay payment.
      setNotice(err instanceof TypeError
        ? "Não foi possível conectar ao servidor de assinaturas. Verifique sua conexão com a internet e tente novamente. Nenhuma cobrança foi iniciada nesta etapa."
        : err instanceof Error?err.message:"Não foi possível concluir a operação.");
    } finally {
      setPassword("");
      setBusy(false);
    }
  }
  async function startCheckout(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if(!configured || !checkoutEnabled || !subscription?.paymentsEnabled ||
       !accessToken || !acceptedPolicies || busy)return;
    if(walletNeedsReview) {
      setNotice("Há um pedido anterior sem conclusão confirmada. Consulte o status antes de solicitar outra cobrança; não pague duas vezes.");
      return;
    }
    setBusy(true);setNotice("");setCheckoutUrl("");
    try {
      const oneTime=subscription.oneTimePayments===true;
      if(oneTime && !acceptedOneTime)
        throw new Error("Confirme a contratação avulsa antes de iniciar o pagamento.");
      if(!oneTimeAttemptKey.current)
        oneTimeAttemptKey.current=crypto.randomUUID();
      const result=await fetch(licensingEndpoint(
        oneTime?"/v1/paymentlink/checkout":"/v1/wallet/checkout"
      ),{
        method:"POST",cache:"no-store",redirect:"error",
        headers:{"Content-Type":"application/json",Authorization:"Bearer "+accessToken},
        body:JSON.stringify(oneTime
          ? {plan:selectedPlan,idempotencyKey:oneTimeAttemptKey.current,
             termsVersion:approvedTermsVersion,privacyVersion:approvedPrivacyVersion,
             consentOneTime:true}
          : {plan:selectedPlan,idempotencyKey:oneTimeAttemptKey.current,
             acceptedPolicies:true,
             termsVersion:approvedTermsVersion,privacyVersion:approvedPrivacyVersion,
             buyer:{firstName:buyerFirstName.trim(),
               lastName:buyerLastName.trim(),document:buyerCpf}})
      });
      if(!result.ok) {
        const failure=await result.json().catch(()=>null) as {code?:unknown}|null;
        const code=typeof failure?.code==="string"?failure.code:"";
        if(["PAYMENT_CREATION_UNCERTAIN_DO_NOT_REPEAT","RECONCILE_BEFORE_RETRY",
            "ORDER_IN_PROGRESS"].includes(code)) {
          throw new Error("O PicPay ainda não confirmou a criação do pedido. Não inicie outra cobrança. Clique em Atualizar status da assinatura ou procure o suporte GAIA.");
        }
        if(code==="CONSENT_OR_BUYER_INVALID")
          throw new Error("Verifique seus dados de pagamento, inclusive CPF com 11 números, e aceite dos termos.");
        if(code==="WALLET_CHARGES_DISABLED")
          throw new Error("A contratação encontra-se temporariamente indisponível no servidor.");
        if(code==="BILLING_MEMBERSHIP_REQUIRED")
          throw new Error("Sua conta comercial precisa ser vinculada antes de contratar. Saia e entre novamente.");
        throw new Error("Não foi possível criar o pagamento. Confira o status do pedido antes de tentar novamente.");
      }
      const payload=await result.json() as {paymentUrl?:unknown;referenceId?:unknown;orderId?:unknown};
      if(oneTime && typeof payload.orderId==="string")setLinkOrderId(payload.orderId);
      if(!oneTime && typeof payload.referenceId==="string")setWalletReferenceId(payload.referenceId);
      const url=trustedPicPayCheckout(payload.paymentUrl,oneTime);
      if(!url)throw new Error("O retorno do pagamento precisa de conferência.");
      setCheckoutUrl(url);
      setNotice(oneTime
        ? "Cobrança avulsa criada. Abra o link PicPay. O pagamento não é renovado automaticamente."
        : "Pedido criado. Abrindo o PicPay; se não abrir, use o link Continuar pagamento.");
      // Electron intercepts trusted PicPay popups and opens the system browser.
      // If the popup is blocked, the explicit link below remains usable.
      try{window.open(url,"_blank","noopener,noreferrer");}catch{}
    } catch(error) {
      // If the provider response was ambiguous, the backend reserved the
      // attempt before contacting PicPay. Recover its reference by READ ONLY
      // before offering reconciliation. Never retry checkout here.
      if(error instanceof Error &&
         error.message.startsWith("O PicPay ainda não confirmou a criação do pedido.")) {
        try {
          const response=await fetch(licensingEndpoint("/v1/wallet/my-subscription"),{
            method:"GET",cache:"no-store",redirect:"error",
            headers:{Authorization:"Bearer "+accessToken}
          });
          if(response.ok) {
            const latest=await response.json() as Subscription;
            const open=latest.transactions?.find(x=>
              ["created","creating","pending","uncertain","needs_review"].includes(x.status));
            if(open?.referenceId)setWalletReferenceId(open.referenceId);
            setSubscription(latest);
            cachedCommerceSession={token:accessToken,receipt:latest};
            updateCommerceSession(accessToken,latest);
          }
        } catch {
          // Network errors do not authorize another payment attempt.
        }
      }
      setNotice(error instanceof Error?error.message:"Falha ao iniciar contratação.");
    } finally {
      setBusy(false);
      setBuyerCpf("");
    }
  }
  async function testWalletConnection() {
    if(!configured||!accessToken||busy||subscription?.oneTimePayments)return;
    setBusy(true);
    setNotice("Verificando a conexão PicPay. Este teste não gera pagamentos.");
    try {
      const result=await fetch(licensingEndpoint("/v1/wallet/connection-test"),{
        method:"GET",cache:"no-store",redirect:"error",
        headers:{Authorization:"Bearer "+accessToken}
      });
      const payload=await result.json().catch(()=>null) as {code?:unknown}|null;
      const code=typeof payload?.code==="string"?payload.code:"";
      const messages:Record<string,string>={
        WALLET_API_READ_CONFIRMED:"Conexão confirmada: o PicPay aceitou OAuth e leitura das consultas do pedido existente. Não comprova pagamento, webhook, licença ou ativação Premium.",
        WALLET_OAUTH_CONFIRMED_NO_ORDER:"Credenciais OAuth aceitas. Ainda não há um pedido deste comprador para testar a permissão de leitura da Carteira.",
        WALLET_OLD_REFERENCE_NOT_VISIBLE:"OAuth aceito, mas o PicPay não localiza a referência antiga nesta integração. O pedido continua em conferência; não faça outra cobrança.",
        WALLET_API_ACCESS_DENIED:"OAuth aceito, mas o PicPay recusou o acesso à API da Carteira (401/403). Confira a habilitação de E-commerce e as credenciais do estabelecimento.",
        WALLET_OAUTH_NOT_CONFIRMED:"O PicPay não confirmou as credenciais OAuth novas. Confira Client ID e Client Secret no Supabase.",
        DIAGNOSTIC_RATE_LIMIT:"Aguarde um minuto antes de repetir o teste de conexão.",
        BILLING_MEMBERSHIP_REQUIRED:"Sua conta comercial não tem permissão para diagnosticar a Carteira.",
        WALLET_API_READ_UNAVAILABLE:"O PicPay não respondeu corretamente à consulta de leitura. Nenhuma cobrança foi gerada.",
        WALLET_DIAGNOSTIC_DB_UNAVAILABLE:"O servidor do GAIA não conseguiu consultar os pedidos. Tente novamente mais tarde.",
        WALLET_REFERENCE_UNSUPPORTED:"Referência antiga incompatível com o teste. Peça ao suporte GAIA para verificar o pedido."
      };
      if(result.status===401) {
        setNotice("Sua sessão comercial expirou. Entre novamente para testar o PicPay.");
      } else {
        setNotice(messages[code]??"Não foi possível confirmar a conexão PicPay. Nenhuma cobrança foi gerada.");
      }
    } catch {
      setNotice("Falha de conexão com o servidor GAIA. Nenhuma cobrança foi gerada.");
    } finally {setBusy(false);}
  }
  async function refreshSubscription(automatic=false) {
    if(!configured || !accessToken || busy)return;
    if(!automatic) { setBusy(true);setNotice(""); }
    try {
      let providerMessage="";
      if(subscription?.oneTimePayments && linkOrderId) {
        const reconcile=await fetch(licensingEndpoint("/v1/paymentlink/reconcile"),{
          method:"POST",cache:"no-store",redirect:"error",
          headers:{"Content-Type":"application/json",Authorization:"Bearer "+accessToken},
          body:JSON.stringify({orderId:linkOrderId})
        });
        if(reconcile.status===401||reconcile.status===403)
          throw new Error("Sua sessão comercial expirou. Entre novamente.");
        if(reconcile.ok){
          const proof=await reconcile.json() as {code?:string};
          providerMessage=proof.code==="PAYMENT_OBSERVED_PENDING_LICENSE"
            ? "Pagamento identificado no PicPay. A liberação da licença ainda está em análise."
            : proof.code==="PAYMENT_OBSERVED_INACTIVATION_REVIEW"
              ? "Pagamento identificado. A equipe precisa conferir o encerramento do link."
              : "Pagamento ainda não confirmado pelo PicPay.";
        } else if(reconcile.status===429)providerMessage="Aguarde um instante antes de verificar novamente.";
        else providerMessage="Não foi possível consultar o PicPay agora. O pagamento não foi repetido.";
      }
      if(!subscription?.oneTimePayments && walletReferenceId){
        const checked=await fetch(licensingEndpoint("/v1/wallet/reconcile"),{
          method:"POST",cache:"no-store",redirect:"error",
          headers:{"Content-Type":"application/json",Authorization:"Bearer "+accessToken},
          body:JSON.stringify({referenceId:walletReferenceId})
        });
        if(checked.status===401||checked.status===403)
          throw new Error("Sua sessão comercial expirou. Entre novamente.");
        if(checked.ok){
          const updated=await checked.json() as {status?:string;code?:string};
          providerMessage=updated.status==="active"
            ? "Pagamento confirmado no PicPay. Seu período de acesso GAIA foi ativado."
            : updated.status==="suspended"
              ? "Pagamento estornado ou contestado. Acesso pago suspenso; contate o suporte."
              : "O PicPay ainda não confirmou este pagamento.";
        } else {
          const failure=await checked.json().catch(()=>null) as {code?:unknown}|null;
          providerMessage=failure?.code==="PROVIDER_AUTHORIZATION_DENIED"
            ? "O PicPay recusou o acesso do GAIA à consulta do pedido (HTTP 403). O suporte GAIA precisa conferir as permissões da Carteira PicPay Ecommerce e as credenciais do servidor. Seu pedido continua em conferência; não inicie outra cobrança."
            : "Consulta do pagamento indisponível. Seu pedido não foi repetido.";
        }
      }
      const response=await fetch(licensingEndpoint("/v1/wallet/my-subscription"),{
        method:"GET",cache:"no-store",redirect:"error",
        headers:{Authorization:"Bearer "+accessToken}
      });
      if(response.status===401 || response.status===403) {
        cachedCommerceSession=undefined;
        clearCommerceSession();
        setAccessToken("");setSubscription(null);
        throw new Error("Sua sessão comercial expirou. Entre novamente.");
      }
      if(!response.ok)throw new Error("Serviço de licenciamento temporariamente indisponível.");
      const next=await response.json() as Subscription;
      setSubscription(next);
      cachedCommerceSession={token:accessToken,receipt:next};
      updateCommerceSession(accessToken,next);
      if(!next.oneTimePayments&&next.transactions?.some(x=>x.status==="pending"))
        await recoverPendingWalletCheckout(accessToken);
      else if(!next.oneTimePayments)
        setCheckoutUrl("");
      // A previously uncertain order may be discovered by a status refresh
      // even when the checkout response contained no reference. Next refresh
      // can reconcile that order, without ever creating a new payment.
      if(!next.oneTimePayments && !walletReferenceId) {
        const existing=next.transactions?.find(x=>
          ["created","creating","pending","uncertain","needs_review"].includes(x.status));
        if(existing?.referenceId)setWalletReferenceId(existing.referenceId);
      }
      // Background checks never flood the customer with "still pending"
      // notices. Report only a newly confirmed or suspended paid state.
      if(!automatic || (next.status!==subscription?.status &&
          (next.status==="active" || next.status==="suspended"))) {
        setNotice(providerMessage || (next.status==="active"
          ? "Acesso premium confirmado pelo servidor GAIA."
          : "Modo Free disponível. Nenhum plano pago confirmado."));
      }
    } catch(error) {
      if(!automatic) setNotice(error instanceof Error?error.message:"Falha ao consultar assinatura.");
    } finally {if(!automatic)setBusy(false);}
  }
  const latestRefresh=useRef(refreshSubscription);
  latestRefresh.current=refreshSubscription;
  const pendingSyncWindow=useRef({order:"",startedAt:0});
  // Checks only known orders from this buyer, for at most 15 minutes.
  // It is a read/reconcile loop: it NEVER invokes the checkout endpoint.
  useEffect(()=>{
    const pendingOrder=(checkoutUrl.length>0 ||
      subscription?.transactions?.some(x=>x.status==="pending" ||
        x.status==="uncertain" || x.status==="needs_review")) &&
      Boolean(walletReferenceId || linkOrderId);
    if(!configured || !accessToken || !pendingOrder || busy ||
       subscription?.status==="active")return;
    const order=walletReferenceId || linkOrderId;
    if(pendingSyncWindow.current.order!==order)
      pendingSyncWindow.current={order,startedAt:Date.now()};
    if(Date.now()-pendingSyncWindow.current.startedAt>=15*60_000)return;
    let inFlight=false;
    const timer=window.setInterval(()=>{
      if(inFlight || document.visibilityState==="hidden" ||
         Date.now()-pendingSyncWindow.current.startedAt>15*60_000)return;
      inFlight=true;
      void latestRefresh.current(true).finally(()=>{inFlight=false;});
    },30_000);
    return ()=>window.clearInterval(timer);
  },[configured,accessToken,checkoutUrl,walletReferenceId,linkOrderId,
     subscription?.status,subscription?.transactions,busy]);
  function signOut() {
    oneTimeAttemptKey.current="";setAcceptedOneTime(false);setLinkOrderId("");setWalletReferenceId("");
    cachedCommerceSession=undefined;
    clearCommerceSession();
    setAccessToken("");setSubscription(null);setPassword("");setCheckoutUrl("");setBuyerCpf("");setNotice("Sessão comercial encerrada neste aplicativo.");
  }
  return (
    <section id="gaia-commerce-account" className="card" aria-label={t("Conta de assinatura GAIA")}>
      <h3>{t("Conta de assinatura GAIA")}</h3>
      {!configured ? (
        <p className="notice" role="status">
          {t("O cadastro e a gestão de assinaturas ainda não estão configurados nesta instalação. O acesso local do GAIA continua disponível.")}
        </p>
      ) : subscription && accessToken ? (
        <>
          <dl className="detail-grid">
            <div><dt>{t("Plano")}</dt><dd>{activeCommerceTier().toUpperCase()}</dd></div>
            <div><dt>{t("Situação")}</dt><dd>{activeCommerceTier()!=="free"?"Ativo":"Gratuito"}</dd></div>
            <div><dt>{t("Dispositivos permitidos")}</dt><dd>{subscription.deviceLimit}</dd></div>
            <div><dt>{t("Computador vinculado")}</dt><dd>{subscription.deviceLinked?t("Sim"):t("Não")}</dd></div>
            <div><dt>{t("Validade")}</dt><dd>{subscription.expiresAt?new Date(subscription.expiresAt).toLocaleDateString("pt-BR"):"—"}</dd></div>
          </dl>
          {checkoutEnabled && subscription.paymentsEnabled && (
            <form onSubmit={e=>void startCheckout(e)}>
              <fieldset disabled={busy}>
                <label>{t("Plano")}
                  <select value={selectedPlan} onChange={e=>{
                    setSelectedPlan(e.target.value as "starter"|"pro"|"studio");
                    oneTimeAttemptKey.current="";setAcceptedOneTime(false);
                  }}>
                    <option value="starter">Starter · R$ 39,90</option>
                    <option value="pro">Pro · R$ 79,90</option>
                    <option value="studio">Studio · R$ 159,90</option>
                  </select>
                </label>
                {!subscription.oneTimePayments && (
                  <>
                    <label>{t("Nome")}
                      <input required maxLength={80} value={buyerFirstName} onChange={e=>setBuyerFirstName(e.target.value)}/>
                    </label>
                    <label>{t("Sobrenome")}
                      <input required maxLength={80} value={buyerLastName} onChange={e=>setBuyerLastName(e.target.value)}/>
                    </label>
                    <label>{t("CPF para pagamento")}
                      <input required inputMode="numeric" pattern="[0-9]{11}" maxLength={11}
                        autoComplete="off" value={buyerCpf} onChange={e=>setBuyerCpf(e.target.value)}/>
                    </label>
                  </>
                )}
                <p className="muted">
                  {subscription.oneTimePayments
                    ? "Pagamento avulso pelo PicPay. Não há renovação ou débito mensal automático."
                    : t("A assinatura autoriza 1 computador. O pagamento é processado fora do GAIA, pelo PicPay.")}
                </p>
                <label>
                  <input type="checkbox" required checked={acceptedPolicies}
                    onChange={e=>setAcceptedPolicies(e.target.checked)}/>
                  Li e aceito os <a href={legalDocumentsUrl} target="_blank" rel="noopener noreferrer">
                    Termos de Uso e a Política de Privacidade
                  </a> aplicáveis à contratação.
                </label>
                {subscription.oneTimePayments && (
                  <label>
                    <input type="checkbox" required checked={acceptedOneTime}
                      onChange={e=>setAcceptedOneTime(e.target.checked)}/>
                    Confirmo que quero gerar um link de pagamento avulso do plano
                    selecionado, pelo valor exibido. Isso não autoriza cobranças automáticas.
                  </label>
                )}
                {openWalletOrder && (
                  <p className="notice" role="status">
                    Pedido {openWalletOrder.status==="pending"?"pendente de pagamento ou confirmação":"em conferência"}.
                    Não gere uma segunda cobrança. Use Atualizar status da assinatura.
                  </p>
                )}
                <button type="submit"
                  disabled={!acceptedPolicies || walletNeedsReview || (subscription.oneTimePayments===true && !acceptedOneTime)}>
                  {subscription.oneTimePayments?"Gerar link de pagamento PicPay":t("Prosseguir para o PicPay")}
                </button>
              </fieldset>
            </form>
          )}
          {openWalletOrder?.status==="pending" && !checkoutUrl &&
            !subscription.oneTimePayments && (
              <button type="button" className="secondary" disabled={busy}
                onClick={()=>void recoverPendingWalletCheckout(accessToken,true)}>
                Recuperar link do pagamento existente
              </button>
          )}
          {checkoutUrl && (
            <p className="notice">
              <a href={checkoutUrl} target="_blank" rel="noopener noreferrer">
                {openWalletOrder
                  ? "Continuar pagamento seguro no PicPay (pedido existente)"
                  : t("Abrir pagamento seguro no PicPay")}
              </a>
            </p>
          )}
          <button type="button" className="secondary" disabled={busy} onClick={()=>void refreshSubscription()}>
            {t("Atualizar status da assinatura")}
          </button>
          {!subscription.oneTimePayments && (
            <button type="button" className="secondary" disabled={busy}
              onClick={()=>void testWalletConnection()}>
              Testar conexão PicPay (sem cobrança)
            </button>
          )}
          <button type="button" className="secondary" onClick={signOut}>{t("Desconectar conta comercial")}</button>
          {!subscription.paymentsEnabled && <p className="muted">{t("Contratação paga ainda não disponível.")}</p>}
          <p className="muted">O modo Free continua funcionando sem pagamento. Os recursos premium exigem confirmação de acesso ativo pelo servidor, que pode ser consultada em Atualizar status da assinatura.</p>
        </>
      ) : (
        <>
          <p className="muted">{t("A conta de assinatura é separada do login local do GAIA. Não altera suas campanhas nem os dados salvos no computador.")}</p>
          {mode==="login" && <p className="muted">Primeiro acesso à assinatura? Clique em <strong>Criar conta</strong> abaixo, use seu e-mail e confirme o cadastro antes de entrar. O modo Free não exige pagamento.</p>}
          <form onSubmit={e=>void submit(e)}>
            <fieldset disabled={busy}>
              <label>{t("E-mail")}
                <input type="email" required autoComplete="email" maxLength={254}
                  value={email} onChange={e=>setEmail(e.target.value)}/>
              </label>
              {mode==="reset" && <label>{t("Código de recuperação")}
                <input type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,8}"
                  required maxLength={8} value={recoveryCode} onChange={e=>setRecoveryCode(e.target.value)}/>
              </label>}
              {mode!=="recover" && <label>{t("Senha")}
                <input type="password" required autoComplete={mode==="signup"?"new-password":"current-password"}
                  minLength={mode==="signup"||mode==="reset"?12:1} value={password} onChange={e=>setPassword(e.target.value)}/>
              </label>}
              <button type="submit">{mode==="login"?t("Entrar na assinatura"):mode==="signup"?t("Criar conta comercial"):mode==="reset"?t("Atualizar senha"):t("Recuperar acesso")}</button>
            </fieldset>
          </form>
          <div className="actions">
            <button type="button" className="quiet" onClick={()=>{setMode(mode==="signup"?"login":"signup");setNotice("");}}>
              {mode==="signup"?t("Já tenho conta"):t("Criar conta")}
            </button>
            <button type="button" className="quiet" onClick={()=>{setMode(mode==="recover"||mode==="reset"?"login":"recover");setNotice("");}}>
              {mode==="recover"||mode==="reset"?t("Voltar ao login"):t("Esqueci minha senha")}
            </button>
          </div>
        </>
      )}
      {notice && <p className="notice" role="status">{notice}</p>}
    </section>
  );
}
