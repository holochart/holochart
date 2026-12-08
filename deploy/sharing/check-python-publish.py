"""Publish and delete one synthetic chart through the loopback staging ingress."""

import json
import sys
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
from uuid import uuid4

from holochart import share


def open_response(url, *, method="GET", token=None):
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    return urlopen(Request(url, method=method, headers=headers), timeout=15)


def main(site):
    url = urlsplit(site)
    if url.scheme != "http" or url.hostname != "127.0.0.1" or url.path != "/holochart":
        raise ValueError("Use the local sharing smoke's loopback site.")

    title = f"Python stage fixture {uuid4()}"
    figure = {
        "data": [{"type": "bar", "x": ["Apr", "May"], "y": [2, 5]}],
        "layout": {"title": {"text": title}},
    }
    endpoint = f"{site}/api/shares"
    with patch("builtins.input", return_value="") as prompt:
        try:
            share(figure, publish=True, endpoint=endpoint)
        except RuntimeError as error:
            assert "Nothing was uploaded" in str(error)
        else:
            raise AssertionError("A blank reply must cancel publication.")
    assert "Anyone with the link" in prompt.call_args.args[0]

    with patch("builtins.input", return_value="yes"):
        published = share(figure, publish=True, endpoint=endpoint)
    assert published.delete_token
    record = f"{endpoint}/{published.rsplit('/', 1)[-1]}"
    preview = f"{published}/preview.png"
    try:
        with open_response(record) as response:
            restored = json.load(response)["payload"]["figure"]
            assert restored["data"] == figure["data"]
            assert restored["layout"]["title"]["text"] == title
        with open_response(preview) as response:
            assert response.headers.get_content_type() == "image/png"
            assert response.read(8) == b"\x89PNG\r\n\x1a\n"
    finally:
        with open_response(record, method="DELETE", token=published.delete_token) as response:
            assert response.status == 204

    for route in (published, record, preview):
        try:
            with open_response(route) as response:
                raise AssertionError(f"Deleted route returned HTTP {response.status}")
        except HTTPError as error:
            with error:
                assert error.code == 410
                assert error.headers.get("Cache-Control") == "no-store"


if __name__ == "__main__":
    main(sys.argv[1])
