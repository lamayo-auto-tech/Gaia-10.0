import { t } from "../i18n";
import { useEffect, useId, useRef, useState } from "react";
import type { Schemas } from "../api/product";
import { Field } from "./ui";
type Resource = Schemas["NativeResourceList"]["items"][number];
type Kind =
  | "text"
  | "integer"
  | "decimal"
  | "minor"
  | "micros"
  | "datetime"
  | "unix"
  | "date"
  | "list"
  | "choice"
  | "json";
type Definition = {
  key: string;
  label: string;
  kind?: Kind;
  choices?: [string, string][];
  resource?: string;
  hint?: string;
};
const field = (
  key: string,
  label: string,
  kind: Kind = "text",
  extra: Partial<Definition> = {}
): Definition => ({ key, label, kind, ...extra });
const dates = [
  field("startTime", "Início (horário deste computador)", "datetime"),
  field("endTime", "Fim (horário deste computador)", "datetime"),
];
const choice = (key: string, label: string, values: [string, string][]) =>
  field(key, label, "choice", { choices: values });
const definitions: Record<string, Definition[]> = {
  spotify_ads: [
    field("adSetName", "Nome do conjunto"),
    field("adName", "Nome do anúncio"),
    field("advertiserName", "Nome do anunciante"),
    field("tagline", "Mensagem complementar"),
    field("audioAssetId", "Áudio da conta", "text", { resource: "AUDIO" }),
    field("companionAssetId", "Imagem complementar da conta", "text", {
      resource: "IMAGE",
    }),
    field("logoAssetId", "Logo da conta", "text", { resource: "IMAGE" }),
    field("countryCode", "País de destino (código de duas letras)"),
    field("minAge", "Idade mínima", "integer"),
    field("maxAge", "Idade máxima", "integer"),
    field("dailyBudgetMicros", "Orçamento diário na moeda da conta", "micros"),
    field("bidMicros", "Lance por mil impressões na moeda da conta", "micros"),
    ...dates,
    choice("language", "Idioma do anúncio", [
      ["PORTUGUESE", "Português do Brasil"],
      ["PORTUGUESE_PORTUGAL", "Português de Portugal"],
      ["ENGLISH", "Inglês"],
      ["SPANISH", "Espanhol"],
      ["FRENCH", "Francês"],
      ["GERMAN", "Alemão"],
      ["ITALIAN", "Italiano"],
    ]),
    field("landingUrl", "Página de destino (HTTPS)"),
  ],
  snapchat_ads: [
    field("adSquadName", "Nome do conjunto"),
    field("adName", "Nome do anúncio"),
    field("creativeId", "Criativo WEB_VIEW da conta", "text", {
      resource: "CREATIVE",
    }),
    field("countryCode", "País de destino (duas letras minúsculas)", "text", {
      resource: "LOCATION",
    }),
    field("minAge", "Idade mínima", "integer"),
    field("dailyBudgetMicros", "Orçamento diário na moeda da conta", "micros"),
    field("bidMicros", "Lance máximo na moeda da conta", "micros"),
    ...dates,
  ],
  linkedin_ads: [
    field("campaignGroupName", "Nome do grupo de campanhas"),
    field("organizationUrn", "Identificador da organização"),
    field("postUrn", "Post público da organização", "text", {
      resource: "POST",
    }),
    field("locationUrn", "Localidade do público", "text", {
      resource: "LOCATION",
    }),
    field("localeCountry", "País do idioma (duas letras)"),
    field("localeLanguage", "Idioma do público (duas letras minúsculas)"),
    field("dailyBudgetMinor", "Orçamento diário na moeda da conta", "minor", {
      hint: "A reserva de segurança cobre 150% do valor diário, conforme a regra de entrega do LinkedIn.",
    }),
    field("bidMinor", "Lance por clique na moeda da conta", "minor"),
    ...dates,
  ],
  tiktok_ads: [
    field("groupName", "Nome do grupo"),
    field("adName", "Nome do anúncio"),
    field("dailyBudgetMinor", "Orçamento diário na moeda da conta", "minor", {
      hint: "Este formato aceita USD ou BRL, com orçamento diário mínimo de 50.",
    }),
    field("bidMinor", "Lance por clique na moeda da conta", "minor"),
    field("videoId", "Vídeo da conta", "text", { resource: "VIDEO" }),
    field("imageId", "Capa do vídeo da conta", "text", { resource: "IMAGE" }),
    field("identityId", "Identidade da conta", "text", {
      resource: "IDENTITY",
    }),
    field(
      "locationIds",
      "Localidades do público (IDs separados por vírgula)",
      "list",
      { resource: "LOCATION" }
    ),
    field("ageGroups", "Faixas etárias", "list", {
      hint: "Separe por vírgula: AGE_18_24, AGE_25_34, AGE_35_44, AGE_45_54, AGE_55_100. Este formato atende somente maiores de 18 anos.",
    }),
    field("timeZone", "Fuso da conta verificada"),
    ...dates,
    field("adText", "Texto do anúncio"),
    field("landingPageUrl", "Página de destino (HTTPS)"),
    field("specialIndustries", "Categorias especiais declaradas", "list", {
      hint: "Informe HOUSING, CREDIT ou EMPLOYMENT quando aplicável. Digite NENHUMA para declarar que nenhuma delas se aplica.",
    }),
  ],
  pinterest_ads: [
    field("groupName", "Nome do grupo"),
    field("adName", "Nome do anúncio"),
    field("pinId", "Pin da conta", "text", { resource: "PIN" }),
    field(
      "locationCodes",
      "Países de destino (códigos separados por vírgula)",
      "list"
    ),
    field("dailyBudgetMicros", "Orçamento diário na moeda da conta", "micros"),
    field("bidMicros", "Lance por clique na moeda da conta", "micros"),
    field("startTime", "Início (horário deste computador)", "unix"),
    field("endTime", "Fim (horário deste computador)", "unix"),
  ],
  microsoft_ads: [
    field("customerId", "Identificador do cliente Microsoft"),
    field("timeZone", "Fuso nativo da conta Microsoft"),
    field("dailyBudgetMinor", "Orçamento diário na moeda da conta", "minor"),
    field("adGroupName", "Nome do grupo"),
    field("bidMinor", "Lance por clique na moeda da conta", "minor"),
    field("language", "Idioma nativo Microsoft"),
    choice("network", "Rede", [["OwnedAndOperatedOnly", "Rede da Microsoft"]]),
    field("startDate", "Data de início", "date"),
    field("endDate", "Data de fim", "date"),
    field("headlines", "Títulos, um por linha", "list"),
    field("descriptions", "Descrições, uma por linha", "list"),
    field("finalUrl", "Página de destino"),
    field("keywords", "Palavras-chave e correspondência", "json", {
      hint: "Lista de objetos com text e matchType (Exact, Phrase ou Broad).",
    }),
    field(
      "locationIds",
      "Localidades do público (IDs separados por vírgula)",
      "list"
    ),
  ],
  amazon_ads: [
    choice("region", "Região", [
      ["na", "América do Norte"],
      ["eu", "Europa"],
      ["fe", "Ásia e Pacífico"],
    ]),
    field("startDate", "Data de início", "date"),
    field("dailyBudget", "Orçamento diário na moeda da conta", "decimal"),
    field("adGroupName", "Nome do grupo"),
    field("defaultBid", "Lance padrão na moeda da conta", "decimal"),
    field("product", "Produto selecionado", "json", {
      hint: "Objeto com sourceAdId, asin e sku quando aplicável. Use um produto real listado no perfil.",
    }),
    field("keywords", "Palavras-chave, correspondência e lance", "json", {
      hint: "Lista de objetos com text, matchType (EXACT, PHRASE ou BROAD) e bid decimal em texto.",
    }),
  ],
};
function parse(s: string): Record<string, unknown> | undefined {
  if (!s.trim()) return {};
  try {
    const r = JSON.parse(s);
    return r && typeof r === "object" && !Array.isArray(r) ? r : undefined;
  } catch {
    return undefined;
  }
}
function display(value: unknown, f: Definition, currency: string): string {
  if (value === undefined || value === null) return "";
  if (f.kind === "minor" || f.kind === "micros") {
    const scale =
        f.kind === "minor"
          ? currency === "JPY" || currency === "KRW"
            ? 0
            : 2
          : 6,
      s = String(value);
    if (!/^\d+$/.test(s)) return s;
    if (scale === 0) return s;
    const padded = s.padStart(scale + 1, "0");
    return (
      padded.slice(0, -scale) +
      "." +
      padded.slice(-scale).replace(/0+$/, "").padEnd(2, "0")
    );
  }
  if (f.kind === "list") {
    if (Array.isArray(value))
      return value.length
        ? value.join(
            f.key === "headlines" || f.key === "descriptions" ? "\n" : ", "
          )
        : f.key === "specialIndustries"
          ? "NENHUMA"
          : "";
    return String(value);
  }
  if (f.kind === "json") return JSON.stringify(value, null, 2);
  if (f.kind === "datetime" || f.kind === "unix") {
    const d = new Date(
      f.kind === "unix" ? Number(value) * 1000 : String(value)
    );
    return Number.isFinite(d.getTime())
      ? new Date(d.getTime() - d.getTimezoneOffset() * 60000)
          .toISOString()
          .slice(0, 16)
      : String(value);
  }
  return String(value);
}
function convert(raw: string, f: Definition, currency: string): unknown {
  if (f.kind === "minor" || f.kind === "micros") {
    const scale =
        f.kind === "minor"
          ? currency === "JPY" || currency === "KRW"
            ? 0
            : 2
          : 6,
      s = raw.trim().replace(",", ".");
    if (!new RegExp("^\\d+(?:\\.\\d{0," + scale + "})?$").test(s)) return raw;
    const [whole, fraction = ""] = s.split(".");
    return String(
      BigInt(whole!) * 10n ** BigInt(scale) +
        BigInt(fraction.padEnd(scale, "0"))
    );
  }
  if (f.kind === "integer") return raw === "" ? "" : Number(raw);
  if (f.kind === "list") {
    if (f.key === "specialIndustries" && raw.trim().toUpperCase() === "NENHUMA")
      return [];
    return raw
      .split(f.key === "headlines" || f.key === "descriptions" ? /\r?\n/ : /,/)
      .map(s => s.trim())
      .filter(Boolean);
  }
  if (f.kind === "datetime" || f.kind === "unix") {
    const d = new Date(raw);
    return Number.isFinite(d.getTime())
      ? f.kind === "unix"
        ? Math.floor(d.getTime() / 1000)
        : d.toISOString()
      : raw;
  }
  if (f.kind === "json") {
    try {
      return JSON.parse(raw);
    } catch {
      return raw;
    }
  }
  return raw;
}
export default function NativeConfigurationEditor({
  provider,
  currency,
  configuration,
  onChange,
  resources,
}: {
  provider: string;
  currency: string;
  configuration: string;
  onChange: (value: string) => void;
  resources: Resource[];
}) {
  const fields = definitions[provider] ?? [],
    id = useId(),
    last = useRef(""),
    [values, setValues] = useState<Record<string, string>>({});
  useEffect(() => {
    if (configuration === last.current) return;
    const c = parse(configuration);
    if (c)
      setValues(
        Object.fromEntries(
          fields.map(f => [f.key, display(c[f.key], f, currency)])
        )
      );
  }, [configuration, fields, currency]);
  const c = parse(configuration);
  if (!c)
    return (
      <p role="alert">
        {t(
          "A configuração avançada contém um erro. Corrija o JSON antes de usar os campos guiados."
        )}
      </p>
    );
  function update(f: Definition, raw: string) {
    setValues(v => ({ ...v, [f.key]: raw }));
    const next = {
      ...parse(configuration),
      [f.key]: convert(raw, f, currency),
    };
    last.current = JSON.stringify(next);
    onChange(last.current);
  }
  return (
    <div className="native-guided-fields">
      {fields.map(f => {
        const options = resources.filter(r => r.type === f.resource),
          listId = id + "-" + f.key;
        return (
          <div key={f.key}>
            <Field label={f.label} hint={f.hint}>
              {f.kind === "choice" ? (
                <select
                  required
                  value={values[f.key] ?? display(c[f.key], f, currency)}
                  onChange={e => update(f, e.target.value)}
                >
                  <option value="">{t("Selecione")}</option>
                  {f.choices?.map(([value, label]) => (
                    <option key={value} value={value}>
                      {t(label)}
                    </option>
                  ))}
                </select>
              ) : f.kind === "json" || f.kind === "list" ? (
                <textarea
                  required
                  rows={f.kind === "json" ? 4 : 2}
                  value={values[f.key] ?? display(c[f.key], f, currency)}
                  onChange={e => update(f, e.target.value)}
                />
              ) : (
                <input
                  required
                  type={
                    f.kind === "datetime" || f.kind === "unix"
                      ? "datetime-local"
                      : f.kind === "date"
                        ? "date"
                        : f.kind === "integer"
                          ? "number"
                          : "text"
                  }
                  inputMode={
                    f.kind === "minor" ||
                    f.kind === "micros" ||
                    f.kind === "decimal"
                      ? "decimal"
                      : undefined
                  }
                  list={options.length ? listId : undefined}
                  value={values[f.key] ?? display(c[f.key], f, currency)}
                  onChange={e => update(f, e.target.value)}
                />
              )}
            </Field>
            {options.length > 0 && (
              <datalist id={listId}>
                {options.map(r => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </datalist>
            )}
          </div>
        );
      })}
    </div>
  );
}
export const nativeFormatNames: Record<string, string> = {
  CONSIDERATION: "Pinterest · Pin existente",
  search_rsa: "Microsoft · Anúncio responsivo de pesquisa",
  sponsored_products_manual: "Amazon · Sponsored Products manual",
  traffic_video_existing_assets: "TikTok · Vídeo para tráfego",
  audio_existing_assets: "Spotify · Áudio com mídias existentes",
  sponsored_existing_post: "LinkedIn · Post patrocinado existente",
  web_view_existing_creative: "Snapchat · Criativo WEB_VIEW existente",
};
