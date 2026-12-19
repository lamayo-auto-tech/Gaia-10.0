"""Behavior tests for chat fallbacks; no database, network or paid model access."""
import ast
import json
import logging
import os
import re
import threading
import time
import unittest
import urllib.request
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

SOURCE = Path(__file__).resolve().parents[1] / 'opt-gaia-tax-app/tax/http/server.py'


def load_chat_class():
    tree = ast.parse(SOURCE.read_text())
    cls = next(n for n in tree.body if isinstance(n, ast.ClassDef) and n.name == 'TaxApplication')
    methods = {'_client_chat_fallback', '_client_chat_unavailable_reply', '_stream_client_ai_chat', '_handle_client_ai_chat'}
    cls.body = [n for n in cls.body if isinstance(n, ast.FunctionDef) and n.name in methods]
    module = ast.Module(body=[cls], type_ignores=[])
    env = dict(json=json, logging=logging, os=os, re=re, threading=threading, time=time,
               urllib=urllib, Any=object, CLIENT_CHAT_AGENTS={'SUPPORT': ('Support', 'help')},
               CLIENT_CHAT_TOTAL_BUDGET_SEC=75.0, CLIENT_CHAT_QUEUE_WAIT_SEC=8.0,
               CLIENT_CHAT_REQUEST_TIMEOUT_SEC=24.0, CLIENT_CHAT_MAX_PREDICT=192,
               OLLAMA_CHAT_MODEL='primary', OLLAMA_CHAT_URL='http://local-primary/api/chat',
               OLLAMA_CHAT_FALLBACK_URL='http://local-fallback/api/chat',
               SPOT_OLLAMA_URL='http://spot/api/chat', SPOT_OLLAMA_MODEL='spot',
               TAX_CHAT_SLOT=threading.Semaphore(1), _LOCAL_OPENER=Mock(),
               _spot_ollama_reachable=Mock(return_value=False), _tax_sec_bridge=lambda: None,
               TAX_AUDIT_LOG_PATH='/unused', _CHAT_LOCK=threading.Lock(), _CHAT_BUCKETS={},
               CLIENT_CHAT_WINDOW_SEC=60, CLIENT_CHAT_MAX_REQ=100)
    exec(compile(ast.fix_missing_locations(module), str(SOURCE), 'exec'), env)
    return env['TaxApplication'](), env


class Response:
    def __init__(self, content):
        self.lines = [json.dumps({'message': {'content': content}, 'done': True}).encode()]
    def __iter__(self):
        return iter(self.lines)
    def close(self):
        pass


class TestClientChatFallback(unittest.TestCase):
    def setUp(self):
        self.app, self.env = load_chat_class()
        self.args = dict(subj='synthetic-test', agent='SUPPORT', agent_label='Support',
                         agent_role='help', msg='Explique os recursos disponíveis', raw_hist=[],
                         is_en=False, t0=time.monotonic())
        self.log = patch.object(logging, 'warning')
        self.warning = self.log.start()
        self.addCleanup(self.log.stop)
        self.spot = patch.dict(os.environ, {'GAIA_ENABLE_SPOT_OLLAMA': '0'})
        self.spot.start()
        self.addCleanup(self.spot.stop)
    def run_chat(self):
        return self.app._stream_client_ai_chat(**self.args)
    def assert_fallback(self, reply, meta):
        self.assertTrue(reply.strip())
        self.assertIn('orientação automática de contingência', reply)
        self.assertEqual(meta['model'], 'gaia-deterministic-fallback')
    def test_second_local_model_responds_without_spot(self):
        self.env['_LOCAL_OPENER'].open.side_effect = [OSError('synthetic'), Response('Resposta local válida.')]
        reply, meta = self.run_chat()
        self.assertEqual(reply, 'Resposta local válida.')
        self.assertEqual(meta['model'], 'pandora-one:1.5b')
        self.env['_spot_ollama_reachable'].assert_not_called()
        urls = [c.args[0].full_url for c in self.env['_LOCAL_OPENER'].open.call_args_list]
        self.assertEqual(urls, ['http://local-primary/api/chat', 'http://local-fallback/api/chat'])
    def test_empty_models_return_honest_fallback(self):
        self.env['_LOCAL_OPENER'].open.side_effect = [Response(''), Response('')]
        self.assert_fallback(*self.run_chat())
    def test_unavailable_models_return_fallback_without_sensitive_log(self):
        marker = 'synthetic-sensitive-marker'
        self.env['_LOCAL_OPENER'].open.side_effect = OSError(marker)
        self.assert_fallback(*self.run_chat())
        self.assertNotIn(marker, str(self.warning.call_args_list))
    def test_timeout_models_return_fallback(self):
        self.env['_LOCAL_OPENER'].open.side_effect = TimeoutError('synthetic')
        self.assert_fallback(*self.run_chat())
    def test_sanitizer_empty_model_output_returns_fallback(self):
        self.env['_LOCAL_OPENER'].open.return_value = Response('Resposta válida.')
        self.env['_tax_sec_bridge'] = lambda: SimpleNamespace(sanitize_markdown_output=lambda _: '', audit_event=lambda *a, **kw: None)
        self.assert_fallback(*self.run_chat())
    def test_sanitizer_empty_faq_returns_fallback(self):
        self.app._match_tax_faq = lambda *a: 'FAQ válida.'
        self.app._json = lambda status, body: (status, body)
        self.env['_tax_sec_bridge'] = lambda: SimpleNamespace(sanitize_markdown_output=lambda _: '', audit_event=lambda *a, **kw: None)
        status, body = self.app._handle_client_ai_chat({'subject': 'synthetic'}, {'message': self.args['msg']})
        self.assertEqual(status, 200)
        self.assert_fallback(body['reply'], body)
        self.env['_LOCAL_OPENER'].open.assert_not_called()
    def test_english_fallback_is_honest(self):
        self.args.update(is_en=True, msg='Explain available features')
        self.env['_LOCAL_OPENER'].open.side_effect = OSError('synthetic')
        reply, meta = self.run_chat()
        self.assertIn('not a model response', reply)
        self.assertEqual(meta['model'], 'gaia-deterministic-fallback')
    def test_cancellation_does_not_generate_reply(self):
        ev = threading.Event()
        ev.set()
        self.args['cancel_ev'] = ev
        reply, _ = self.run_chat()
        self.assertEqual(reply, '')
        self.env['_LOCAL_OPENER'].open.assert_not_called()

if __name__ == '__main__':
    unittest.main()
