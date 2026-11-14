import { t, getLocale } from "../i18n";
import { userMessage } from "../api/messages";
import { useEffect, useState } from "react";
import { api, currentAccess, ApiError, type Schemas } from "../api/product";
import { Field, Feedback, useAction, data, value } from "./ui";
export default function Recovery({
  workspace,
}: {
  workspace: Schemas["Workspace"];
}) {
  const action = useAction(),
    [restart, setRestart] = useState(false),
    [copies, setCopies] = useState<Schemas["AutomaticBackupList"]>(),
    [automatic, setAutomatic] = useState<string>(),
    [allowed, setAllowed] = useState(true);
  const base = "/workspaces/" + workspace.id + "/recovery";
  useEffect(() => {
    void action.run(async () => {
      try {
        setCopies(await api<"AutomaticBackupList">(base + "/automatic"));
      } catch (e) {
        if (e instanceof ApiError && e.code === "PERMISSION_MISSING") {
          setAllowed(false);
          return;
        }
        throw e;
      }
    });
  }, [base]);
  async function authorize(password: string, operation: "export" | "restore") {
    return api<"RecoveryGrant">(base + "/authorize", "POST", {
      password,
      operation,
    });
  }
  async function check(response: Response) {
    if (response.ok) return;
    const body = await response.json().catch(() => ({}));
    throw new ApiError(userMessage(body.code), body.code ?? "BACKUP_INVALID");
  }
  if (restart)
    return (
      <div className="notice" role="alert">
        <h2>{t("Restauração validada")}</h2>
        <p>
          {t(
            "Feche e abra o GAIA para usar os dados restaurados. Entre com a conta e a senha existentes na cópia. A parada de segurança está ativa e as sessões anteriores foram encerradas."
          )}
        </p>
        <p>
          {t(
            "O banco anterior foi preservado neste computador. Campanhas que já estavam ativas na plataforma podem continuar gerando gasto: confira suas contas antes de reativar ações no GAIA."
          )}
        </p>
      </div>
    );
  if (!allowed)
    return (
      <article className="card">
        <h2>{t("Cópias da instalação")}</h2>
        <p>
          {t(
            "A exportação e restauração completas estão disponíveis para o proprietário desta instalação do GAIA."
          )}
        </p>
      </article>
    );
  return (
    <article className="card">
      <h2>{t("Cópia e recuperação dos dados")}</h2>
      <p>
        {t(
          "Exporte uma cópia portátil criptografada de toda a instalação, incluindo campanhas, imagens, equipe e credenciais. Guarde o arquivo fora deste computador e proteja a senha: ela será necessária para recuperar a cópia."
        )}
      </p>
      <Feedback action={action} />
      <h3>{t("Cópias automáticas deste computador")}</h3>
      <p className="muted">
        {t(
          "Com o GAIA aberto, uma cópia criptografada é criada a cada 24 horas e validada em outro banco. São mantidas as últimas sete cópias. Elas dependem das chaves desta instalação; exporte uma cópia portátil para se proteger de perda do computador."
        )}
      </p>
      {copies?.items.length ? (
        <ul className="clean">
          {copies.items.map(c => (
            <li className="member" key={c.id}>
              <strong>
                {new Date(c.createdAt).toLocaleString(getLocale())}
              </strong>
              <small>
                {(c.bytes / 1024 / 1024).toFixed(1)}{" "}
                {t(" MB · Restauração verificada")}
              </small>
              <button className="quiet" onClick={() => setAutomatic(c.id)}>
                {t("Restaurar esta cópia")}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">
          {t(
            "A primeira cópia será criada após o início do aplicativo. Mantenha o GAIA aberto e atualize a lista."
          )}
        </p>
      )}
      <button
        className="quiet"
        disabled={action.busy}
        onClick={() =>
          void action.run(async () =>
            setCopies(await api<"AutomaticBackupList">(base + "/automatic"))
          )
        }
      >
        {t("Atualizar cópias")}
      </button>
      {automatic && (
        <form
          onSubmit={e => {
            const f = data(e);
            void action.run(async () => {
              const grant = await authorize(value(f, "password"), "restore");
              await api<"RecoveryResult">(
                base +
                  "/automatic/" +
                  encodeURIComponent(automatic) +
                  "/restore",
                "POST",
                { grant: grant.grant }
              );
              setRestart(true);
            });
          }}
        >
          <p className="notice">
            {t(
              "Após reiniciar, esta instalação usará os dados da cópia selecionada. Os dados atuais e recursos nas plataformas externas serão preservados."
            )}
          </p>
          <Field
            label={t("Confirme sua senha para restaurar a cópia automática")}
          >
            <input
              type="password"
              autoComplete="current-password"
              name="password"
              required
              maxLength={128}
            />
          </Field>
          <label className="check">
            <input type="checkbox" required />
            {t("Compreendo que os dados passarão a refletir a data da cópia.")}
          </label>
          <button disabled={action.busy}>
            {t("Confirmar restauração da cópia")}
          </button>
          <button
            className="quiet"
            type="button"
            onClick={() => setAutomatic(undefined)}
          >
            {t("Cancelar")}
          </button>
        </form>
      )}
      <form
        onSubmit={e => {
          const f = data(e);
          void action.run(async () => {
            const passphrase = value(f, "passphrase");
            if (passphrase !== value(f, "confirm"))
              throw new ApiError(
                "Repita a mesma senha da cópia.",
                "INVALID_INPUT"
              );
            const grant = await authorize(value(f, "password"), "export"),
              r = await fetch("/api/v1" + base + "/export", {
                method: "POST",
                headers: {
                  Authorization: "Bearer " + (await currentAccess()),
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({ grant: grant.grant, passphrase }),
              });
            await check(r);
            const url = URL.createObjectURL(await r.blob()),
              a = document.createElement("a");
            a.href = url;
            a.download =
              "gaia-portatil-" +
              new Date().toISOString().slice(0, 10) +
              ".gaia";
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 5000);
          }, "Cópia criada. Guarde o arquivo e a senha em locais seguros.");
        }}
      >
        <fieldset disabled={action.busy}>
          <h3>{t("Exportar cópia portátil")}</h3>
          <Field label={t("Sua senha de acesso ao GAIA")}>
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
              maxLength={128}
            />
          </Field>
          <div className="two">
            <Field
              label={t("Nova senha para proteger a cópia")}
              hint={t(
                "Pelo menos 16 caracteres. A senha não será salva pelo GAIA."
              )}
            >
              <input
                type="password"
                name="passphrase"
                required
                minLength={16}
                maxLength={256}
                autoComplete="new-password"
              />
            </Field>
            <Field label={t("Repita a senha da cópia")}>
              <input
                type="password"
                name="confirm"
                required
                minLength={16}
                maxLength={256}
                autoComplete="new-password"
              />
            </Field>
          </div>
          <button disabled={action.busy}>
            {t("Exportar cópia criptografada")}
          </button>
        </fieldset>
      </form>
      <details>
        <summary>{t("Restaurar uma cópia portátil")}</summary>
        <p className="notice">
          {t(
            "A cópia precisa ter sido exportada por esta versão do GAIA. Os dados serão validados em um banco separado e passarão a ser usados ao reiniciar. Os dados atuais permanecerão preservados para recuperação técnica. As campanhas nas plataformas externas não são revertidas pela restauração."
          )}
        </p>
        <form
          onSubmit={e => {
            const f = data(e);
            void action.run(async () => {
              const file = f.get("backup");
              if (
                !(file instanceof File) ||
                file.size > 128 * 1024 * 1024 + 128
              )
                throw new ApiError(
                  "Selecione uma cópia GAIA de até 128 MB.",
                  "BACKUP_INVALID"
                );
              const grant = await authorize(value(f, "password"), "restore"),
                bytes = new TextEncoder().encode(value(f, "passphrase"));
              const encoded = btoa(
                Array.from(bytes, b => String.fromCharCode(b)).join("")
              )
                .replaceAll("+", "-")
                .replaceAll("/", "_")
                .replace(/=+$/, "");
              const r = await fetch("/api/v1" + base + "/restore", {
                method: "POST",
                headers: {
                  Authorization: "Bearer " + (await currentAccess()),
                  "Content-Type": "application/octet-stream",
                  "X-Recovery-Grant": grant.grant,
                  "X-Backup-Passphrase": encoded,
                },
                body: file,
              });
              await check(r);
              setRestart(true);
            });
          }}
        >
          <fieldset disabled={action.busy}>
            <Field label={t("Arquivo da cópia portátil")}>
              <input type="file" name="backup" accept=".gaia" required />
            </Field>
            <Field label={t("Senha que protege a cópia")}>
              <input
                type="password"
                required
                name="passphrase"
                minLength={16}
                maxLength={256}
                autoComplete="off"
              />
            </Field>
            <Field label={t("Sua senha de acesso atual ao GAIA")}>
              <input
                type="password"
                name="password"
                autoComplete="current-password"
                required
                maxLength={128}
              />
            </Field>
            <label className="check">
              <input type="checkbox" required />{" "}
              {t(
                " Compreendo que, após reiniciar, o GAIA usará os dados desta cópia e exigirá o acesso que existia nela."
              )}
            </label>
            <button className="secondary" disabled={action.busy}>
              {t("Validar e restaurar")}
            </button>
          </fieldset>
        </form>
      </details>
    </article>
  );
}
