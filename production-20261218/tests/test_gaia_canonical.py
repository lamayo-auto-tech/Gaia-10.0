#!/usr/bin/env python3
"""Automated verification suite for GAIA-10.0 canonical source fixes (production-20261218/)."""
import importlib.util
import json
import pathlib
import py_compile
import re
import subprocess
import sys
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "content"))

import gaia_canonical as gc  # noqa: E402


def _flatten_keys(obj, prefix=""):
    keys = set()
    for k, v in obj.items():
        path = f"{prefix}.{k}" if prefix else k
        if isinstance(v, dict):
            keys |= _flatten_keys(v, path)
        else:
            keys.add(path)
    return keys


class TestGaiaCanonical(unittest.TestCase):
    def test_01_python_and_js_syntax(self):
        py_files = [
            ROOT / "content/gaia_canonical.py",
            ROOT / "opt-gaia-public-portal/gateway.py",
            ROOT / "opt-gaia-tax-app/tax/http/views.py",
            ROOT / "opt-gaia-tax-app/tax/import_xml/nfe55.py",
            ROOT / "opt-pandora-one-voice/voice_server.py",
            ROOT / "usr-local-gaia-stripe-intl-live/processor.py",
            ROOT / "lambdas/gaia-nemisis-whatsapp-webhook/index.py",
            ROOT / "lambdas/gaia-nemisis-public-catalog/index.py",
            ROOT / "lambdas/gaia-nemisis-public-checkout/index.py",
            ROOT / "lambdas/gaia-tax-edge-proxy/index.py",
            ROOT / "lambdas/gaia-nemisis-customer-portal-v1-PortalFunction-hVE2HlM9r2MZ/index.py",
        ]
        for f in py_files:
            self.assertTrue(f.exists(), f"Missing {f}")
            py_compile.compile(str(f), doraise=True)

        js_files = [
            ROOT / "opt-gaia-nemisis-client/current-release/gaia-lang-pref.js",
            ROOT / "opt-gaia-nemisis-client/current-release/assets/gaia-inline-1.js",
            ROOT / "opt-gaia-nemisis-client/current-release/assets/gaia-inline-2.js",
            ROOT / "opt-gaia-nemisis-client/current-release/gaia-mobile-lite.js",
            ROOT / "opt-gaia-nemisis-client/current-release/gaia-planos-cliente-20261215.js",
            ROOT / "opt-gaia-nemisis-client/current-release/sw.js",
            ROOT / "opt-pandora-one-ui-v1/sw.js",
            ROOT / "opt-gaia-tax-app/tax/http/mockup.js",
        ]
        for f in js_files:
            self.assertTrue(f.exists(), f"Missing {f}")
            r = subprocess.run(["node", "--check", str(f)], capture_output=True, text=True)
            self.assertEqual(r.returncode, 0, f"node --check failed for {f}: {r.stderr}")

    def test_02_i18n_key_parity(self):
        pt_keys = _flatten_keys(gc.I18N["pt"])
        en_keys = _flatten_keys(gc.I18N["en"])
        self.assertEqual(pt_keys - en_keys, set(), f"Keys missing in EN: {pt_keys - en_keys}")
        self.assertEqual(en_keys - pt_keys, set(), f"Keys missing in PT: {en_keys - pt_keys}")
        self.assertGreaterEqual(len(pt_keys), 70)

    def test_03_canonical_prices_quotas_and_providers(self):
        nem = gc.PRICES["nemesis_plans"]
        self.assertEqual([(nem[k]["brl"], nem[k]["usd"], nem[k]["quota_calls"]) for k in ("free", "starter", "pro", "studio")], [
            (0.0, 0.0, 10),
            (39.9, 9.9, 50),
            (79.9, 29.9, 150),
            (149.9, 79.9, 400),
        ])
        tax = gc.PRICES["tax_plans"]
        self.assertEqual([(tax[k]["brl"], tax[k]["usd"], tax[k]["quota_calls"]) for k in ("tax-individual", "tax-contador", "tax-advocacia", "tax-escritorio", "tax-empresarial")], [
            (49.9, 9.9, 300),
            (99.9, 19.9, 300),
            (149.9, 29.9, 300),
            (299.9, 59.9, 300),
            (599.9, 119.9, 300),
        ])
        self.assertEqual(gc.PRICES["tax_commercial_tagline"]["pt"], "a partir de R$ 49,90/mês")
        self.assertEqual(gc.PRICES["tax_commercial_tagline"]["en"], "from US$ 9.90/month")

        svc = gc.PRICES["single_services"]
        self.assertEqual(len(svc), 15)
        expected_svc = {
            "legendas": (19.9, 5.9), "calendario": (39.9, 9.9), "auditoria": (49.9, 14.9),
            "relatorio": (29.9, 8.9), "site": (997.0, 299.0), "landing": (497.0, 149.0),
            "loja": (2497.0, 749.0), "sistema": (3500.0, 999.0), "ebook": (197.0, 59.0),
            "pdf": (97.0, 29.0), "planilhas": (197.0, 59.0), "design": (197.0, 59.0),
            "automacao": (797.0, 239.0), "redacao": (147.0, 44.0), "campanha": (99.9, 29.9),
        }
        for k, (brl, usd) in expected_svc.items():
            self.assertEqual((svc[k]["brl"], svc[k]["usd"]), (brl, usd), f"Mismatch for service {k}")

        # Processor must accept ALL 15 EN USD single service amounts & canonical daily quotas
        spec = importlib.util.spec_from_file_location("stripe_proc", ROOT / "usr-local-gaia-stripe-intl-live/processor.py")
        proc = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(proc)
        for k, item in svc.items():
            self.assertIn(item["usd_cents"], proc.SERVICE_AMOUNTS, f"Service {k} ({item['usd_cents']}) missing from processor.SERVICE_AMOUNTS")
        self.assertEqual(proc.LIMITS["starter"][2], 50)
        self.assertEqual(proc.LIMITS["pro"][2], 150)
        self.assertEqual(proc.LIMITS["studio"][2], 400)
        self.assertEqual(proc.LIMITS["tax-individual"][2], 300)

        # Tax Stripe links not swapped
        links = gc.PROVIDERS["stripe_en"]["payment_links"]
        self.assertTrue(links["tax-advocacia"].endswith("3cI5kF94qbuZ3hh6iUgnK0W"))
        self.assertTrue(links["tax-escritorio"].endswith("dRm7sN6Wi56B8BB36IgnK0X"))

    def test_04_checkout_provider_separation_and_client_reference_id(self):
        # EN = USD + Stripe ONLY
        en_pro = gc.resolve_checkout("pro", "en", user_id="usr_42", email="buyer@example.com")
        self.assertTrue(en_pro["ok"])
        self.assertEqual(en_pro["currency"], "USD")
        self.assertEqual(en_pro["provider"], "stripe")
        self.assertEqual(en_pro["amount_cents"], 2990)
        self.assertEqual(en_pro["client_reference_id"], "usr_42")
        self.assertIn("client_reference_id=usr_42", en_pro["checkout_url"])
        self.assertNotIn("mercadopago", json.dumps(en_pro).lower())

        # PT = BRL + Mercado Pago ONLY
        pt_pro = gc.resolve_checkout("pro", "pt", user_id="usr_42")
        self.assertTrue(pt_pro["ok"])
        self.assertEqual(pt_pro["currency"], "BRL")
        self.assertEqual(pt_pro["provider"], "mercadopago")
        self.assertEqual(pt_pro["amount_cents"], 7990)
        self.assertNotIn("stripe", json.dumps(pt_pro).lower())

        # Free plan requires NO checkout
        for lang in ("pt", "en"):
            free = gc.resolve_checkout("free", lang)
            self.assertTrue(free["ok"])
            self.assertFalse(free["requires_checkout"])
            self.assertEqual(free["amount_cents"], 0)

    def test_05_assets_never_receive_lang_and_pages_preserve_lang(self):
        self.assertEqual(gc.with_lang("/pandora-one/style.css?v=20261218c1", "en"), "/pandora-one/style.css?v=20261218c1")
        self.assertEqual(gc.with_lang("/pandora-one/app.js?v=20261218c1", "pt"), "/pandora-one/app.js?v=20261218c1")
        self.assertEqual(gc.strip_lang_from_asset("/pandora-one/style.css?v=20261214w14&lang=pt"), "/pandora-one/style.css?v=20261214w14")
        self.assertEqual(gc.with_lang("/planos", "en"), "/planos?lang=en")
        self.assertEqual(gc.with_lang("/tax?tab=1", "en"), "/tax?tab=1&lang=en")

        # Verify all 4 Lambdas have asset extension guards and zero swapped Tax links or Starter 14.90
        for name in (
            "gaia-nemisis-public-catalog",
            "gaia-nemisis-public-checkout",
            "gaia-tax-edge-proxy",
            "gaia-nemisis-customer-portal-v1-PortalFunction-hVE2HlM9r2MZ",
        ):
            src = (ROOT / "lambdas" / name / "index.py").read_text(encoding="utf-8")
            self.assertIn("('.css','.js','.mjs'", src, f"{name} missing asset guard in _langlink")
            self.assertNotIn("Starter US$ 14.90", src, f"{name} still has wrong Starter US$ 14.90")
            self.assertNotIn("'gaia-tax-advocacia':'https://buy.stripe.com/dRm7sN6Wi56B8BB36IgnK0X'", src, f"{name} still has swapped Tax Stripe link")

    def test_06_home3d_pandora_voice_and_zero_rival_overlays(self):
        idx = (ROOT / "opt-gaia-nemisis-client/current-release/index.html").read_text(encoding="utf-8")
        self.assertNotIn("eval(atob(", idx)
        self.assertEqual(idx.count("gaia-lang-pref.js"), 1)
        self.assertIn('rel="manifest"', idx)
        self.assertIn('hreflang="en"', idx)

        in1 = (ROOT / "opt-gaia-nemisis-client/current-release/assets/gaia-inline-1.js").read_text(encoding="utf-8")
        self.assertNotIn("gaia-mobile-lite.js", in1)
        self.assertNotIn("setInterval", in1)
        self.assertIn("/assets/index-DYuQTR4L.js", in1)

        in2 = (ROOT / "opt-gaia-nemisis-client/current-release/assets/gaia-inline-2.js").read_text(encoding="utf-8")
        self.assertNotIn("gpc-orb", in2)
        self.assertNotIn("setInterval", in2)

        pref = (ROOT / "opt-gaia-nemisis-client/current-release/gaia-lang-pref.js").read_text(encoding="utf-8")
        self.assertNotIn("setInterval", pref)
        self.assertNotIn("MutationObserver", pref)

        p1 = (ROOT / "opt-pandora-one-ui-v1/index.html").read_text(encoding="utf-8")
        for tofu in ("⌘", "◈", "◖", "▧", "＋", "⚡", "▣", "⌁", "◇", "❖", "◎"):
            self.assertNotIn(tofu, p1, f"Tofu glyph {tofu} still in Pandora One index.html")
        self.assertNotIn("gaia-i18n-en", p1)
        self.assertNotIn("gaia-lote6-ingles-links-voz", p1)
        self.assertIn('aria-expanded="false"', p1)

        voice = (ROOT / "opt-pandora-one-voice/voice_server.py").read_text(encoding="utf-8")
        self.assertNotIn("bf_emma", voice)
        self.assertIn("pf_dora", voice)
        self.assertIn("af_heart", voice)

    def test_07_whatsapp_pt_mp_en_stripe_strict_separation(self):
        spec = importlib.util.spec_from_file_location("wa_wh", ROOT / "lambdas/gaia-nemisis-whatsapp-webhook/index.py")
        wa = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(wa)

        en_reply = wa.build_reply("plans pricing", "John")
        self.assertIn("US$ 9.90", en_reply)
        self.assertIn("Stripe", en_reply)
        self.assertNotIn("R$", en_reply)
        self.assertNotIn("Mercado Pago", en_reply)

        pt_reply = wa.build_reply("planos e valores", "Maria")
        self.assertIn("R$ 39,90", pt_reply)
        self.assertIn("Mercado Pago", pt_reply)
        self.assertNotIn("Stripe", pt_reply)

    def test_08_tax_xxe_security_and_disclaimer(self):
        sys.path.insert(0, str(ROOT / "opt-gaia-tax-app"))
        nfe_src = (ROOT / "opt-gaia-tax-app/tax/import_xml/nfe55.py").read_text(encoding="utf-8")
        self.assertIn("defusedxml", nfe_src)
        self.assertIn('b"<!DOCTYPE"', nfe_src)
        self.assertIn('b"<!ENTITY"', nfe_src)
        self.assertIn("MAX_XML_BYTES = 5 * 1024 * 1024", nfe_src)

        views_src = (ROOT / "opt-gaia-tax-app/tax/http/views.py").read_text(encoding="utf-8")
        self.assertIn("Planos a partir de R$ 49,90/mês", views_src)
        self.assertIn("tx-en-workspace-banner", views_src)
        self.assertIn("Não homologado pela Receita Federal", views_src)

    def test_09_gateway_headers_aliases_head_and_manifest(self):
        gw = (ROOT / "opt-gaia-public-portal/gateway.py").read_text(encoding="utf-8")
        self.assertIn("def do_HEAD", gw)
        self.assertIn("'/assinaturas.html': '/assinaturas'", gw)
        self.assertIn("'/checkout': '/contratar'", gw)
        self.assertIn("Strict-Transport-Security", gw)
        self.assertIn("public, max-age=31536000, immutable", gw)
        self.assertNotIn("gpc2-inject", gw)
        self.assertNotIn("20261217fix2-inject", gw)

        mf = json.loads((ROOT / "opt-gaia-nemisis-client/current-release/manifest.webmanifest").read_text(encoding="utf-8"))
        sizes = {i["sizes"] for i in mf["icons"]}
        self.assertIn("192x192", sizes)
        self.assertIn("512x512", sizes)

    def test_10_secret_scanner_on_branch_diff(self):
        r = subprocess.run(
            ["git", "diff", "f8ef4b28..HEAD"],
            capture_output=True, text=True, cwd=str(ROOT.parent)
        )
        diff_added = "\n".join(l for l in r.stdout.splitlines() if l.startswith("+") and not l.startswith("+++"))
        secret_patterns = [
            r"AKIA[0-9A-Z]{16}",
            r"sk_live_[A-Za-z0-9]{16,}",
            r"sk_test_[A-Za-z0-9]{16,}",
            r"whsec_[A-Za-z0-9]{16,}",
            r"APP_USR-[0-9]+-[0-9]+-[a-f0-9]+",
            r"-----BEGIN [A-Z ]*PRIVATE KEY-----",
        ]
        for pat in secret_patterns:
            self.assertIsNone(re.search(pat, diff_added), f"Potential secret matched {pat} in diff!")


if __name__ == "__main__":
    unittest.main(verbosity=2)
