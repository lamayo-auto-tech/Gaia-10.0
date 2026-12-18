"""Processador assincrono de runs/lotes NF-e 55 com FOR UPDATE SKIP LOCKED e controle de cota."""
import hashlib
import json
import os
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from tax.billing.quota import QuotaManager
from tax.domain.db import org_tx, system_tx
from tax.domain.types import dec_str, sanitize_log_text
from tax.import_xml.nfe55 import (
    DEFAULT_STORAGE_ROOT,
    NORM_VERSION,
    compute_field_deltas,
    validate_and_parse_nfe55,
)
from tax.rtc.adapter import ContractValidationError, EngineUnavailableError, RtcAdapter


def _load_manifest_meta() -> tuple[str, str]:
    manifest_path = Path(os.environ.get("GAIA_TAX_MANIFEST", "/opt/gaia-tax/app/upstream-manifest.json"))
    if manifest_path.is_file():
        try:
            data = json.loads(manifest_path.read_text(encoding="utf-8"))
            reg = data.get("regular") or {}
            return str(reg.get("commit") or "0d4b073da96db8d015e50736d1552bbc7623224e"), str(reg.get("db_sha256") or "unknown")
        except Exception:
            pass
    return "0d4b073da96db8d015e50736d1552bbc7623224e", "f7abb49befc62a81f09164b5942e0f1cff9c0f18ecd0cfe3e7b34c8312221230"


def execute_manual_run(
    *,
    org_id: str,
    company_id: str,
    actor_subject: str,
    operation: dict[str, Any],
    mode: str = "observabilidade",
    usage_idem_key: str,
    adapter: RtcAdapter | None = None,
    quota_mgr: QuotaManager | None = None,
    parent_run_id: str | None = None,
    is_test: bool = False,
) -> dict[str, Any]:
    """Executa simulacao manual via RtcAdapter reservando cota e confirmando somente em sucesso."""
    rtc = adapter or RtcAdapter()
    qm = quota_mgr or QuotaManager()
    eng_commit, db_sha = _load_manifest_meta()

    validated = rtc.validate_operation_payload(operation)
    in_bytes = json.dumps(validated, sort_keys=True, default=str).encode("utf-8")
    in_sha = hashlib.sha256(in_bytes).hexdigest()

    reservation = qm.reserve(
        org_id=org_id,
        usage_kind="manual",
        units=1,
        usage_idem_key=usage_idem_key,
        is_test=is_test,
    )
    run_id = str(uuid.uuid4())
    with org_tx(org_id) as conn:
        rev_no = 1
        if parent_run_id:
            prev = conn.execute("SELECT revision_no FROM gaia_tax.runs WHERE id = %s", (parent_run_id,)).fetchone()
            if prev:
                rev_no = int(prev["revision_no"]) + 1
        conn.execute(
            """
            INSERT INTO gaia_tax.runs
                (id, org_id, company_id, revision_no, parent_run_id, mode, state, input_sha256,
                 norm_version, engine_commit, engine_db_sha256, created_by, entitlement_id, usage_idem_key, is_test_isolation)
            VALUES
                (%s, %s, %s, %s, %s, %s, 'processing', %s, %s, %s, %s, %s, %s, %s, %s)
            """,
            (
                run_id, org_id, company_id, rev_no, parent_run_id, mode, in_sha,
                NORM_VERSION, eng_commit, db_sha, actor_subject, reservation["entitlement_id"], usage_idem_key, is_test,
            ),
        )

    try:
        res = rtc.calculate(validated, mode=mode, deadline=10.0)
    except EngineUnavailableError as exc:
        qm.release(org_id=org_id, usage_idem_key=usage_idem_key, usage_kind="manual")
        with org_tx(org_id) as conn:
            conn.execute(
                "UPDATE gaia_tax.runs SET state = 'paused_engine_unavailable', error_summary = %s, updated_at = now() WHERE id = %s",
                (sanitize_log_text(exc)[:240], run_id),
            )
        raise
    except Exception as exc:
        qm.release(org_id=org_id, usage_idem_key=usage_idem_key, usage_kind="manual")
        with org_tx(org_id) as conn:
            conn.execute(
                "UPDATE gaia_tax.runs SET state = 'failed', error_summary = %s, updated_at = now() WHERE id = %s",
                (sanitize_log_text(exc)[:240], run_id),
            )
        raise

    out_sha = hashlib.sha256(json.dumps(res, sort_keys=True).encode("utf-8")).hexdigest()
    final_state = "partial" if res.get("is_partial") else "completed"
    totals_json = {
        "totals_efetivos": res.get("totals_efetivos") or {},
        "totals_simulados": res.get("totals_simulados") or {},
        "totals_engine": res.get("totals_engine") or {},
        "warning_dados_simulados": res.get("warning_dados_simulados"),
    }

    with org_tx(org_id) as conn:
        for it in res.get("items") or []:
            conn.execute(
                """
                INSERT INTO gaia_tax.run_items
                    (org_id, run_id, n_obj, n_item, estado_item, source_provenance,
                     declared_json, calculated_json, delta_json, errors_json, warnings_json, legal_basis_json, is_test_isolation)
                VALUES
                    (%s, %s, %s, %s, %s, %s::jsonb, '{}'::jsonb, %s::jsonb, '{}'::jsonb, %s::jsonb, %s::jsonb, %s::jsonb, %s)
                """,
                (
                    org_id, run_id, it["n_obj"], str(it["n_obj"]), it["estado_item"],
                    json.dumps({"origem": "entrada_manual"}), json.dumps(it["calculated"]),
                    json.dumps(it["errors"]), json.dumps(it["avisos"]), json.dumps(it["legal_basis"]), is_test,
                ),
            )
        run_row = conn.execute(
            """
            UPDATE gaia_tax.runs
            SET state = %s, output_sha256 = %s, totals_json = %s::jsonb,
                is_simulated = %s, is_partial = %s, coverage_ok = %s, coverage_total = %s, updated_at = now()
            WHERE id = %s
            RETURNING *
            """,
            (
                final_state, out_sha, json.dumps(totals_json),
                bool(res.get("is_simulated")), bool(res.get("is_partial")),
                int(res.get("coverage_ok") or 0), int(res.get("coverage_total") or 0), run_id,
            ),
        ).fetchone()

    qm.confirm(org_id=org_id, usage_idem_key=usage_idem_key, usage_kind="manual", run_id=run_id)
    out = dict(run_row)
    out["items"] = res.get("items") or []
    return out


