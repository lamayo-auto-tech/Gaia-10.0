import { useState, type FormEvent } from "react";
import { t } from "../i18n";

type Mode = "login" | "signup" | "recover";
type Subscription = {
  plan: string;
  status: string;
  expiresAt: string | null;
  deviceLinked: boolean;
  deviceLimit: number;
  paymentsEnabled: boolean;
  transactions: Array<{referenceId:string;plan:string;status:string;expiresAt:string|null}>;
};

/**
 * Separate Supabase Auth for GAIA commercial subscriptions, preserving the
 * existing GAIA LOCAL account. No passwords or access tokens in localStorage.
 * All URLs/keys below are NON-SECRET build time configuration. Do not ship
 * service_role or payment provider credentials with the Windows executable.
 */
export default function CommerceAccount() {
  const authOrigin = (import.meta.env.VITE_GAIA_COMMERCE_AUTH_URL ?? "").trim();
  const publicKey = (import.meta.env.VITE_GAIA_COMMERCE_PUBLIC_KEY ?? "").trim();
  const apiOrigin = (import.meta.env.VITE_GAIA_LICENSING_API_URL ?? "").trim();
  const configured = import.meta.env.VITE_GAIA_COMMERCE_ENABLED === "true" &&\n    /^https:\/\//.test(authOrigin) &&
    /^https:\/\//.test(apiOrigin) && publicKey.length > 10;
  const [mode,setMode]=useState<Mode>("login");
  const [email,setEmail]=useState("");
  const [password,setPassword]=useState("");
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState("");
  const [accessToken,setAccessToken]=useState("");
  const [subscription,setSubscription]=useState<Subscription|null>(null);

  async function accountRequest(path:string,body:object) {
    const res=await fetch(new URL(path,authOrigin),{
      method:"POST",cache:"no-store",redirect:"error",
      headers:{"Content-Type":"application/json",apikey:publicKey},
      body:JSON.stringify(body)
    });
    if(!res.ok)throw new Error("Não foi possível confirmar a solicitação. Confira os dados e tente novamente.");
    return res.json() as Promise<Record<string,unknown>>;
  }
  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if(!configured||busy)return;
    setBusy(true);setNotice("");
    try {
      if(mode==="signup") {
        if(password.length<12)throw new Error("Use uma senha de pelo menos 12 caracteres.");
        await accountRequest("/auth/v1/signup",{email,password});
        setNotice("Confira seu e-mail e confirme seu cadastro antes de entrar.");
        setMode("login");
      } else if(mode==="recover") {
        await accountRequest("/auth/v1/recover",{email});
        setNotice("Se o e-mail estiver cadastrado, você receberá instruções de recuperação.");
        setMode("login");
      } else {
        const response=await accountRequest("/auth/v1/token?grant_type=password",{email,password});
        const token=response.access_token;
        if(typeof token!=="string"||token.length<40)throw new Error("Sessão não confirmada.");
        // Validate commercial ownership on the private GAIA backend.
        const result=await fetch(new URL("/v1/wallet/my-subscription",apiOrigin),{
          headers:{Authorization:"Bearer "+token},cache:"no-store"
        });
        if(!result.ok) {
          setNotice("Login realizado, mas a conta ainda não está vinculada a uma assinatura GAIA.");
          return;
        }
        const data=await result.json() as Subscription;
        setAccessToken(token);setSubscription(data);
        setNotice("Conta comercial conectada.");
      }
    } catch(err) {
      setNotice(err instanceof Error?err.message:"Não foi possível concluir a operação.");
    } finally {
      setPassword("");
      setBusy(false);
    }
  }
  function signOut() {
    setAccessToken("");setSubscription(null);setPassword("");setNotice("Sessão comercial encerrada neste aplicativo.");
  }
  return (
    <section className="card" aria-label={t("Conta de assinatura GAIA")}>
      <h3>{t("Conta de assinatura GAIA")}</h3>
      {!configured ? (
        <p className="notice" role="status">
          {t("O cadastro e a gestão de assinaturas ainda não estão configurados nesta instalação. O acesso local do GAIA continua disponível.")}
        </p>
      ) : subscription && accessToken ? (
        <>
          <dl className="detail-grid">
            <div><dt>{t("Plano")}</dt><dd>{subscription.plan.toUpperCase()}</dd></div>
            <div><dt>{t("Situação")}</dt><dd>{subscription.status}</dd></div>
            <div><dt>{t("Dispositivos permitidos")}</dt><dd>{subscription.deviceLimit}</dd></div>
            <div><dt>{t("Computador vinculado")}</dt><dd>{subscription.deviceLinked?t("Sim"):t("Não")}</dd></div>
            <div><dt>{t("Validade")}</dt><dd>{subscription.expiresAt?new Date(subscription.expiresAt).toLocaleDateString("pt-BR"):"—"}</dd></div>
          </dl>
          <button type="button" className="secondary" onClick={signOut}>{t("Desconectar conta comercial")}</button>
          {!subscription.paymentsEnabled && <p className="muted">{t("Contratação paga ainda não disponível.")}</p>}
        </>
      ) : (
        <>
          <p className="muted">{t("A conta de assinatura é separada do login local do GAIA. Não altera suas campanhas nem os dados salvos no computador.")}</p>
          <form onSubmit={e=>void submit(e)}>
            <fieldset disabled={busy}>
              <label>{t("E-mail")}
                <input type="email" required autoComplete="email" maxLength={254}
                  value={email} onChange={e=>setEmail(e.target.value)}/>
              </label>
              {mode!=="recover" && <label>{t("Senha")}
                <input type="password" required autoComplete={mode==="signup"?"new-password":"current-password"}
                  minLength={mode==="signup"?12:1} value={password} onChange={e=>setPassword(e.target.value)}/>
              </label>}
              <button type="submit">{mode==="login"?t("Entrar na assinatura"):mode==="signup"?t("Criar conta comercial"):t("Recuperar acesso")}</button>
            </fieldset>
          </form>
          <div className="actions">
            <button type="button" className="quiet" onClick={()=>{setMode(mode==="signup"?"login":"signup");setNotice("");}}>
              {mode==="signup"?t("Já tenho conta"):t("Criar conta")}
            </button>
            <button type="button" className="quiet" onClick={()=>{setMode(mode==="recover"?"login":"recover");setNotice("");}}>
              {mode==="recover"?t("Voltar ao login"):t("Esqueci minha senha")}
            </button>
          </div>
        </>
      )}
      {notice && <p className="notice" role="status">{notice}</p>}
    </section>
  );
}
