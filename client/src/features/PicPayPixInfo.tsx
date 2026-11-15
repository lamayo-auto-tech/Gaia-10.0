import { t } from "../i18n";

/**
 * Informational only. PicPay checkout and production entitlement activation
 * remain disabled until secure server-side credentials and sandbox testing.
 */
export default function PicPayPixInfo() {
  return (
    <article className="card" aria-labelledby="picpay-pix-title">
      <p className="eyebrow">{t("PIX DIRETO · PICPAY")}</p>
      <h2 id="picpay-pix-title">{t("Pagar por Pix no PicPay")}</h2>
      <p>
        {t(
          "A integração Pix está em preparação. O GAIA ainda não gera cobranças PicPay nem libera assinatura por Pix."
        )}
      </p>
      <p>
        {t(
          "O Pix deve ser gerado por cobrança individual com identificador único. A confirmação será consultada na API do PicPay antes de qualquer liberação de acesso."
        )}
      </p>
      <p>
        {t(
          "Configure sua chave CPF/CNPJ diretamente no aplicativo PicPay. Não informe o documento, senhas nem tokens nesta tela."
        )}
      </p>
      <p>
        <a
          href="https://developers-business.picpay.com/pix/docs/sandbox/credentials"
          target="_blank"
          rel="noopener noreferrer"
        >
          {t("Como obter credenciais de testes no PicPay ↗")}
        </a>
      </p>
      <p className="notice" role="status">
        {t(
          "Pix indisponível para cobrança real. O cartão segue administrado pela Stripe no ambiente web configurado."
        )}
      </p>
    </article>
  );
}
