"""Coletores autonomos multi-fontes publicas B2B focados em contabilidade, advocacia tributaria e departamentos fiscais (27 UFs).
Zero raspagem de dados pessoais; zero acesso a XML/NF-e de clientes.
"""
import base64
from concurrent.futures import ThreadPoolExecutor, as_completed
import json
import re
import ssl
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from html import unescape
from pathlib import Path
from typing import Any

from tax.domain.db import system_tx
from tax.prospecting.national_catalog import BRAZIL_UFS, MAJOR_INTERIOR_HUBS, TARGET_CNAES
from tax.prospecting.qualifier import normalize_b2b_email, qualify_and_store_lead

STATE_DIR = Path("/var/lib/gaia-tax")
STATE_FILE = STATE_DIR / "prospecting_state.json"
NEWS_CACHE_FILE = STATE_DIR / "tax_news_context.json"
UA = "GaiaTaxB2B/1.0 (+https://gaia.lamayoai.com/tax; mailto:usaesuporte@gmail.com)"
UA_WEB = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
CTX = ssl.create_default_context()

OVERPASS_URLS = (
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
)

EMAIL_FIND_RE = re.compile(r"\b([A-Za-z0-9._%+-]{2,64}@[A-Za-z0-9.-]{3,190}\.[A-Za-z]{2,24})\b")
MAILTO_RE = re.compile(r"mailto:([A-Za-z0-9._%+-]{2,64}@[A-Za-z0-9.-]{3,190}\.[A-Za-z]{2,24})", re.I)
WA_FIND_RE = re.compile(r"https?://(?:wa\.me/(\d{10,15})|(?:api\.)?whatsapp\.com/send\?[^\s\"'<>]*phone=(\d{10,15}))", re.I)
CNPJ_FIND_RE = re.compile(r"\b(\d{2}\.?\d{3}\.?\d{3}/?\d{4}-?\d{2})\b")

TAX_TOPIC_RE = re.compile(
    r"(contab|contabil|contador|crc\b|tribut|fiscal|auditoria|nf-?e|sped|cbs\b|ibs\b|reforma\s+tribut|advocacia|juridic|oab\b|sefaz|iss\b|icms\b)",
    re.I,
)
ADV_TOPIC_RE = re.compile(r"(advocacia|advogad|tribut|juridic|oab\b|direito\s+tribut)", re.I)
CORP_TOPIC_RE = re.compile(r"(erp|software|s\.?a\.?|industria|comercio|transport|holding|controladoria|tecnologia)", re.I)

BLOCKED_SITE_HOSTS = (
    "instagram.com", "facebook.com", "linkedin.com", "youtube.com", "tiktok.com",
    "twitter.com", "x.com", "wa.me", "whatsapp.com", "linktr.ee", "google.com", "gov.br",
    "bing.com", "microsoft.com", "msn.com", "yahoo.com", "duckduckgo.com", "apontador.com.br",
    "telelistas.net", "guiamais.com.br", "solutudo.com.br", "cnpj.biz", "casadosdados.com.br",
    "econodata.com.br", "jusbrasil.com.br", "escavador.com", "serasaexperian.com.br", "wikipedia.org",
    "w3.org", "schema.org", "cloudflare.com", "gstatic.com", "fonts.googleapis.com",
    "doubleclick.net", "s3.amazonaws.com", "ampproject.org", "waze.com", "googletagmanager.com",
    "googlesyndication.com", "googleapis.com", "jsdelivr.net", "unpkg.com",
    "cdnjs.cloudflare.com", "cloudfront.net",
)


def _http_get(url: str, *, timeout: float = 6.5, max_bytes: int = 240_000, ua: str = UA) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": ua, "Accept": "*/*", "Accept-Language": "pt-BR,pt;q=0.9"})
    with urllib.request.urlopen(req, timeout=timeout, context=CTX) as resp:
        return resp.read(max_bytes)


def _http_post_form(url: str, data: dict[str, str], *, timeout: float = 16.0, max_bytes: int = 400_000) -> bytes:
    enc = urllib.parse.urlencode(data).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=enc,
        headers={"User-Agent": UA, "Accept": "*/*", "Content-Type": "application/x-www-form-urlencoded"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout, context=CTX) as resp:
        return resp.read(max_bytes)


def _expand_bbox(bbox: str, pad: float = 0.05) -> str:
    parts = [float(x) for x in bbox.split(",")]
    if len(parts) != 4:
        return bbox
    return f"{parts[0]-pad:.3f},{parts[1]-pad:.3f},{parts[2]+pad:.3f},{parts[3]+pad:.3f}"


def _norm_wa_digits(raw_digits: str) -> str | None:
    dig = re.sub(r"\D+", "", raw_digits or "")
    if len(dig) in (10, 11):
        dig = "55" + dig
    if 12 <= len(dig) <= 13 and dig.startswith("55"):
        return f"https://wa.me/{dig}"
    return None


