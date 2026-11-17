import { t } from "../i18n";

/** Informational only; PicPay payment entry is the verified commerce form. */
export default function PicPayPixInfo() {
  return (
    <article className="card" aria-labelledby="picpay-pix-title">
      <p className="eyebrow">PAGAMENTO SEGURO · PICPAY WALLET</p>
      <h2 id="picpay-pix-title">{t("Como contratar um plano GAIA")}</h2>
      <p>O Free permanece disponível sem pagamento. Para desbloquear
        Starter, Pro ou Studio, entre na sua conta comercial acima,
        escolha o plano e confirme os termos e o valor.</p>
      <p>O pagamento é aberto no ambiente externo do PicPay.
        O GAIA não guarda sua senha do PicPay nem os dados do cartão.</p>
      <p>Depois de pagar, selecione <strong>Atualizar status da assinatura</strong>.
        O GAIA consulta a confirmação junto ao PicPay e o período de acesso
        registrado no servidor.</p>
      <p className="muted">Os planos Wallet são pré-pagos por 30 dias.
        Eles não geram nova cobrança automaticamente. Nunca pague
        novamente se o primeiro pedido ainda estiver pendente ou em conferência.</p>
      <p>Se o pagamento já foi realizado e o acesso não apareceu,
        <a href="https://wa.me/5521975867586" target="_blank"
          rel="noopener noreferrer"> entre em contato com o suporte GAIA</a>.
      </p>
    </article>
  );
}
