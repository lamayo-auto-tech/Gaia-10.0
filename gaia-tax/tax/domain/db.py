"""Acesso transacional seguro ao PostgreSQL com RLS estrito por organizacao."""
from contextlib import contextmanager
import os
from typing import Iterator
import psycopg
from psycopg.rows import dict_row

from tax.domain.types import is_uuid

PG_DSN = os.environ.get("GAIA_TAX_PG_DSN", "dbname=gaia_nemisis user=gaia_tax_app host=/var/run/postgresql")


def _open_conn(dsn: str | None = None) -> psycopg.Connection:
    conn = psycopg.connect(dsn or PG_DSN, row_factory=dict_row, autocommit=False)
    conn.execute("SET statement_timeout = '15000'")
    return conn


@contextmanager
def org_tx(org_id: str, dsn: str | None = None, read_only: bool = False) -> Iterator[psycopg.Connection]:
    """Abre transacao com escopo isolado via SET LOCAL app.current_org_id (sem vazamento entre chamadas)."""
    if not is_uuid(org_id):
        raise ValueError("INVALID_ORG_ID")
    conn = _open_conn(dsn)
    try:
        with conn.cursor() as cur:
            if read_only:
                cur.execute("SET LOCAL TRANSACTION READ ONLY")
            cur.execute("SELECT set_config('app.current_org_id', %s, true)", (org_id.lower(),))
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


@contextmanager
def system_tx(dsn: str | None = None, read_only: bool = False) -> Iterator[psycopg.Connection]:
    """Abre transacao para tabelas globais nao-tenant (precos, inbox, prospeccao) com contexto limpo."""
    conn = _open_conn(dsn)
    try:
        with conn.cursor() as cur:
            if read_only:
                cur.execute("SET LOCAL TRANSACTION READ ONLY")
            cur.execute("SELECT set_config('app.current_org_id', '', true)")
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def is_session_revoked(token_sha256: str, dsn: str | None = None) -> bool:
    with system_tx(dsn=dsn, read_only=True) as conn:
        row = conn.execute("SELECT gaia_portal_v1.is_session_revoked(%s) AS revoked", (token_sha256,)).fetchone()
        return bool(row and row.get("revoked"))


def is_principal_admin(issuer: str, subject: str, dsn: str | None = None) -> bool:
    with system_tx(dsn=dsn, read_only=True) as conn:
        row = conn.execute(
            """
            SELECT 1 AS ok
            FROM gaia_portal_v1.admin_principals
            WHERE issuer = %s AND lower(account_subject) = lower(%s) AND enabled IS TRUE
            LIMIT 1
            """,
            (issuer, subject),
        ).fetchone()
        return bool(row)