def _classify_name_or_desc(text: str, cnae: str | None = None) -> tuple[str, str, int]:
    if cnae:
        cd = re.sub(r"\D", "", cnae)
        if cd in TARGET_CNAES:
            ek, seg = TARGET_CNAES[cd]
            est = 25 if ek == "escritorio_contabil" else (12 if ek == "advocacia_tributaria" else 40)
            return ek, seg, est
    low = (text or "").lower()
    if ADV_TOPIC_RE.search(low) and "contab" not in low:
        return "advocacia_tributaria", "advocacia_tributaria", 8
    if "autonom" in low or "mei" in low or "perito" in low:
        return "escritorio_contabil", "contador_autonomo", 1
    if "contab" in low or "contador" in low or "crc" in low or "assessoria" in low:
        if any(w in low for w in ("grupo", "associados", "auditoria", "consultoria", "ltda", "s/s")):
            return "escritorio_contabil", "escritorio_contabil_estruturado", 24
        return "escritorio_contabil", "escritorio_contabil_pequeno_medio", 8
    if CORP_TOPIC_RE.search(low):
        return "empresa_privada", "departamento_fiscal_empresarial", 30
    return "escritorio_contabil", "escritorio_contabil_pequeno_medio", 6


def _extract_site_public_contacts(raw_url: str) -> dict[str, str | None]:
    url = (raw_url or "").strip()
    if not url:
        return {"email": None, "whatsapp": None, "cnpj": None, "title": None}
    if url.startswith("http://"):
        url = "https://" + url[7:]
    elif not url.startswith("https://"):
        url = "https://" + url
    parsed = urllib.parse.urlsplit(url)
    host = parsed.netloc.lower()
    if not host or "." not in host or any(b in host for b in BLOCKED_SITE_HOSTS):
        return {"email": None, "whatsapp": None, "cnpj": None, "title": None}

    found_email: str | None = None
    found_wa: str | None = None
    found_cnpj: str | None = None
    found_title: str | None = None
    base_root = f"{parsed.scheme}://{host}"
    pages = [url]
    for sub in ("/contato", "/fale-conosco", "/sobre"):
        cand_p = base_root + sub
        if cand_p != url.rstrip("/"):
            pages.append(cand_p)

    for p_url in pages:
        try:
            html_txt = _http_get(p_url, timeout=4.5, max_bytes=160_000, ua=UA_WEB).decode("utf-8", errors="ignore")
        except Exception:
            continue
        html_txt = unescape(html_txt)
        if not found_title:
            tm = re.search(r"<title[^>]*>([^<]{3,140})</title>", html_txt, re.I)
            if tm:
                found_title = re.sub(r"\s+", " ", tm.group(1)).strip().split("|")[0].split("-")[0].strip()[:120]
        if not found_email:
            for cand in MAILTO_RE.findall(html_txt) + EMAIL_FIND_RE.findall(html_txt):
                em = normalize_b2b_email(cand)
                if em:
                    found_email = em
                    break
        if not found_wa:
            for wm in WA_FIND_RE.finditer(html_txt):
                raw_d = wm.group(1) or wm.group(2) or ""
                wa_u = _norm_wa_digits(raw_d)
                if wa_u:
                    found_wa = wa_u
                    break
        if not found_cnpj:
            for cm in CNPJ_FIND_RE.findall(html_txt):
                dig = re.sub(r"\D", "", cm)
                if len(dig) == 14 and not dig.endswith("000000"):
                    found_cnpj = dig
                    break
        if found_email and found_wa:
            break
    return {"email": found_email, "whatsapp": found_wa, "cnpj": found_cnpj, "title": found_title}


def enrich_cnpj(cnpj_digits: str) -> dict[str, Any] | None:
    dig = re.sub(r"\D", "", cnpj_digits or "")
    if len(dig) != 14:
        return None
    for endpoint in (
        f"https://brasilapi.com.br/api/cnpj/v1/{dig}",
        f"https://minhareceita.org/{dig}",
        f"https://publica.cnpj.ws/cnpj/{dig}",
    ):
        try:
            data = json.loads(_http_get(endpoint, timeout=5.5, max_bytes=120_000).decode("utf-8", errors="ignore"))
            if not isinstance(data, dict):
                continue
            uf = str(data.get("uf") or (data.get("estabelecimento") or {}).get("estado", {}).get("sigla") or "").upper()
            sit = str(data.get("descricao_situacao_cadastral") or (data.get("estabelecimento") or {}).get("situacao_cadastral") or "ATIVA").upper()
            if uf not in BRAZIL_UFS or ("ATIVA" not in sit and sit != "2"):
                continue
            name = str(data.get("razao_social") or data.get("nome_fantasia") or "").strip()
            city = str(data.get("municipio") or (data.get("estabelecimento") or {}).get("cidade", {}).get("nome") or "").strip()
            cnae = str(data.get("cnae_fiscal") or (data.get("estabelecimento") or {}).get("atividade_principal", {}).get("id") or "")
            raw_mail = data.get("email") or (data.get("estabelecimento") or {}).get("email") or ""
            return {
                "cnpj": dig,
                "name": name[:160],
                "uf": uf,
                "city": city[:80],
                "cnae": re.sub(r"\D", "", cnae)[:10],
                "email": normalize_b2b_email(raw_mail),
            }
        except Exception:
            continue
    return None


