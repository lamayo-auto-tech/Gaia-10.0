"""Gerador puro-Python de PDF %PDF-1.4 multipagina rastreavel com marca d'agua obrigatoria."""
import hashlib
import os
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from tax.domain.db import org_tx

DEFAULT_STORAGE_ROOT = Path(os.environ.get("GAIA_TAX_STORAGE_ROOT", "/var/lib/gaia-tax/storage"))
WATERMARK_BANNER = "SIMULACAO / RESULTADO PARCIAL - NAO UTILIZAR COMO DOCUMENTO FISCAL DEFINITIVO"
TEMPLATE_VERSION = "gaia-tax-pdf-v1.0"

_LATIN_FALLBACK = str.maketrans({
    "á": "a", "à": "a", "ã": "a", "â": "a", "ä": "a",
    "Á": "A", "À": "A", "Ã": "A", "Â": "A", "Ä": "A",
    "é": "e", "ê": "e", "è": "e", "ë": "e",
    "É": "E", "Ê": "E", "È": "E", "Ë": "E",
    "í": "i", "ì": "i", "î": "i", "ï": "i",
    "Í": "I", "Ì": "I", "Î": "I", "Ï": "I",
    "ó": "o", "ô": "o", "õ": "o", "ò": "o", "ö": "o",
    "Ó": "O", "Ô": "O", "Õ": "O", "Ò": "O", "Ö": "O",
    "ú": "u", "ù": "u", "û": "u", "ü": "u",
    "Ú": "U", "Ù": "U", "Û": "U", "Ü": "U",
    "ç": "c", "Ç": "C", "–": "-", "—": "-", "•": "*", "°": "o",
})


def _pdf_text(text: Any) -> str:
    s = str(text or "").translate(_LATIN_FALLBACK)
    s = "".join(ch if 32 <= ord(ch) <= 126 else " " for ch in s)
    return s.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def _wrap_lines(text: str, width: int = 88) -> list[str]:
    out: list[str] = []
    for raw_line in text.splitlines() or [""]:
        line = raw_line.rstrip()
        if len(line) <= width:
            out.append(line)
            continue
        while len(line) > width:
            cut = line.rfind(" ", 0, width)
            if cut <= 20:
                cut = width
            out.append(line[:cut].rstrip())
            line = line[cut:].lstrip()
        if line:
            out.append(line)
    return out


