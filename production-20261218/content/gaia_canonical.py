"""Single source of truth loader for Gaia-10.0 (prices, providers, i18n, URL/header helpers).

Inviolable commercial rules:
- PT = BRL + Mercado Pago ONLY.
- EN = USD + Stripe ONLY.
- Assets (.css, .js, images, fonts, manifests) NEVER receive ?lang= in URLs.
- Page links preserve ?lang=pt|en via with_lang().
"""
from __future__ import annotations

import json
import os
import re
import urllib.parse
from pathlib import Path
from typing import Any, Dict, Optional

CONTENT_DIR = Path(__file__).resolve().parent

ASSET_EXTENSIONS = (
    ".css", ".js", ".mjs", ".map", ".png", ".jpg", ".jpeg", ".webp",
    ".gif", ".svg", ".ico", ".woff", ".woff2", ".ttf", ".eot",
    ".webmanifest", ".json", ".xml", ".txt", ".pdf", ".zip", ".mp3", ".wav",
)

CORRUPTION_FIXES = (
    (re.compile(r"\bPlano{2,}s?\b", re.IGNORECASE), lambda m: "Planos" if m.group(0).lower().endswith("s") else "Plano"),
    (re.compile(r"\bLimitee+s\b", re.IGNORECASE), "Limites"),
    (re.compile(r"\bClientee+\b", re.IGNORECASE), "Cliente"),
    (re.compile(r"\bTestarar\b", re.IGNORECASE), "Testar"),
    (re.compile(r"\bAccountdores\b", re.IGNORECASE), "Accountants"),
    (re.compile(r"\bcustomizationl\b", re.IGNORECASE), "customization"),
    (re.compile(r"\btest suitees\b", re.IGNORECASE), "test suites"),
    (re.compile(r"\bautomátically\b", re.IGNORECASE), "automatically"),
    (re.compile(r"\bcostmer\b", re.IGNORECASE), "customer"),
    (re.compile(r"\bUVocê\b"), "Você"),
    (re.compile(r"Antigravity2/10"), "Antigravity 2/10"),
    (re.compile(r"Developer Core2/10"), "Developer Core 2/10"),
)


def _load_json(filename: str) -> Dict[str, Any]:
    with (CONTENT_DIR / filename).open("r", encoding="utf-8") as fh:
        return json.load(fh)


PRICES: Dict[str, Any] = _load_json("prices.json")
PROVIDERS: Dict[str, Any] = _load_json("providers.json")
I18N: Dict[str, Dict[str, Any]] = {
    "pt": _load_json("pt.json"),
    "en": _load_json("en.json"),
}


def normalize_lang(lang: Optional[str]) -> str:
    val = (lang or "pt").strip().lower()
    if val.startswith("en"):
        return "en"
    return "pt"


def is_asset_path(url: str) -> bool:
    parsed = urllib.parse.urlsplit(url)
    path_lower = parsed.path.lower()
    if path_lower.startswith("/api/"):
        return True
    return any(path_lower.endswith(ext) for ext in ASSET_EXTENSIONS)


def with_lang(url: str, lang: str) -> str:
    """Append or update ?lang=pt|en on internal page URLs. NEVER touch assets or external URLs."""
    if not url or url.startswith(("#", "mailto:", "tel:", "javascript:")):
        return url
    parsed = urllib.parse.urlsplit(url)
    if parsed.scheme in ("http", "https") and parsed.netloc not in ("", "gaia.lamayoai.com"):
        return url
    if is_asset_path(url):
        return strip_lang_from_asset(url)
    norm = normalize_lang(lang)
    qs = urllib.parse.parse_qsl(parsed.query, keep_blank_values=True)
    qs = [(k, v) for (k, v) in qs if k.lower() != "lang"]
    qs.append(("lang", norm))
    new_query = urllib.parse.urlencode(qs)
    return urllib.parse.urlunsplit((parsed.scheme, parsed.netloc, parsed.path, new_query, parsed.fragment))


def strip_lang_from_asset(url: str) -> str:
    """Remove any lang= query param from asset URLs (prevents /pandora-one/style.css?v=...&lang=pt 400)."""
    parsed = urllib.parse.urlsplit(url)
    if not parsed.query:
        return url
    qs = [(k, v) for (k, v) in urllib.parse.parse_qsl(parsed.query, keep_blank_values=True) if k.lower() != "lang"]
    return urllib.parse.urlunsplit((parsed.scheme, parsed.netloc, parsed.path, urllib.parse.urlencode(qs), parsed.fragment))