def collect_legislative_tax_news() -> dict[str, Any]:
    """Coleta manchetess reais dos feeds oficiais RFB, CFC, Contabeis e Camara PLP para contextualizar mensagens."""
    items: list[dict[str, str]] = []
    rss_sources = (
        ("Receita Federal", "https://www.gov.br/receitafederal/pt-br/assuntos/noticias/RSS"),
        ("Conselho Federal de Contabilidade (CFC)", "https://cfc.org.br/feed/"),
        ("Portal Contabeis", "https://www.contabeis.com.br/rss/"),
    )
    for label, url in rss_sources:
        try:
            raw = _http_get(url, timeout=6.0, max_bytes=180_000)
            root = ET.fromstring(raw)
            for it in root.findall(".//item")[:8]:
                title = (it.findtext("title") or "").strip()
                link = (it.findtext("link") or "").strip()
                if title and TAX_TOPIC_RE.search(title):
                    items.append({"source": label, "title": title[:180], "url": link[:240]})
        except Exception:
            continue
    try:
        cam_raw = _http_get("https://dadosabertos.camara.leg.br/api/v2/proposicoes?siglaTipo=PLP&ano=2024&itens=5&ordem=DESC", timeout=6.0)
        cam = json.loads(cam_raw.decode("utf-8", errors="ignore"))
        for prop in (cam.get("dados") or [])[:4]:
            ep = str(prop.get("ementa") or "").strip()
            if ep and TAX_TOPIC_RE.search(ep):
                items.append({
                    "source": "Camara dos Deputados",
                    "title": f"{prop.get('siglaTipo')} {prop.get('numero')}/{prop.get('ano')}: {ep[:140]}",
                    "url": str(prop.get("uri") or "")[:240],
                })
    except Exception:
        pass

    out = {"updated_at": datetime.now(timezone.utc).isoformat(), "items": items[:12]}
    try:
        STATE_DIR.mkdir(parents=True, exist_ok=True)
        NEWS_CACHE_FILE.write_text(json.dumps(out, indent=2, ensure_ascii=False), encoding="utf-8")
    except OSError:
        pass
    return out


def collect_osm_27uf(uf_batch: list[str], *, hub_batch: list[dict[str, str]] | None = None, max_per_zone: int = 14) -> list[dict[str, Any]]:
    zones: list[dict[str, str]] = []
    for uf in uf_batch:
        meta = BRAZIL_UFS.get(uf)
        if meta and meta.get("bbox"):
            zones.append({"uf": uf, "city": meta["capital"], "bbox": _expand_bbox(meta["bbox"], 0.05), "kind": "capital"})
    for hb in (hub_batch or []):
        if hb.get("uf") in BRAZIL_UFS and hb.get("bbox"):
            zones.append({"uf": hb["uf"], "city": hb["city"], "bbox": _expand_bbox(hb["bbox"], 0.04), "kind": "interior_hub"})

    raw_candidates: list[dict[str, Any]] = []

    def _fetch_zone(z: dict[str, str]) -> list[dict[str, Any]]:
        bb = z["bbox"]
        ql = (
            "[out:json][timeout:14];("
            f'node["office"~"accountant|tax_advisor|lawyer"]({bb});'
            f'way["office"~"accountant|tax_advisor|lawyer"]({bb});'
            f'node["office"]["name"~"(contab|contabil|contador|tribut|fiscal|advocacia|auditoria)",i]({bb});'
            ");out center tags 55;"
        )
        elems: list[dict[str, Any]] = []
        for ep in OVERPASS_URLS:
            try:
                raw = _http_post_form(ep, {"data": ql}, timeout=11.0)
                if not raw.lstrip().startswith(b"{"):
                    continue
                elems = (json.loads(raw.decode("utf-8", errors="ignore")).get("elements") or [])
                if elems:
                    break
            except Exception:
                continue
        zone_rows: list[dict[str, Any]] = []
        for el in elems:
            if len(zone_rows) >= max_per_zone:
                break
            ref = f"osm-{el.get('type','node')}-{el.get('id')}"
            tags = el.get("tags") or {}
            name = str(tags.get("name") or tags.get("operator") or "").strip()
            if len(name) < 3:
                continue
            website = str(tags.get("website") or tags.get("contact:website") or tags.get("url") or "").strip()
            osm_email = normalize_b2b_email(tags.get("email") or tags.get("contact:email"))
            osm_wa = _norm_wa_digits(str(tags.get("contact:whatsapp") or tags.get("whatsapp") or ""))
            if not website and not osm_email and not osm_wa:
                continue
            zone_rows.append({
                "ref": ref, "uf": z["uf"], "city": str(tags.get("addr:city") or z["city"])[:80],
                "name": name, "website": website, "osm_email": osm_email, "osm_wa": osm_wa,
                "office_tag": tags.get("office"), "zone_kind": z["kind"],
            })
        return zone_rows

    seen_osm: set[str] = set()
    with ThreadPoolExecutor(max_workers=4) as zpool:
        for zres in zpool.map(_fetch_zone, zones):
            for row in zres:
                if row["ref"] not in seen_osm:
                    seen_osm.add(row["ref"])
                    raw_candidates.append(row)

    def _finish_osm(c: dict[str, Any]) -> dict[str, Any] | None:
        site_info = _extract_site_public_contacts(c["website"]) if c["website"] else {"email": None, "whatsapp": None, "cnpj": None}
        email = c["osm_email"] or site_info["email"]
        wa_url = c["osm_wa"] or site_info["whatsapp"]
        cnae_info = enrich_cnpj(site_info["cnpj"]) if site_info.get("cnpj") else None
        cnae_code = cnae_info["cnae"] if cnae_info else None
        if not email and cnae_info and cnae_info.get("email"):
            email = cnae_info["email"]
        if not email and not wa_url and not c["website"]:
            return None
        ek, seg, est = _classify_name_or_desc(f"{c['name']} {c.get('office_tag') or ''}", cnae_code)
        return {
            "source_channel": "osm_overpass_publico",
            "source_kind": "OSM_TAX_27UF",
            "source_ref": c["ref"],
            "uf": c["uf"],
            "city": c["city"],
            "entity_name": c["name"][:180],
            "entity_kind": ek,
            "segment": seg,
            "estimated_cnpjs": est,
            "cnae": cnae_code,
            "website": c["website"][:240] if c["website"] else None,
            "contact_email": email,
            "contact_whatsapp_url": wa_url,
            "metadata_json": {"office_tag": c.get("office_tag"), "zone_kind": c.get("zone_kind")},
        }

    collected: list[dict[str, Any]] = []
    with ThreadPoolExecutor(max_workers=8) as pool:
        for res in pool.map(_finish_osm, raw_candidates[:60]):
            if res:
                collected.append(res)
    return collected


