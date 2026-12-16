import base64
import json
import struct
import threading
import zlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

import numpy as np
import pytest

import holochart


def test_share_has_no_request_and_preserves_numpy_bytes():
    figure = {"data": [{"type": "bar", "y": np.array([7.5, -2.0], dtype="<f4")}]}
    url = holochart.share(figure, viewer="https://charts.example/base/v/#old")
    parsed = urlsplit(url)
    assert parsed.path == "/base/v/"
    assert parsed.fragment.startswith("hc1.")
    encoded = parsed.fragment[4:]
    body = zlib.decompress(base64.urlsafe_b64decode(encoded + "=" * (-len(encoded) % 4)))
    size = struct.unpack(">I", body[:4])[0]
    header = json.loads(body[4:4 + size])
    assert header["payload"]["figure"]["data"][0]["y"] == {"dtype": "f4", "bdata": None}
    assert header["buffers"] == [{"path": ["data", 0, "y"], "size": 8}]
    assert struct.unpack("<ff", body[4 + size:]) == (7.5, -2.0)


def test_publish_cancellation_happens_before_request(monkeypatch):
    import urllib.request

    monkeypatch.setattr("builtins.input", lambda prompt: "no")
    monkeypatch.setattr(urllib.request, "build_opener", lambda *args: pytest.fail("unexpected upload"))
    with pytest.raises(RuntimeError, match="Nothing was uploaded"):
        holochart.share({"data": []}, publish=True)


def test_publish_contacts_a_real_local_endpoint_after_consent(monkeypatch):
    requests = []
    chart_id = "a" * 43
    token = "b" * 43

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):
            requests.append((self.path, json.loads(self.rfile.read(int(self.headers["Content-Length"])))))
            body = json.dumps({
                "id": chart_id, "url": f"/holochart/c/{chart_id}", "deleteToken": token,
            }).encode()
            self.send_response(201)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *_args):
            pass

    with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
        origin = f"http://127.0.0.1:{server.server_port}"
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()

        def confirm(prompt):
            assert not requests
            assert "Anyone with the link" in prompt
            return "yes"

        monkeypatch.setattr("builtins.input", confirm)
        try:
            url = holochart.share({"data": [{"y": [3, 1]}]}, publish=True, endpoint=origin + "/holochart/api/shares")
        finally:
            server.shutdown()
            thread.join()
    assert str(url) == origin + f"/holochart/c/{chart_id}"
    assert url.delete_token == token
    assert token not in repr(url)
    assert requests == [("/holochart/api/shares", {
        "confirmPublic": True,
        "payload": {"v": 1, "holochart": holochart.npm_version, "figure": {"data": [{"y": [3, 1]}]}},
    })]
