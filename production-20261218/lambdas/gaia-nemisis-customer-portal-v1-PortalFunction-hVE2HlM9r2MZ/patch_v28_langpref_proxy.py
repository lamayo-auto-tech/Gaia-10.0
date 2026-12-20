#!/usr/bin/env python3
"""Create an isolated candidate for the deployed customer-portal Lambda.

This patch is deliberately pinned to the exact deployed source SHA-256.
It changes only the V28 /gaia-lang-pref.js interception. V29, V30 and the
final HEAD mirror remain byte-for-byte intact.
"""
from __future__ import annotations

import argparse
import ast
import hashlib
from pathlib import Path

EXPECTED_SOURCE_SHA256 = "281bc4b1a437600452bfb3303fde343e121a64b335d448800346911150fa3bd9"
LEGACY_RETURN = """        return {'statusCode':200,'headers':{'Content-Type':'application/javascript; charset=utf-8','Cache-Control':'no-store, no-cache, must-revalidate'},'body':_GAIA_V28_LANGPREF}"""
PROXY_RETURN = """        # Reuse the existing V6 private-asset proxy instead of serving the
        # embedded 43 KB V28 copy. Adding the version to the internal path
        # intentionally activates V6's already-tested proxy route.
        _proxy_event = dict(event)
        _proxy_path = path + '?v=20261217v6'
        _proxy_event['rawPath'] = _proxy_path
        _proxy_event['path'] = _proxy_path
        _proxy_context = _proxy_event.get('requestContext')
        if isinstance(_proxy_context, dict):
            _proxy_context = dict(_proxy_context)
            _proxy_http = _proxy_context.get('http')
            if isinstance(_proxy_http, dict):
                _proxy_http = dict(_proxy_http)
                _proxy_http['path'] = _proxy_path
                _proxy_context['http'] = _proxy_http
            _proxy_event['requestContext'] = _proxy_context
        try:
            _proxy_response = _GAIA_V28_PREV(_proxy_event, context)
            _proxy_body = _proxy_response.get('body') if isinstance(_proxy_response, dict) else None
            if (isinstance(_proxy_response, dict)
                    and _proxy_response.get('statusCode') == 200
                    and not _proxy_response.get('isBase64Encoded')
                    and isinstance(_proxy_body, str)
                    and 0 < len(_proxy_body.encode('utf-8')) < 20000):
                _proxy_response = dict(_proxy_response)
                _proxy_headers = dict(_proxy_response.get('headers') or {})
                _proxy_headers['Content-Type'] = 'application/javascript; charset=utf-8'
                _proxy_headers['Cache-Control'] = 'no-store, no-cache, must-revalidate'
                _proxy_response['headers'] = _proxy_headers
                return _proxy_response
        except Exception:
            pass
        # Keep the current embedded response as a safe fallback if the
        # private asset origin is unavailable. Never break the existing route.
        return {'statusCode':200,'headers':{'Content-Type':'application/javascript; charset=utf-8','Cache-Control':'no-store, no-cache, must-revalidate'},'body':_GAIA_V28_LANGPREF}"""

def patch(source: str) -> str:
    actual = hashlib.sha256(source.encode("utf-8")).hexdigest()
    if actual != EXPECTED_SOURCE_SHA256:
        raise SystemExit(f"Refusing unknown Lambda source: {actual}")
    count = source.count(LEGACY_RETURN)
    if count != 1:
        raise SystemExit(f"Expected exactly one V28 interception, found {count}")
    candidate = source.replace(LEGACY_RETURN, PROXY_RETURN, 1)
    ast.parse(candidate)
    for marker in ("_GAIA_V29_PREV=handler", "_GAIA_V30_PREV=handler",
                   "_gaia_head_orig_handler = handler", "# --- gaia-head-mirror-20261218 END ---"):
        if source.count(marker) != candidate.count(marker):
            raise SystemExit(f"Unexpected change to protected marker: {marker}")
    if candidate.count("_GAIA_V28_LANGPREF") != source.count("_GAIA_V28_LANGPREF"):
        raise SystemExit("Embedded fallback unexpectedly changed")
    return candidate

def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    source = args.source.read_text(encoding="utf-8")
    candidate = patch(source)
    args.output.write_text(candidate, encoding="utf-8")
    print("source_sha256=" + hashlib.sha256(source.encode()).hexdigest())
    print("candidate_sha256=" + hashlib.sha256(candidate.encode()).hexdigest())
    print("source_bytes=" + str(len(source.encode())))
    print("candidate_bytes=" + str(len(candidate.encode())))
    print("python_ast=PASS")
    print("protected_V29_V30_HEAD=PASS")

if __name__ == "__main__":
    main()