def _decode_bing_href(raw_href: str) -> str | None:
    href = unescape((raw_href or "").strip())
    if href.startswith("https://www.bing.com/ck/"):
        qs = urllib.parse.parse_qs(urllib.parse.urlsplit(href).query)
        u_val = (qs.get("u") or [""])[0]
        if u_val.startswith("a1"):
            try:
                pad = "=" * ((4 - len(u_val[2:]) % 4) % 4)
                href = base64.urlsafe_b64decode(u_val[2:] + pad).decode("utf-8", "ignore")
            except Exception:
                return None
    if not href.startswith("http"):
        return None
    parsed = urllib.parse.urlsplit(href)
    host = parsed.netloc.lower()
    if not host or "." not in host or any(b in host for b in BLOCKED_SITE_HOSTS):
        return None
    return f"{parsed.scheme}://{host}"


def collect_pncp_search_contratos(pncp_idx: int = 0) -> list[dict[str, Any]]:
    queries = (
        "servicos contabeis",
        "assessoria contabil",
        "auditoria contabil",
        "consultoria tributaria",
        "sistema contabil",
        "auditoria fiscal",
    )
    page = 1 + (pncp_idx // len(queries)) % 3
    seen_cnpj: set[str] = set()
    to_enrich: list[dict[str, Any]] = []
    for off in (0, 1):
        q = queries[(pncp_idx + off) % len(queries)]
        url = (
            f"https://pncp.gov.br/api/search/?q={urllib.parse.quote(q)}"
            f"&tipos_documento=contrato&ordenacao=-data&pagina={page}&tam_pagina=25"
        )
        try:
            data = json.loads(_http_get(url, timeout=9.0, max_bytes=300_000, ua=UA_WEB).decode("utf-8", errors="ignore"))
            items_raw = data.get("items") or []
        except Exception:
            continue
        for it in items_raw:
            if str(it.get("fornecedor_tipo_pessoa") or "").upper() == "PF":
                continue
            ni = re.sub(r"\D+", "", str(it.get("fornecedor_ni") or ""))
            fname = str(it.get("fornecedor_nome") or "").strip()
            if len(ni) != 14 or ni in seen_cnpj or len(fname) < 3:
                continue
            seen_cnpj.add(ni)
            uf = str(it.get("uf") or "DF").strip().upper()
            to_enrich.append({
                "cnpj": ni,
                "name": fname,
                "uf": uf if uf in BRAZIL_UFS else "DF",
                "city": str(it.get("municipio_nome") or "")[:80] or None,
                "item_url": str(it.get("item_url") or "")[:200],
                "desc": str(it.get("description") or it.get("title") or "")[:180],
                "pncp_query": q,
            })
            if len(to_enrich) >= 25:
                break
        if len(to_enrich) >= 25:
            break

    def _enrich_row(r: dict[str, Any]) -> dict[str, Any] | None:
        info = enrich_cnpj(r["cnpj"])
        uf = info["uf"] if info else r["uf"]
        name = (info["name"] if info and info.get("name") else r["name"])[:180]
        cnae = info.get("cnae") if info else None
        email = info.get("email") if info else None
        city = (info.get("city") if info and info.get("city") else r["city"])
        ek, seg, est = _classify_name_or_desc(f"{name} {r['desc']}", cnae)
        return {
            "source_channel": "pncp_contratos_publicos",
            "source_kind": "PNCP_FORNECEDORES_TAX",
            "source_ref": f"pncp-forn-{r['cnpj']}",
            "uf": uf,
            "city": city,
            "entity_name": name,
            "entity_kind": ek,
            "segment": seg,
            "estimated_cnpjs": max(est, 10),
            "cnae": cnae,
            "website": f"https://pncp.gov.br/app{r['item_url']}" if r["item_url"] else None,
            "contact_email": email,
            "contact_whatsapp_url": None,
            "metadata_json": {"pncp_query": r["pncp_query"], "cnpj_fornecedor": r["cnpj"]},
        }

    out: list[dict[str, Any]] = []
    with ThreadPoolExecutor(max_workers=8) as pool:
        for res in pool.map(_enrich_row, to_enrich):
            if res:
                out.append(res)
    return out


def collect_bing_b2b_cities(city_batch: list[dict[str, str]], rot_idx: int = 0) -> list[dict[str, Any]]:
    # Disabled anti-bot web search decoys without altering symbol surface.
    return []


def collect_apontador_b2b(city_batch: list[dict[str, str]]) -> list[dict[str, Any]]:
    detail_jobs: list[tuple[str, str, str]] = []
    seen_urls: set[str] = set()
    for target in city_batch[:3]:
        city = target.get("city") or ""
        uf = target.get("uf") or "SP"
        if not city or uf not in BRAZIL_UFS:
            continue
        loc = urllib.parse.quote(f"{city} {uf}")
        url = f"https://www.apontador.com.br/local/search.html?q=escritorio+contabilidade&loc={loc}"
        try:
            html_txt = _http_get(url, timeout=8.0, max_bytes=220_000, ua=UA_WEB).decode("utf-8", errors="ignore")
        except Exception:
            continue
        for m_href in re.findall(r'href="((?:https?://www\.apontador\.com\.br)?/local/[a-z]{2}/[^"]+)"', html_txt, re.I):
            full_u = urllib.parse.urljoin("https://www.apontador.com.br", m_href)
            if any(skip in full_u for skip in ("categorias", "search.html", "entretenimento", "bares-", "create.html")):
                continue
            low_u = full_u.lower()
            if not (TAX_TOPIC_RE.search(full_u) or "/contabilidade/" in low_u or "/servicos_financeiros_e_administrativos/" in low_u):
                continue
            if full_u not in seen_urls:
                seen_urls.add(full_u)
                detail_jobs.append((full_u, uf, city))
            if len(detail_jobs) >= 12:
                break
        if len(detail_jobs) >= 12:
            break

    def _crawl_apontador(job: tuple[str, str, str]) -> dict[str, Any] | None:
        d_url, uf, city = job
        try:
            d_html = unescape(_http_get(d_url, timeout=6.0, max_bytes=160_000, ua=UA_WEB).decode("utf-8", errors="ignore"))
        except Exception:
            return None
        tm = re.search(r"<h1[^>]*>([^<]{3,140})</h1>", d_html, re.I)
        name = re.sub(r"\s+", " ", tm.group(1)).strip() if tm else ""
        if len(name) < 3:
            return None
        ext_site = None
        for uh in re.findall(r'href="(https?://[^"]+)"', d_html, re.I):
            host = urllib.parse.urlsplit(uh).netloc.lower()
            if host and "." in host and not any(b in host for b in BLOCKED_SITE_HOSTS):
                ext_site = f"https://{host}"
                break
        s_info = _extract_site_public_contacts(ext_site) if ext_site else {"email": None, "whatsapp": None, "cnpj": None}
        email = s_info["email"]
        if not email:
            for cand in EMAIL_FIND_RE.findall(d_html):
                em = normalize_b2b_email(cand)
                if em:
                    email = em
                    break
        wa = s_info["whatsapp"]
        if not wa:
            wm = WA_FIND_RE.search(d_html)
            if wm:
                wa = _norm_wa_digits(wm.group(1) or wm.group(2) or "")
        if not wa:
            mob_m = re.search(r"tel:\s*\+?55\D*(\d{2})\D*(9\d{4})\D*(\d{4})", d_html, re.I)
            if mob_m:
                wa = _norm_wa_digits(f"55{mob_m.group(1)}{mob_m.group(2)}{mob_m.group(3)}")
        if not email and not wa and not ext_site:
            return None
        ek, seg, est = _classify_name_or_desc(name)
        return {
            "source_channel": "apontador_diretorio_publico",
            "source_kind": "APONTADOR_TAX_B2B",
            "source_ref": f"apontador-{abs(hash(d_url))}",
            "uf": uf,
            "city": city[:80],
            "entity_name": name[:180],
            "entity_kind": ek,
            "segment": seg,
            "estimated_cnpjs": est,
            "website": (ext_site or d_url)[:240],
            "contact_email": email,
            "contact_whatsapp_url": wa,
            "metadata_json": {"directory_url": d_url[:240]},
        }

    out: list[dict[str, Any]] = []
    with ThreadPoolExecutor(max_workers=6) as pool:
        for res in pool.map(_crawl_apontador, detail_jobs):
            if res:
                out.append(res)
    return out


def collect_entidades_classe_publicas(rot_idx: int = 0) -> list[dict[str, Any]]:
    portals = (
        ("SP", "Sao Paulo", "https://sescon.org.br/"),
        ("RJ", "Rio de Janeiro", "https://sescon-rj.org.br/"),
        ("PR", "Curitiba", "https://sescap-pr.org.br/"),
    )
    ext_domains: list[tuple[str, str, str, str, str]] = []
    seen_hosts: set[str] = set()
    for off in (0, 1):
        uf, city, p_url = portals[(rot_idx + off) % len(portals)]
        seen_hosts.add(urllib.parse.urlsplit(p_url).netloc.lower())
        try:
            html_txt = unescape(_http_get(p_url, timeout=8.0, max_bytes=220_000, ua=UA_WEB).decode("utf-8", errors="ignore"))
            sub_pages = [p_url]
            for lnk in re.findall(r'href="(https?://[^"]+|/[^"]+)"', html_txt, re.I):
                full_u = urllib.parse.urljoin(p_url, lnk)
                if any(k in full_u.lower() for k in ("associad", "parceir", "conveni", "escritor")):
                    if full_u.startswith(p_url) and full_u not in sub_pages:
                        sub_pages.append(full_u)
                elif full_u.startswith("https://"):
                    h = urllib.parse.urlsplit(full_u).netloc.lower()
                    if h and h not in seen_hosts and not any(b in h for b in BLOCKED_SITE_HOSTS):
                        if any(k in h for k in ("contab", "tribut", "audit", "fiscal", "adv", "consult")):
                            seen_hosts.add(h)
                            ext_domains.append((uf, city, p_url, f"https://{h}", h))
            for sp in sub_pages[1:3]:
                try:
                    stxt = unescape(_http_get(sp, timeout=6.0, max_bytes=160_000, ua=UA_WEB).decode("utf-8", errors="ignore"))
                    for uh in re.findall(r'href="(https?://[^"]+)"', stxt, re.I):
                        h = urllib.parse.urlsplit(uh).netloc.lower()
                        if h and h not in seen_hosts and not any(b in h for b in BLOCKED_SITE_HOSTS):
                            seen_hosts.add(h)
                            ext_domains.append((uf, city, p_url, f"https://{h}", h))
                except Exception:
                    continue
        except Exception:
            continue

    def _crawl_ent(item: tuple[str, str, str, str, str]) -> dict[str, Any] | None:
        uf, city, p_url, u_site, h = item
        info = _extract_site_public_contacts(u_site)
        if not info.get("email") and not info.get("whatsapp"):
            return None
        name = (info.get("title") or h)[:180]
        ek, seg, est = _classify_name_or_desc(f"{name} {h}")
        return {
            "source_channel": "entidades_classe_publicas",
            "source_kind": "ENTIDADES_CLASSE_TAX",
            "source_ref": f"entidade-{uf.lower()}-{h}",
            "uf": uf,
            "city": city,
            "entity_name": name,
            "entity_kind": ek,
            "segment": seg,
            "estimated_cnpjs": max(est, 12),
            "website": u_site[:240],
            "contact_email": info["email"],
            "contact_whatsapp_url": info["whatsapp"],
            "metadata_json": {"portal": p_url},
        }

    out: list[dict[str, Any]] = []
    with ThreadPoolExecutor(max_workers=6) as pool:
        for res in pool.map(_crawl_ent, ext_domains[:18]):
            if res:
                out.append(res)
    return out


def collect_querido_diario_tax(query_idx: int = 0) -> list[dict[str, Any]]:
    queries = (
        "escritório de contabilidade",
        "consultoria tributária",
        "auditoria contábil",
        "assessoria tributária",
    )
    q = queries[query_idx % len(queries)]
    out: list[dict[str, Any]] = []
    seen_cnpjs: set[str] = set()
    try:
        url = f"https://api.queridodiario.ok.org.br/gazettes?querystring={urllib.parse.quote(q)}&excerpt_size=600&number_of_excerpts=2&size=8"
        data = json.loads(_http_get(url, timeout=8.0, max_bytes=220_000).decode("utf-8", errors="ignore"))
        for gz in data.get("gazettes") or []:
            txt = "\n".join(gz.get("excerpts") or [])
            for raw_c in CNPJ_FIND_RE.findall(txt):
                dig = re.sub(r"\D", "", raw_c)
                if len(dig) != 14 or dig in seen_cnpjs or dig.endswith("000000"):
                    continue
                seen_cnpjs.add(dig)
                if len(seen_cnpjs) > 6:
                    break
                info = enrich_cnpj(dig)
                if not info or not info.get("name"):
                    continue
                ek, seg, est = _classify_name_or_desc(f"{info['name']} {q}", info.get("cnae"))
                out.append({
                    "source_channel": "querido_diario_publico",
                    "source_kind": "QUERIDO_DIARIO_TAX",
                    "source_ref": f"qd-cnpj-{dig}",
                    "uf": info["uf"],
                    "city": info["city"],
                    "entity_name": info["name"][:180],
                    "entity_kind": ek,
                    "segment": seg,
                    "estimated_cnpjs": est,
                    "cnae": info.get("cnae"),
                    "website": str(gz.get("url") or "")[:240],
                    "contact_email": info.get("email"),
                    "contact_whatsapp_url": None,
                    "metadata_json": {"gazette_date": gz.get("date"), "query": q, "cnpj_public": dig},
                })
    except Exception:
        pass
    return out


def collect_pncp_and_corretor_privado() -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    for path, src_kind in (
        (Path("/var/lib/gaia-corretor-privado/latest.json"), "CORRETOR_PRIVADO_TAX"),
        (Path("/var/lib/gaia-pncp-dossie/latest.json"), "PNCP_TAX"),
    ):
        if not path.is_file():
            continue
        try:
            d = json.loads(path.read_text(encoding="utf-8"))
        except Exception:
            continue
        items = d.get("opportunities") or d.get("items") or d.get("matched") or []
        for it in items:
            if not isinstance(it, dict):
                continue
            org = str(it.get("organization") or it.get("orgao") or "").strip()
            title = str(it.get("title") or it.get("description") or it.get("objeto") or "").strip()
            blob = f"{org} {title}"
            if not TAX_TOPIC_RE.search(blob):
                continue
            uf = str(it.get("uf") or "DF").strip().upper()
            if uf not in BRAZIL_UFS:
                uf = "DF"
            ek, seg, est = _classify_name_or_desc(blob)
            if "pncp" in src_kind.lower() or "municipio" in org.lower() or "prefeitura" in org.lower():
                ek = "entidade_b2b_publica"
            em = normalize_b2b_email(it.get("contact_email"))
            ref = str(it.get("reference") or it.get("source_url") or f"{src_kind}-{org[:40]}")
            out.append({
                "source_channel": "pncp_sistema_s_publico",
                "source_kind": src_kind,
                "source_ref": f"{src_kind.lower()}-{abs(hash(ref))}",
                "uf": uf,
                "city": str(it.get("city") or "")[:80] or None,
                "entity_name": (org or title)[:180],
                "entity_kind": ek,
                "segment": seg,
                "estimated_cnpjs": est,
                "website": str(it.get("source_url") or "")[:240] or None,
                "contact_email": em,
                "contact_whatsapp_url": None,
                "metadata_json": {"title": title[:180], "source_origin": src_kind},
            })
            if len(out) >= 20:
                break
    return out


def collect_github_tax_br() -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    try:
        url = "https://api.github.com/search/repositories?q=reforma+tributaria+OR+nfe+OR+sped+brasil&sort=updated&per_page=8"
        repos = (json.loads(_http_get(url, timeout=6.5, max_bytes=160_000).decode("utf-8", errors="ignore")).get("items") or [])
        for rp in repos:
            hp = str(rp.get("homepage") or "").strip()
            owner = (rp.get("owner") or {}).get("login") or ""
            desc = str(rp.get("description") or "").strip()
            if not hp or "github.com" in hp:
                continue
            site_info = _extract_site_public_contacts(hp)
            if not site_info.get("email") and not site_info.get("whatsapp"):
                continue
            cnae_info = enrich_cnpj(site_info["cnpj"]) if site_info.get("cnpj") else None
            uf = cnae_info["uf"] if cnae_info else "SP"
            ek, seg, est = _classify_name_or_desc(f"{owner} {desc}", cnae_info["cnae"] if cnae_info else None)
            out.append({
                "source_channel": "github_tax_br_publico",
                "source_kind": "GITHUB_TAX_BR",
                "source_ref": f"gh-{owner}-{rp.get('id')}",
                "uf": uf,
                "city": cnae_info["city"] if cnae_info else None,
                "entity_name": (cnae_info["name"] if cnae_info else str(rp.get("full_name") or owner))[:180],
                "entity_kind": ek,
                "segment": seg,
                "estimated_cnpjs": max(est, 15),
                "cnae": cnae_info["cnae"] if cnae_info else None,
                "website": hp[:240],
                "contact_email": site_info["email"],
                "contact_whatsapp_url": site_info["whatsapp"],
                "metadata_json": {"repo": rp.get("html_url"), "desc": desc[:140]},
            })
            if len(out) >= 5:
                break
    except Exception:
        pass
    return out


def collect_inbound_tax_bridge() -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    try:
        with system_tx(read_only=True) as conn:
            rows = conn.execute(
                """
                SELECT id::text, source, organization, title, description, source_url, city, uf, contact_email
                FROM nemisis_lab.private_opportunities
                WHERE is_test_isolation = false
                  AND (organization ~* '(contab|tribut|fiscal|advocacia|auditoria)'
                       OR title ~* '(contab|tribut|fiscal|auditoria|nf-?e|sped|reforma)'
                       OR description ~* '(contab|tribut|fiscal|auditoria|nf-?e|sped|reforma|advocacia)')
                ORDER BY last_seen DESC
                LIMIT 60
                """
            ).fetchall()
    except Exception:
        return out
    for r in rows:
        uf = str(r.get("uf") or "SP").strip().upper()
        if uf not in BRAZIL_UFS:
            continue
        em = normalize_b2b_email(r.get("contact_email"))
        blob = f"{r.get('organization','')} {r.get('title','')} {r.get('description','')}"
        ek, seg, est = _classify_name_or_desc(blob)
        out.append({
            "source_channel": "gaia_private_bridge",
            "source_kind": f"BRIDGE_{r.get('source')}",
            "source_ref": f"priv-opp-{r['id']}",
            "uf": uf,
            "city": str(r.get("city") or "")[:80] or None,
            "entity_name": str(r.get("organization") or r.get("title") or "Empresa B2B")[:180],
            "entity_kind": ek,
            "segment": seg,
            "estimated_cnpjs": est,
            "website": str(r.get("source_url") or "")[:240] or None,
            "contact_email": em,
            "contact_whatsapp_url": None,
            "metadata_json": {"title": str(r.get("title") or "")[:140]},
        })
    return out


def load_cycle_state() -> dict[str, Any]:
    if STATE_FILE.is_file():
        try:
            return json.loads(STATE_FILE.read_text(encoding="utf-8"))
        except Exception:
            pass
    return {"uf_cursor": 0, "hub_cursor": 0, "qd_cursor": 0, "pncp_cursor": 0}


def save_cycle_state(st: dict[str, Any]) -> None:
    STATE_DIR.mkdir(parents=True, exist_ok=True)
    STATE_FILE.write_text(json.dumps(st, indent=2), encoding="utf-8")


def run_multi_source_discovery() -> dict[str, Any]:
    st = load_cycle_state()
    all_ufs = sorted(BRAZIL_UFS.keys())
    cur = int(st.get("uf_cursor", 0)) % len(all_ufs)
    uf_batch = [all_ufs[(cur + i) % len(all_ufs)] for i in range(6)]

    hub_cur = int(st.get("hub_cursor", 0)) % len(MAJOR_INTERIOR_HUBS)
    hub_batch = [MAJOR_INTERIOR_HUBS[(hub_cur + i) % len(MAJOR_INTERIOR_HUBS)] for i in range(6)]

    qd_idx = int(st.get("qd_cursor", 0))
    pncp_idx = int(st.get("pncp_cursor", 0))

    news = collect_legislative_tax_news()
    candidates: list[dict[str, Any]] = []
    source_counts: dict[str, int] = {}

    city_targets = hub_batch + [
        {"uf": u, "city": BRAZIL_UFS[u]["capital"]}
        for u in uf_batch[:2]
        if u in BRAZIL_UFS
    ]

    jobs = (
        ("osm_27uf", lambda: collect_osm_27uf(uf_batch, hub_batch=hub_batch)),
        ("pncp_contratos", lambda: collect_pncp_search_contratos(pncp_idx)),
        ("bing_web_b2b", lambda: collect_bing_b2b_cities(city_targets, rot_idx=qd_idx)),
        ("apontador_b2b", lambda: collect_apontador_b2b(city_targets)),
        ("entidades_classe", lambda: collect_entidades_classe_publicas(qd_idx)),
        ("querido_diario", lambda: collect_querido_diario_tax(qd_idx)),
        ("pncp_corretor", collect_pncp_and_corretor_privado),
        ("github_tax_br", collect_github_tax_br),
        ("inbound_bridge", collect_inbound_tax_bridge),
    )

    with ThreadPoolExecutor(max_workers=5) as pool:
        fut_map = {pool.submit(fn): label for label, fn in jobs}
        for fut in as_completed(fut_map):
            label = fut_map[fut]
            try:
                items = fut.result() or []
                source_counts[label] = len(items)
                candidates.extend(items)
            except Exception:
                source_counts[label] = 0

    stored_leads: list[dict[str, Any]] = []
    errors = 0
    for c in candidates[:200]:
        try:
            row = qualify_and_store_lead(
                source_channel=c["source_channel"],
                source_ref=c["source_ref"],
                uf=c["uf"],
                entity_name=c["entity_name"],
                entity_kind=c["entity_kind"],
                segment=c["segment"],
                estimated_cnpjs=c["estimated_cnpjs"],
                cnae=c.get("cnae"),
                city=c.get("city"),
                website=c.get("website"),
                contact_email=c.get("contact_email"),
                contact_whatsapp_url=c.get("contact_whatsapp_url"),
                source_kind=c.get("source_kind"),
                metadata_json=c.get("metadata_json"),
                is_test=False,
            )
            stored_leads.append(row)
        except Exception:
            errors += 1

    st["uf_cursor"] = (cur + len(uf_batch)) % len(all_ufs)
    st["hub_cursor"] = (hub_cur + len(hub_batch)) % len(MAJOR_INTERIOR_HUBS)
    st["qd_cursor"] = qd_idx + 1
    st["pncp_cursor"] = pncp_idx + 1
    st["last_run_utc"] = datetime.now(timezone.utc).isoformat()
    st["last_uf_batch"] = uf_batch
    st["last_hub_batch"] = [f"{h['city']}/{h['uf']}" for h in hub_batch]
    save_cycle_state(st)

    return {
        "uf_batch": uf_batch,
        "hub_batch": st["last_hub_batch"],
        "news_items": len(news.get("items") or []),
        "source_counts": source_counts,
        "candidates_total": len(candidates),
        "stored_count": len(stored_leads),
        "errors": errors,
        "stored_leads": stored_leads,
    }