def process_queued_xml_run(
    *,
    org_id: str,
    run_id: str,
    adapter: RtcAdapter | None = None,
    quota_mgr: QuotaManager | None = None,
    storage_root: Path | None = None,
) -> dict[str, Any]:
    """Processa 1 run de documento NF-e 55 em fila aplicando RtcAdapter + diff item a item."""
    rtc = adapter or RtcAdapter()
    qm = quota_mgr or QuotaManager()
    root = storage_root or DEFAULT_STORAGE_ROOT

    with org_tx(org_id) as conn:
        run = conn.execute(
            """
            SELECT r.*, d.storage_relpath, d.file_sha256, d.is_test_isolation AS doc_test
            FROM gaia_tax.runs r
            JOIN gaia_tax.documents d ON d.id = r.document_id
            WHERE r.id = %s AND r.state = 'queued'
            FOR UPDATE OF r SKIP LOCKED
            """,
            (run_id,),
        ).fetchone()
        if not run:
            return {"skipped": True, "run_id": run_id}
        conn.execute("UPDATE gaia_tax.runs SET state = 'processing', updated_at = now() WHERE id = %s", (run_id,))

    raw_bytes = (root / run["storage_relpath"]).read_bytes()
    parsed = validate_and_parse_nfe55(raw_bytes)
    is_test = bool(run["is_test_isolation"])

    # Monta operacao enviavel apenas para itens com CST & cClassTrib presentes; marca pendentes como nao_classificado
    send_items = []
    pending_items = []
    for item in parsed["items"]:
        if item["pending_classification"]:
            pending_items.append(item)
        else:
            send_items.append(item["engine_item"])

    if not send_items:
        with org_tx(org_id) as conn:
            for item in pending_items:
                conn.execute(
                    """
                    INSERT INTO gaia_tax.run_items
                        (org_id, run_id, n_obj, n_item, estado_item, source_provenance, declared_json, calculated_json, delta_json, is_test_isolation)
                    VALUES (%s, %s, %s, %s, 'INCONSISTENCIA_ENTRADA', %s::jsonb, %s::jsonb, '{}'::jsonb, '{}'::jsonb, %s)
                    """,
                    (org_id, run_id, item["n_obj"], str(item["n_obj"]), json.dumps(item["provenance"]), json.dumps(item["declared"]), is_test),
                )
            row = conn.execute(
                """
                UPDATE gaia_tax.runs
                SET state = 'partial', is_partial = true, coverage_ok = 0, coverage_total = %s,
                    error_summary = 'CST_OU_CCLASSTRIB_AUSENTES_NAO_INFERIDOS', updated_at = now()
                WHERE id = %s RETURNING *
                """,
                (len(parsed["items"]), run_id),
            ).fetchone()
        if run["usage_idem_key"]:
            qm.confirm(org_id=org_id, usage_idem_key=run["usage_idem_key"], usage_kind="xml", run_id=run_id)
        return dict(row)

    op = dict(parsed["operation_meta"])
    op["itens"] = send_items

    try:
        res = rtc.calculate(op, mode=run["mode"], deadline=12.0)
    except EngineUnavailableError as exc:
        if run["usage_idem_key"]:
            qm.release(org_id=org_id, usage_idem_key=run["usage_idem_key"], usage_kind="xml")
        with org_tx(org_id) as conn:
            conn.execute(
                "UPDATE gaia_tax.runs SET state = 'paused_engine_unavailable', error_summary = %s, updated_at = now() WHERE id = %s",
                (sanitize_log_text(exc)[:240], run_id),
            )
            if run["batch_id"]:
                conn.execute(
                    "UPDATE gaia_tax.batches SET status = 'paused_engine_unavailable', updated_at = now() WHERE id = %s",
                    (run["batch_id"],),
                )
        raise

    by_nobj = {it["n_obj"]: it for it in (res.get("items") or [])}
    out_sha = hashlib.sha256(json.dumps(res, sort_keys=True).encode("utf-8")).hexdigest()
    any_partial = bool(res.get("is_partial")) or bool(pending_items)
    final_state = "partial" if any_partial else "completed"
    totals_json = {
        "totals_efetivos": res.get("totals_efetivos") or {},
        "totals_simulados": res.get("totals_simulados") or {},
        "totals_engine": res.get("totals_engine") or {},
        "warning_dados_simulados": res.get("warning_dados_simulados"),
    }

    with org_tx(org_id) as conn:
        for src_it in parsed["items"]:
            n_obj = src_it["n_obj"]
            calc_it = by_nobj.get(n_obj)
            if src_it["pending_classification"] or not calc_it:
                est = "INCONSISTENCIA_ENTRADA"
                calc_vals: dict[str, Any] = {}
                errs = ["CST ou cClassTrib ausentes no XML; classificacao nao inferida automaticamente."]
                warns: list[Any] = []
                legal: list[str] = []
            else:
                est = calc_it["estado_item"]
                calc_vals = calc_it["calculated"]
                errs = calc_it["errors"]
                warns = calc_it["avisos"]
                legal = calc_it["legal_basis"]

            deltas = compute_field_deltas(src_it["declared"], calc_vals, est, legal)
            delta_map = {d["tax_field"]: d for d in deltas}
            conn.execute(
                """
                INSERT INTO gaia_tax.run_items
                    (org_id, run_id, n_obj, n_item, estado_item, source_provenance,
                     declared_json, calculated_json, delta_json, errors_json, warnings_json, legal_basis_json, is_test_isolation)
                VALUES (%s, %s, %s, %s, %s, %s::jsonb, %s::jsonb, %s::jsonb, %s::jsonb, %s::jsonb, %s::jsonb, %s::jsonb, %s)
                """,
                (
                    org_id, run_id, n_obj, str(n_obj), est, json.dumps(src_it["provenance"]),
                    json.dumps(src_it["declared"]), json.dumps(calc_vals), json.dumps(delta_map),
                    json.dumps(errs), json.dumps(warns), json.dumps(legal), is_test,
                ),
            )
            for d in deltas:
                conn.execute(
                    """
                    INSERT INTO gaia_tax.findings
                        (org_id, run_id, n_obj, tax_field, declared_val, calculated_val, delta_val, status, rule_source, is_test_isolation)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    """,
                    (org_id, run_id, n_obj, d["tax_field"], d["declared_val"], d["calculated_val"], d["delta_val"], d["status"], d["rule_source"], is_test),
                )

        conn.execute(
            "UPDATE gaia_tax.documents SET state = 'processed' WHERE id = %s",
            (run["document_id"],),
        )
        updated = conn.execute(
            """
            UPDATE gaia_tax.runs
            SET state = %s, output_sha256 = %s, totals_json = %s::jsonb,
                is_simulated = %s, is_partial = %s, coverage_ok = %s, coverage_total = %s, updated_at = now()
            WHERE id = %s RETURNING *
            """,
            (
                final_state, out_sha, json.dumps(totals_json),
                bool(res.get("is_simulated")), any_partial,
                int(res.get("coverage_ok") or 0), len(parsed["items"]), run_id,
            ),
        ).fetchone()
        if run["batch_id"]:
            conn.execute(
                "UPDATE gaia_tax.batches SET status = %s, updated_at = now() WHERE id = %s",
                ("partial" if any_partial else "completed", run["batch_id"]),
            )

    if run["usage_idem_key"]:
        qm.confirm(org_id=org_id, usage_idem_key=run["usage_idem_key"], usage_kind="xml", run_id=run_id)
    return dict(updated)