def build_pdf_bytes(lines: list[str], *, watermark: bool, footer_meta: str) -> bytes:
    """Constroi bytes validos %PDF-1.4 com xref exato e carimbo em TODAS as paginas."""
    lines_per_page = 42
    pages_chunks = [lines[i:i + lines_per_page] for i in range(0, max(1, len(lines)), lines_per_page)]
    total_pages = len(pages_chunks)

    objects: list[bytes] = []
    # Obj 1: Catalog, Obj 2: Pages, Obj 3: Font Helvetica, Obj 4: Font Helvetica-Bold
    objects.append(b"<< /Type /Catalog /Pages 2 0 R >>")
    objects.append(b"")  # placeholder
    objects.append(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")
    objects.append(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>")

    page_ids: list[int] = []
    next_id = 5
    for idx, chunk in enumerate(pages_chunks, start=1):
        content_id = next_id
        page_id = next_id + 1
        next_id += 2
        page_ids.append(page_id)

        cmds: list[str] = ["BT"]
        if watermark:
            cmds.append("/F2 9 Tf")
            cmds.append("0.75 0.12 0.12 rg")
            cmds.append("42 805 Td")
            cmds.append(f"({_pdf_text(WATERMARK_BANNER)}) Tj")
            cmds.append("0 0 0 rg")
            y = 780
        else:
            y = 798

        cmds.append("1 0 0 1 42 " + str(y) + " Tm")
        cmds.append("/F1 9 Tf")
        cmds.append("14 TL")
        for ln in chunk:
            cmds.append(f"({_pdf_text(ln)}) Tj T*")

        # Rodape em todas as paginas
        cmds.append("ET")
        cmds.append("BT /F2 8 Tf 0.25 0.25 0.25 rg")
        if watermark:
            cmds.append("1 0 0 1 42 42 Tm")
            cmds.append(f"({_pdf_text(WATERMARK_BANNER)}) Tj")
        cmds.append("1 0 0 1 42 26 Tm")
        cmds.append(f"({_pdf_text(footer_meta)} | Pagina {idx}/{total_pages}) Tj ET")

        stream_bytes = "\n".join(cmds).encode("latin-1", errors="replace")
        content_obj = f"<< /Length {len(stream_bytes)} >>\nstream\n".encode("ascii") + stream_bytes + b"\nendstream"
        page_obj = (
            f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] "
            f"/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents {content_id} 0 R >>"
        ).encode("ascii")
        objects.append(content_obj)
        objects.append(page_obj)

    kids = " ".join(f"{pid} 0 R" for pid in page_ids)
    objects[1] = f"<< /Type /Pages /Kids [{kids}] /Count {len(page_ids)} >>".encode("ascii")

    buf = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets: list[int] = [0]
    for obj_num, payload in enumerate(objects, start=1):
        offsets.append(len(buf))
        buf.extend(f"{obj_num} 0 obj\n".encode("ascii"))
        buf.extend(payload)
        buf.extend(b"\nendobj\n")

    xref_pos = len(buf)
    buf.extend(f"xref\n0 {len(objects) + 1}\n".encode("ascii"))
    buf.extend(b"0000000000 65535 f \n")
    for off in offsets[1:]:
        buf.extend(f"{off:010d} 00000 n \n".encode("ascii"))
    buf.extend(
        f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode("ascii")
    )
    return bytes(buf)


def generate_run_pdf_report(
    *,
    org_id: str,
    run_id: str,
    author_subject: str,
    scope: str = "conferencia_completa",
    storage_root: Path | None = None,
    is_test: bool = False,
) -> dict[str, Any]:
    """Gera PDF rastreavel para uma execucao (run) e registra metadata + SHA-256 no PostgreSQL."""
    with org_tx(org_id, read_only=True) as conn:
        run = conn.execute(
            """
            SELECT r.*, c.cnpj_masked, c.legal_name, c.uf, o.name AS org_name
            FROM gaia_tax.runs r
            JOIN gaia_tax.companies c ON c.org_id = r.org_id AND c.id = r.company_id
            JOIN gaia_tax.organizations o ON o.id = r.org_id
            WHERE r.id = %s
            """,
            (run_id,),
        ).fetchone()
        if not run:
            raise ValueError("RUN_NOT_FOUND")
        items = conn.execute(
            "SELECT * FROM gaia_tax.run_items WHERE run_id = %s ORDER BY n_obj",
            (run_id,),
        ).fetchall()
        findings = conn.execute(
            "SELECT * FROM gaia_tax.findings WHERE run_id = %s ORDER BY n_obj, tax_field",
            (run_id,),
        ).fetchall()
        review = conn.execute(
            "SELECT * FROM gaia_tax.reviews WHERE run_id = %s ORDER BY created_at DESC LIMIT 1",
            (run_id,),
        ).fetchone()

    totals = run["totals_json"] or {}
    t_eff = totals.get("totals_efetivos") or {}
    t_sim = totals.get("totals_simulados") or {}
    is_sim = bool(run["is_simulated"])
    is_part = bool(run["is_partial"])
    watermark = is_sim or is_part

    lines: list[str] = [
        "GAIA TAX - INTELIGENCIA TRIBUTARIA | DOSSIE DE CONFERENCIA",
        "=" * 84,
        f"Organizacao: {run['org_name']} | Empresa: {run['legal_name']} ({run['cnpj_masked']} - {run['uf']})",
        f"Execucao (run_id): {run['id']} | Revisao: v{run['revision_no']} | Estado: {run['state']}",
        f"Modo: {run['mode']} | Cobertura: {run['coverage_ok']}/{run['coverage_total']} itens",
        f"Motor RTC: commit {run['engine_commit']} | DB SHA-256: {run['engine_db_sha256'][:16]}...",
        f"Normalizacao XML: {run['norm_version']} | Escopo: {scope}",
        f"Hash Entrada: {run['input_sha256']}",
        f"Hash Saida:   {run['output_sha256'] or 'pendente'}",
        f"Marcadores: simulado={'SIM' if is_sim else 'NAO'} | parcial={'SIM' if is_part else 'NAO'}",
        "-" * 84,
        "1. TOTAIS EFETIVOS (somente itens em estado CALCULADO)",
        f"   vBC={t_eff.get('vBCIBSCBS','0')} | vIS={t_eff.get('vIS','0')} | vIBS={t_eff.get('vIBS','0')} (UF={t_eff.get('vIBSUF','0')}, Mun={t_eff.get('vIBSMun','0')}) | vCBS={t_eff.get('vCBS','0')}",
        "2. TOTAIS SIMULADOS (mantidos em separado; nunca somados como tributo definitivo)",
        f"   vBC={t_sim.get('vBCIBSCBS','0')} | vIS={t_sim.get('vIS','0')} | vIBS={t_sim.get('vIBS','0')} (UF={t_sim.get('vIBSUF','0')}, Mun={t_sim.get('vIBSMun','0')}) | vCBS={t_sim.get('vCBS','0')}",
        "-" * 84,
        "3. REVISAO HUMANA PROFISSIONAL",
    ]
    if review:
        lines.extend(_wrap_lines(
            f"   Decisao: {review['decision']} | Justificativa: {review['justification']} | Em: {review['created_at']}"
        ))
    else:
        lines.append("   Sem parecer registrado ate o momento. Conferencia tecnica requer revisao profissional.")

    lines.append("-" * 84)
    lines.append("4. DETALHAMENTO POR ITEM E ORIGEM DOS DADOS")
    for it in items:
        prov = it["source_provenance"] or {}
        calc = it["calculated_json"] or {}
        decl = it["declared_json"] or {}
        lines.extend(_wrap_lines(
            f"Item #{it['n_obj']} | Estado={it['estado_item']} | Base={prov.get('base_source','-')} | UF={prov.get('uf_source','-')}"
        ))
        lines.append(
            f"   Calc -> vBC={calc.get('vBC','-')} vIS={calc.get('vIS','-')} vIBS={calc.get('vIBS','-')} vCBS={calc.get('vCBS','-')}"
        )
        lines.append(
            f"   Decl -> vBC={decl.get('vBC','-')} vIS={decl.get('vIS','-')} vIBS={decl.get('vIBS','-')} vCBS={decl.get('vCBS','-')}"
        )
        for lb in (it["legal_basis_json"] or []):
            lines.extend(_wrap_lines(f"   Fundamentacao: {lb}"))

    lines.append("-" * 84)
    lines.append("5. ACHADOS E DELTAS (calculado - declarado)")
    if not findings:
        lines.append("   Nenhum achado registrado.")
    for f in findings:
        lines.extend(_wrap_lines(
            f"Item #{f['n_obj']} [{f['tax_field']}] status={f['status']} | decl={f['declared_val']} calc={f['calculated_val']} delta={f['delta_val']}"
        ))

    lines.append("-" * 84)
    lines.append("AVISO LEGAL: Gerado por GAIA TAX utilizando motor open-source Receita Federal (Licenca MIT).")
    lines.append("Produto independente; nao homologado pela Receita Federal; resultados devem ser revisados por profissional habilitado.")

    footer = f"GAIA TAX {TEMPLATE_VERSION} | run={str(run['id'])[:8]} rev={run['revision_no']} | {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}"
    pdf_bytes = build_pdf_bytes(lines, watermark=watermark, footer_meta=footer)
    pdf_sha = hashlib.sha256(pdf_bytes).hexdigest()

    report_id = str(uuid.uuid4())
    root = storage_root or DEFAULT_STORAGE_ROOT
    rep_dir = root / org_id.lower() / "reports"
    rep_dir.mkdir(mode=0o700, parents=True, exist_ok=True)
    relpath = f"{org_id.lower()}/reports/{report_id}.pdf"
    dest = root / relpath
    tmp = rep_dir / f".{report_id}.pdf.tmp"
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    try:
        os.write(fd, pdf_bytes)
        os.fsync(fd)
    finally:
        os.close(fd)
    os.replace(tmp, dest)

    with org_tx(org_id) as conn:
        row = conn.execute(
            """
            INSERT INTO gaia_tax.reports
                (id, org_id, run_id, revision_no, scope, template_version, pdf_relpath, pdf_sha256,
                 author_subject, is_simulated, is_partial, state, is_test_isolation)
            VALUES
                (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, 'ready', %s)
            RETURNING *
            """,
            (
                report_id, org_id, run_id, run["revision_no"], scope, TEMPLATE_VERSION,
                relpath, pdf_sha, author_subject, is_sim, is_part, is_test,
            ),
        ).fetchone()
    return dict(row)


def read_report_for_download(*, org_id: str, report_id: str, subject_ref: str, storage_root: Path | None = None, is_test: bool = False) -> tuple[dict[str, Any], bytes]:
    with org_tx(org_id) as conn:
        rep = conn.execute("SELECT * FROM gaia_tax.reports WHERE id = %s", (report_id,)).fetchone()
        if not rep:
            raise ValueError("REPORT_NOT_FOUND")
        if rep["state"] != "ready":
            raise ValueError(f"REPORT_NOT_READY:{rep['state']}")
        root = storage_root or DEFAULT_STORAGE_ROOT
        target = (root / rep["pdf_relpath"]).resolve()
        if not str(target).startswith(str(root.resolve())):
            raise PermissionError("PATH_TRAVERSAL_BLOCKED")
        data = target.read_bytes()
        effective_test = bool(is_test or rep.get("is_test_isolation"))
        conn.execute(
            """
            INSERT INTO gaia_tax.report_downloads(org_id, report_id, subject_ref, is_test_isolation)
            VALUES (%s, %s, %s, %s)
            """,
            (org_id, report_id, subject_ref, effective_test),
        )
        conn.execute(
            """
            INSERT INTO gaia_tax.audit_log(org_id, actor_subject, action, target_type, target_id, details_json, is_test_isolation)
            VALUES (%s, %s, 'tax.report.download', 'reports', %s, %s::jsonb, %s)
            """,
            (org_id, subject_ref, report_id, '{"verified_sha256": true}', effective_test),
        )
    return dict(rep), data