def format_price(amount_cents: int, lang: str) -> str:
    norm = normalize_lang(lang)
    value = amount_cents / 100.0
    if norm == "en":
        return f"US$ {value:,.2f}"
    # pt-BR formatting: R$ 1.234,56
    formatted = f"{value:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")
    return f"R$ {formatted}"


def get_all_plans() -> Dict[str, Dict[str, Any]]:
    merged: Dict[str, Dict[str, Any]] = {}
    merged.update(PRICES["nemesis_plans"])
    merged.update(PRICES["tax_plans"])
    return merged


def resolve_checkout(plan_id: str, lang: str, user_id: Optional[str] = None, email: Optional[str] = None) -> Dict[str, Any]:
    """Server-side canonical checkout resolver. Client NEVER supplies trusted price or provider."""
    norm = normalize_lang(lang)
    provider_cfg = PROVIDERS["rules"][norm]
    plans = get_all_plans()
    services = PRICES["single_services"]

    item = plans.get(plan_id) or services.get(plan_id)
    if not item:
        return {"ok": False, "error": "invalid_plan", "lang": norm}

    is_service = plan_id in services
    amount_cents = item["usd_cents"] if norm == "en" else item["brl_cents"]
    currency = provider_cfg["currency"]
    provider = provider_cfg["provider"]

    if plan_id == "free":
        return {
            "ok": True,
            "plan_id": "free",
            "lang": norm,
            "requires_checkout": False,
            "amount_cents": 0,
            "currency": currency,
            "provider": "none",
            "quota_calls": item["quota_calls"],
            "quota_period": item["quota_period"],
        }

    result: Dict[str, Any] = {
        "ok": True,
        "plan_id": plan_id,
        "kind": "service" if is_service else "plan",
        "lang": norm,
        "requires_checkout": True,
        "amount_cents": amount_cents,
        "display_price": format_price(amount_cents, norm),
        "currency": currency,
        "provider": provider,
        "provider_label": provider_cfg["provider_label"],
    }

    if norm == "en":
        base_link = PROVIDERS["stripe_en"]["payment_links"].get(plan_id)
        params = {"locale": "en"}
        if user_id:
            params["client_reference_id"] = str(user_id)
        if email:
            params["prefilled_email"] = str(email)
        result["client_reference_id"] = str(user_id) if user_id else None
        result["metadata"] = {
            "gaia_plan": plan_id if not is_service else "",
            "gaia_service": plan_id if is_service else "",
            "gaia_kind": "service" if is_service else "plan",
            "gaia_lang": "en",
            "account_subject": str(user_id) if user_id else "",
        }
        if base_link:
            result["checkout_url"] = base_link + "?" + urllib.parse.urlencode(params)
        else:
            result["checkout_url"] = f"/contratar?plan={urllib.parse.quote(plan_id)}&lang=en"
    else:
        result["external_reference"] = f"{user_id or 'anon'}:{plan_id}"
        result["checkout_url"] = f"/contratar?plan={urllib.parse.quote(plan_id)}&lang=pt"

    return result


def sanitize_corrupted_text(text: str) -> str:
    out = text
    for pattern, replacement in CORRUPTION_FIXES:
        out = pattern.sub(replacement, out)
    return out


def security_headers(*, is_html: bool = False, is_versioned_asset: bool = False, is_pandora: bool = False) -> Dict[str, str]:
    headers = {
        "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "DENY",
        "Referrer-Policy": "strict-origin-when-cross-origin",
        "Permissions-Policy": (
            "camera=(), microphone=(self), geolocation=(), payment=()"
            if is_pandora
            else "camera=(), microphone=(), geolocation=(), payment=()"
        ),
    }
    if is_html:
        headers["Cache-Control"] = "no-store"
        headers["Content-Security-Policy"] = (
            "default-src 'self'; "
            "frame-src 'self' https://accounts.google.com https://checkout.stripe.com https://js.stripe.com; "
            "img-src 'self' data: blob: https:; "
            "media-src 'self' data: blob:; "
            "worker-src 'self' blob:; "
            "script-src 'self' https://accounts.google.com https://js.stripe.com; "
            "style-src 'self' 'unsafe-inline' https://accounts.google.com; "
            "connect-src 'self' https://accounts.google.com https://api.stripe.com; "
            "base-uri 'none'; frame-ancestors 'none'; form-action 'self' https://checkout.stripe.com"
        )
    elif is_versioned_asset:
        headers["Cache-Control"] = "public, max-age=31536000, immutable"
    else:
        headers["Cache-Control"] = "no-store"
    return headers
