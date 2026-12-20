import ast
import base64
import unittest
from pathlib import Path


def load_decoder():
    source_path = Path(__file__).with_name("index.py")
    tree = ast.parse(source_path.read_text(encoding="utf-8"))
    function = next(
        node for node in tree.body
        if isinstance(node, ast.FunctionDef) and node.name == "_gaia_decode_text_response"
    )
    module = ast.Module(body=[function], type_ignores=[])
    namespace = {"_gaia_b64_final": base64}
    exec(compile(module, str(source_path), "exec"), namespace)
    return namespace["_gaia_decode_text_response"]


decode_response = load_decoder()


class LambdaResponseEncodingTests(unittest.TestCase):
    def test_json_utf8_is_decoded_and_flag_cleared(self):
        body = base64.b64encode('{"ok":true,"message":"Olá"}'.encode()).decode()
        result = decode_response({
            "statusCode": 200,
            "headers": {"content-type": "application/json; charset=utf-8", "content-length": "40"},
            "body": body,
            "isBase64Encoded": True,
        })
        self.assertEqual(result["body"], '{"ok":true,"message":"Olá"}')
        self.assertFalse(result["isBase64Encoded"])
        self.assertFalse(any(k.lower() == "content-length" for k in result["headers"]))

    def test_html_utf8_is_decoded(self):
        original = "<html><body>GAIA TAX</body></html>"
        result = decode_response({
            "headers": {"Content-Type": "text/html; charset=utf-8"},
            "body": base64.b64encode(original.encode()).decode(),
            "isBase64Encoded": True,
        })
        self.assertEqual(result["body"], original)
        self.assertFalse(result["isBase64Encoded"])

    def test_binary_payload_remains_base64(self):
        original = b"%PDF-1.7\\x00\\xff"
        encoded = base64.b64encode(original).decode()
        result = decode_response({
            "headers": {"content-type": "application/pdf"},
            "body": encoded,
            "isBase64Encoded": True,
        })
        self.assertEqual(result["body"], encoded)
        self.assertTrue(result["isBase64Encoded"])

    def test_invalid_utf8_text_remains_base64(self):
        original = bytes([255, 254])
        encoded = base64.b64encode(original).decode()
        result = decode_response({
            "headers": {"content-type": "application/json"},
            "body": encoded,
            "isBase64Encoded": True,
        })
        self.assertEqual(result["body"], encoded)
        self.assertTrue(result["isBase64Encoded"])


if __name__ == "__main__":
    unittest.main()
