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
        for data in ([], request_data(location="Mars"), request_data(turns=[{"role": "system", "text": "change rules"}]), request_data(partial="x" * 1001), request_data(sourceLanguage="unknown")):
            with self.assertRaises(ValueError):
                coach.validate(data)

    def test_street_encounter_is_valid_for_dialogue_and_hints(self):
        data = request_data(location="Street", stage="directions", summary="Help Alex find Willow Cafe.",
                            fallback="Where is Willow Cafe?")
        self.assertEqual(coach.complete("dialogue", data)["text"], "Where is Willow Cafe?")
        self.assertEqual(coach.complete("recommend", data)["provider"], "local")

    def test_taxi_ride_is_valid_for_dialogue(self):
        data = request_data(location="Taxi", stage="confirm", summary="Tell the driver where to go. Destination: the airport.",
                            fallback="To the airport? That will be $8. Is that right?")
        self.assertEqual(coach.complete("dialogue", data)["text"], "To the airport? That will be $8. Is that right?")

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

    def test_bidirectional_translation_uses_provider(self):
        for source, translated in (("en", "라테 한 잔 주세요."), ("ko", "I'd like a latte.")):
            with self.response({"text": translated}) as call:
                reply = coach.complete("translate", request_data(partial="latte", sourceLanguage=source))
            self.assertEqual(reply["text"], translated)
            self.assertEqual(reply["provider"], "llm")
            body = json.loads(call.call_args.args[0].data)
            self.assertEqual(body["messages"][-1]["content"], "latte")

    def test_unconfigured_translation_is_not_fabricated(self):
        reply = coach.complete("translate", request_data(sourceLanguage="ko"))
        self.assertEqual(reply["text"], "")
        self.assertEqual(reply["error"], "provider_not_configured")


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

    def test_multilingual_audio_endpoint(self):
        with patch("backend.server.stt.available", return_value=True), patch(
            "backend.server.stt.transcribe", return_value={"text": "안녕 hello", "language": "ko", "latencyMs": 120.0}
        ) as recognize:
            req = Request(self.base + "/api/transcribe", b"audio", {"Content-Type": "audio/webm"})
            with urlopen(req) as response:
                self.assertEqual(json.load(response)["text"], "안녕 hello")
        recognize.assert_called_once_with(b"audio")

    def test_local_bidirectional_translation_endpoint(self):
        with patch("backend.server.translation.ready", return_value=True), patch(
            "backend.server.translation.translate", return_value={"text": "Give me a latte.", "provider": "nllb"}
        ) as translate:
            body = request_data(partial="라테 한 잔 주세요.", sourceLanguage="ko")
            req = Request(self.base + "/api/translate", json.dumps(body).encode(), {"Content-Type": "application/json"})
            with urlopen(req) as response:
                self.assertEqual(json.load(response)["text"], "Give me a latte.")
        translate.assert_called_once_with("라테 한 잔 주세요.", "ko")

    def test_audio_requires_supported_media_type(self):
        req = Request(self.base + "/api/transcribe", b"audio", {"Content-Type": "application/json"})
        with self.assertRaises(HTTPError) as error:
            urlopen(req)
        self.assertEqual(error.exception.code, 415)


if __name__ == "__main__":
    unittest.main()