def recalculate_run(
    *,
    org_id: str,
    parent_run_id: str,
    actor_subject: str,
    usage_idem_key: str,
    operation_override: dict[str, Any] | None = None,
    mode_override: str | None = None,
    adapter: RtcAdapter | None = None,
    quota_mgr: QuotaManager | None = None,
    storage_root: Path | None = None,
    is_test: bool = False,
) -> dict[str, Any]:
    """Cria nova revisao (revision_no + 1) preservando run, parecer e PDF anteriores intactos."""
    with org_tx(org_id, read_only=True) as conn:
        prev = conn.execute("SELECT * FROM gaia_tax.runs WHERE id = %s", (parent_run_id,)).fetchone()
        if not prev:
            raise ValueError("PARENT_RUN_NOT_FOUND")
    mode = mode_override or prev["mode"]
    if prev["document_id"]:
        qm = quota_mgr or QuotaManager()
        rsv = qm.reserve(org_id=org_id, usage_kind="xml", units=1, usage_idem_key=usage_idem_key, is_test=is_test)
        eng_commit, db_sha = _load_manifest_meta()
        new_id = str(uuid.uuid4())
        with org_tx(org_id) as conn:
            conn.execute(
                """
                INSERT INTO gaia_tax.runs
                    (id, org_id, company_id, batch_id, document_id, revision_no, parent_run_id, mode, state,
                     input_sha256, norm_version, engine_commit, engine_db_sha256,
                     created_by, entitlement_id, usage_idem_key, is_test_isolation)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, 'queued', %s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (
                    new_id, org_id, prev["company_id"], prev["batch_id"], prev["document_id"],
                    int(prev["revision_no"]) + 1, parent_run_id, mode, prev["input_sha256"],
                    prev["norm_version"], eng_commit, db_sha, actor_subject, rsv["entitlement_id"], usage_idem_key, is_test,
                ),
            )
        return process_queued_xml_run(
            org_id=org_id, run_id=new_id, adapter=adapter, quota_mgr=qm, storage_root=storage_root
        )
    if not operation_override:
        raise ValueError("OPERATION_REQUIRED_FOR_MANUAL_RECALC")
    return execute_manual_run(
        org_id=org_id,
        company_id=str(prev["company_id"]),
        actor_subject=actor_subject,
        operation=operation_override,
        mode=mode,
        usage_idem_key=usage_idem_key,
        adapter=adapter,
        quota_mgr=quota_mgr,
        parent_run_id=parent_run_id,
        is_test=is_test,
    )


def poll_once(adapter: RtcAdapter | None = None, quota_mgr: QuotaManager | None = None) -> dict[str, Any] | None:
    """Busca e processa no maximo 1 execucao em fila com isolamento por organizacao."""
    with system_tx(read_only=True) as conn:
        nxt = conn.execute("SELECT org_id, run_id FROM gaia_tax.peek_queued_run()").fetchone()
    if not nxt or not nxt.get("run_id"):
        return None
    return process_queued_xml_run(
        org_id=str(nxt["org_id"]),
        run_id=str(nxt["run_id"]),
        adapter=adapter,
        quota_mgr=quota_mgr,
    )


def run_worker_loop(poll_interval_s: float = 2.0) -> None:
    import signal
    import time

    stop = False

    def _on_sig(_sig: int, _frame: Any) -> None:
        nonlocal stop
        stop = True

    signal.signal(signal.SIGTERM, _on_sig)
    signal.signal(signal.SIGINT, _on_sig)
    rtc = RtcAdapter()
    qm = QuotaManager()
    while not stop:
        try:
            did = poll_once(adapter=rtc, quota_mgr=qm)
            if did is not None:
                continue
        except Exception as exc:
            print(f"[gaia-tax-worker] erro_ciclo: {sanitize_log_text(exc)}", flush=True)
        time.sleep(poll_interval_s)


if __name__ == "__main__":
    run_worker_loop()
