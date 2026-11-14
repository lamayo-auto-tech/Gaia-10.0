import { useId, useState } from "react";
import { setLanguage, t, useLanguage } from "../i18n";
export default function LanguageSelector() {
  const language = useLanguage(),
    id = useId();
  const [failed, setFailed] = useState(false);
  return (
    <div className="language-selector">
      <label htmlFor={id}>{t("Idioma da interface")}</label>
      <select
        id={id}
        value={language}
        onChange={event => {
          void setLanguage(event.target.value).then(saved => setFailed(!saved));
        }}
      >
        <option value="pt-BR" lang="pt-BR">
          Português
        </option>
        <option value="en" lang="en">
          English
        </option>
        <option value="es" lang="es">
          Español
        </option>
      </select>
      {failed && (
        <small role="status">
          {t(
            "O idioma foi aplicado nesta sessão, mas não foi possível salvar a preferência."
          )}
        </small>
      )}
    </div>
  );
}
