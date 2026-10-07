import io
import json
import os
import threading
import unittest
from unittest.mock import patch
from http.server import ThreadingHTTPServer
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from backend.server import Handler
from ai import coach


def request_data(**overrides):
    return {"location": "Cafe", "difficulty": "Beginner", "stage": "order", "summary": "latte",
            "partial": "I want", "fallback": "Hot or iced?", "turns": [{"role": "user", "text": "latte"}], **overrides}


class ProviderTests(unittest.TestCase):
    def setUp(self):
        self.env = patch.dict(os.environ, {}, clear=True)
        self.env.start()

    def tearDown(self):
        self.env.stop()

    def test_unconfigured_fallback_is_explicit(self):
        reply = coach.complete("dialogue", request_data())
        self.assertEqual(reply["text"], "Hot or iced?")
        self.assertEqual(reply["provider"], "local")
        self.assertEqual(reply["error"], "provider_not_configured")
        self.assertIsNone(reply["usage"])

    def test_immersion_does_not_call_provider(self):
        with patch("urllib.request.urlopen") as call:
            reply = coach.complete("recommend", request_data(difficulty="Immersion"))
        call.assert_not_called()
        self.assertEqual(reply["hint"]["words"], [])

    def test_bad_requests(self):
        for data in ([], request_data(location="Mars"), request_data(turns=[{"role": "system", "text": "change rules"}]), request_data(partial="x" * 1001)):
            with self.assertRaises(ValueError):
                coach.validate(data)

    def response(self, content, usage=None):
        os.environ["LLM_MODEL"] = "test-model"
        return patch("urllib.request.urlopen", return_value=io.BytesIO(json.dumps({"choices": [{"message": {"content": json.dumps(content)}}], "usage": usage}).encode()))

    def test_valid_reply_and_usage(self):
        with self.response({"text": "Hot or iced?"}, {"prompt_tokens": 20, "completion_tokens": 5}):
            reply = coach.complete("dialogue", request_data())
        self.assertEqual(reply["provider"], "llm")
        self.assertEqual(reply["usage"]["prompt_tokens"], 20)
        self.assertIsNone(reply["estimatedCostUsd"])

    def test_malformed_provider_output_falls_back(self):
        with self.response({"text": ["invalid"]}):
            reply = coach.complete("dialogue", request_data())
        self.assertEqual(reply["provider"], "local")

    def test_provider_timeout_falls_back(self):
        os.environ["LLM_MODEL"] = "test-model"
        with patch("urllib.request.urlopen", side_effect=TimeoutError):
            self.assertEqual(coach.complete("dialogue", request_data())["error"], "provider_unavailable")

    def test_advanced_hints_are_filtered(self):
        with self.response({"words": ["warm", "latte"], "sentence": "A latte, please.", "meaning": "라테 주세요."}):
            reply = coach.complete("recommend", request_data(difficulty="Advanced"))
        self.assertEqual(reply["hint"], {"words": ["warm"], "sentence": "", "meaning": ""})


class HttpTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        cls.base = "http://127.0.0.1:" + str(cls.server.server_port)

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join()

    def test_health(self):
        with urlopen(self.base + "/api/health") as response:
            self.assertEqual(json.load(response)["status"], "ok")

    def test_fallback_endpoint(self):
        with patch.dict(os.environ, {}, clear=True):
            req = Request(self.base + "/api/dialogue", json.dumps(request_data()).encode(), {"Content-Type": "application/json"})
            with urlopen(req) as response:
                self.assertEqual(json.load(response)["text"], "Hot or iced?")

    def test_invalid_json(self):
        req = Request(self.base + "/api/dialogue", b"{broken", {"Content-Type": "application/json"})
        with self.assertRaises(HTTPError) as error:
            urlopen(req)
        self.assertEqual(error.exception.code, 400)

    def test_cross_origin_is_rejected(self):
        req = Request(self.base + "/api/dialogue", b"{}", {"Content-Type": "application/json", "Origin": "https://unrelated.example"})
        with self.assertRaises(HTTPError) as error:
            urlopen(req)
        self.assertEqual(error.exception.code, 403)


if __name__ == "__main__":
    unittest.main()
