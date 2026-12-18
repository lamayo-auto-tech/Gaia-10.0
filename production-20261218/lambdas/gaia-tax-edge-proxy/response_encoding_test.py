import ast
import base64
import unittest
from pathlib import Path


def load_encoder():
    source_path = Path(__file__).with_name("index.py")
    tree = ast.parse(source_path.read_text(encoding="utf-8"))
    function = next(
        node for node in tree.body
        if isinstance(node, ast.FunctionDef) and node.name == "_encode_response_body"
    )
    module = ast.Module(body=[function], type_ignores=[])
    namespace = {"base64": base64}
    exec(compile(module, str(source_path), "exec"), namespace)
    return namespace["_encode_response_body"]


encode_response_body = load_encoder()


class ResponseEncodingTests(unittest.TestCase):
    def test_translation_scripts_do_not_poll_or_observe_character_data(self):
        source = Path(__file__).with_name("index.py").read_text(encoding="utf-8")
        self.assertNotIn("setInterval(f,1000);", source)
        self.assertNotIn("characterData:true", source)

    def test_json_is_plain_utf8(self):
        body = '{"ok":true,"job_id":"0123456789abcdef0123456789abcdef"}'.encode()
        result, is_base64 = encode_response_body(body, "application/json; charset=utf-8")
        self.assertFalse(is_base64)
        self.assertEqual(result, body.decode("utf-8"))

    def test_text_html_is_plain_utf8(self):
        body = "<html><title>GAIA</title></html>".encode()
        result, is_base64 = encode_response_body(body, "text/html; charset=utf-8")
        self.assertFalse(is_base64)
        self.assertEqual(result, body.decode("utf-8"))

    def test_binary_pdf_remains_base64(self):
        body = b"%PDF-1.7" + bytes([0, 255])
        result, is_base64 = encode_response_body(body, "application/pdf")
        self.assertTrue(is_base64)
        self.assertEqual(base64.b64decode(result), body)

    def test_invalid_utf8_text_falls_back_to_base64(self):
        body = bytes([255, 254])
        result, is_base64 = encode_response_body(body, "application/json")
        self.assertTrue(is_base64)
        self.assertEqual(base64.b64decode(result), body)


if __name__ == "__main__":
    unittest.main()
