"""프로토타입 AI 서버 테스트. 실제 모델 대신 OpenAI 호환 응답을 돌려주는 가짜 서버를 띄운다.

실행: .venv/Scripts/python.exe -m unittest ai.prototype_server.test_server -v
"""
import http.client
import json
import os
import subprocess
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from ai.prototype_server import claude_cli, npc_dialogue, server


class FakeProvider(BaseHTTPRequestHandler):
    """마지막 요청을 기록하고, 큐에 넣어 둔 응답을 차례로 돌려준다."""
    replies = []
    requests = []

    def log_message(self, *_):
        pass

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        FakeProvider.requests.append(body)
        status, content = FakeProvider.replies.pop(0)
        payload = json.dumps({"choices": [{"message": {"content": content}}],
                              "usage": {"prompt_tokens": 120, "completion_tokens": 40}}).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)


def start_server(handler):
    httpd = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


TURN_OUTPUT = {
    "reply": "Sure! Hot or iced?",
    "korean": "좋아요! 따뜻하게요, 아이스로요?",
    "expects": "TEMPERATURE",
    "intent": "ORDER_DRINK",
    "usedKorean": True,
    "suggestion": "Can I get a latte, please?",
    "recommendation": {
        "words": [{"english": "iced", "korean": "아이스"}, {"english": "hot", "korean": "따뜻한"},
                  "not an object"],
        "sentences": [{"english": "Iced, please.", "korean": "아이스로 주세요."}],
    },
    "glossary": {"sure": "물론이죠", "Hot": "따뜻한", "iced!": "잘못된 키", "or": "또는"},
}


class ServerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.provider = start_server(FakeProvider)
        cls.app = start_server(server.Handler)
        cls.base = f"http://127.0.0.1:{cls.app.server_address[1]}"

    @classmethod
    def tearDownClass(cls):
        cls.provider.shutdown()
        cls.app.shutdown()

    def setUp(self):
        FakeProvider.replies = []
        FakeProvider.requests = []
        self.env = patch.dict(os.environ, {
            "LLM_API_BASE": f"http://127.0.0.1:{self.provider.server_address[1]}/v1",
            "LLM_MODEL": "fake-model",
        })
        self.env.start()
        # Windows는 SYSTEMROOT 같은 값이 없으면 SSL 초기화가 실패하므로 환경 전체를 비우지 않는다.
        for key in ("LLM_API_KEY", "GROQ_API_KEY", "GROK_API_KEY", "LLM_FEEDBACK_MODEL",
                    "LLM_TIMEOUT_SECONDS", "LLM_PROVIDER", "CLAUDE_CLI_PATH", "CLAUDE_CLI_MODEL"):
            os.environ.pop(key, None)

    def tearDown(self):
        self.env.stop()

    def post(self, path, payload=None, headers=None):
        body = json.dumps(payload).encode() if payload is not None else b""
        request = Request(self.base + path, body, {"Content-Type": "application/json", **(headers or {})})
        try:
            with urlopen(request, timeout=5) as response:
                return response.status, json.loads(response.read())
        except HTTPError as error:
            return error.code, json.loads(error.read())

    def start_cafe(self):
        status, body = self.post("/api/conversations", {
            "npcId": "emma", "trigger": "PLAYER_INITIATED",
            "introLine": "Hi there! Welcome in. What can I get for you today?"})
        self.assertEqual(status, 200)
        return body["conversationId"]

    def test_root_redirects_to_game(self):
        connection = http.client.HTTPConnection("127.0.0.1", self.app.server_address[1], timeout=5)
        connection.request("GET", "/")
        response = connection.getresponse()
        self.assertEqual((response.status, response.getheader("Location")),
                         (302, "http://localhost:5173/"))
        connection.close()

    def test_health_reports_configuration(self):
        with urlopen(self.base + "/api/health", timeout=5) as response:
            health = json.loads(response.read())
        self.assertTrue(health["llmConfigured"])
        self.assertEqual(health["llmModel"], "fake-model")

    def test_start_without_api_key_is_service_unavailable(self):
        os.environ["LLM_API_BASE"] = npc_dialogue.GROQ_BASE
        with patch.object(claude_cli, "available", return_value=False):
            status, body = self.post("/api/conversations", {
                "npcId": "emma", "trigger": "PLAYER_INITIATED", "introLine": "Hi!"})
        self.assertEqual((status, body["error"]), (503, "provider_not_configured"))

    def cli_result(self, payload):
        return subprocess.CompletedProcess([], 0, stdout=json.dumps(payload), stderr="")

    def test_without_api_key_uses_logged_in_claude_cli(self):
        os.environ["LLM_API_BASE"] = npc_dialogue.GROQ_BASE
        os.environ["CLAUDE_CLI_PATH"] = "claude-test"
        self.assertEqual(npc_dialogue.provider(), "claude-cli")
        conversation_id = self.start_cafe()
        output = self.cli_result({
            "is_error": False, "result": "```json\n" + json.dumps(TURN_OUTPUT) + "\n```",
            "usage": {"input_tokens": 50, "cache_read_input_tokens": 10, "output_tokens": 30},
            "modelUsage": {"claude-haiku-5-5": {}}})
        with patch("subprocess.run", return_value=output) as run:
            status, turn = self.post(f"/api/conversations/{conversation_id}/turns", {"text": "라떼 주세요"})
        self.assertEqual(status, 200)
        self.assertEqual(turn["npcLine"]["text"], "Sure! Hot or iced?")
        self.assertEqual(turn["meta"]["model"], "claude-haiku-5-5")
        self.assertEqual(turn["meta"]["tokens"], {"prompt": 60, "completion": 30})
        command = run.call_args.args[0]
        self.assertEqual(command[0], "claude-test")
        self.assertIn("--system-prompt", command)
        self.assertIn("Learner: 라떼 주세요", run.call_args.kwargs["input"])
        self.assertEqual(FakeProvider.requests, [])

    def test_expired_claude_login_is_reported(self):
        os.environ["LLM_PROVIDER"] = "claude-cli"
        os.environ["CLAUDE_CLI_PATH"] = "claude-test"
        conversation_id = self.start_cafe()
        output = self.cli_result({"is_error": True,
                                  "result": "Failed to authenticate: OAuth session expired"})
        with patch("subprocess.run", return_value=output):
            status, body = self.post(f"/api/conversations/{conversation_id}/turns", {"text": "hi"})
        self.assertEqual((status, body["error"]), (502, "claude_cli_login_required"))

    def test_groq_key_from_env_enables_conversation(self):
        os.environ["LLM_API_BASE"] = npc_dialogue.GROQ_BASE
        os.environ["GROQ_API_KEY"] = "test-key"
        self.assertTrue(npc_dialogue.configured())
        self.assertEqual(npc_dialogue.api_key(), "test-key")

    def test_rate_limited_model_falls_back_to_next_model(self):
        os.environ["LLM_MODEL"] = "qwen/qwen3.8-27b"
        conversation_id = self.start_cafe()
        FakeProvider.replies.extend([(429, "{}"), (429, "{}"), (200, json.dumps(TURN_OUTPUT))])
        status, turn = self.post(f"/api/conversations/{conversation_id}/turns", {"text": "hi"})
        self.assertEqual(status, 200)
        self.assertEqual(turn["meta"]["model"], "openai/gpt-oss-20b")
        models = [request["model"] for request in FakeProvider.requests]
        self.assertEqual(models, ["qwen/qwen3.8-27b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b"])
        self.assertEqual(FakeProvider.requests[0]["reasoning_effort"], "none")
        self.assertFalse(FakeProvider.requests[-1]["include_reasoning"])

    def test_rejected_api_key_is_reported(self):
        conversation_id = self.start_cafe()
        FakeProvider.replies.append((401, "{}"))
        status, body = self.post(f"/api/conversations/{conversation_id}/turns", {"text": "hi"})
        self.assertEqual((status, body["error"]), (502, "provider_auth_failed"))

    def test_turn_normalizes_model_output(self):
        conversation_id = self.start_cafe()
        FakeProvider.replies.append((200, json.dumps(TURN_OUTPUT)))
        status, turn = self.post(f"/api/conversations/{conversation_id}/turns", {"text": "라떼 one please"})
        self.assertEqual(status, 200)
        self.assertEqual(turn["npcLine"], {"text": "Sure! Hot or iced?",
                                           "korean": "좋아요! 따뜻하게요, 아이스로요?",
                                           "expects": "TEMPERATURE"})
        self.assertEqual(turn["analysis"]["intent"], "ORDER_DRINK")
        self.assertTrue(turn["analysis"]["usedKorean"])
        self.assertEqual(len(turn["recommendation"]["words"]), 2)
        self.assertEqual(turn["glossary"], {"sure": "물론이죠", "hot": "따뜻한", "or": "또는"})
        self.assertEqual(turn["meta"]["tokens"], {"prompt": 120, "completion": 40})
        sent = FakeProvider.requests[-1]["messages"]
        self.assertEqual([m["role"] for m in sent], ["system", "assistant", "user"])
        self.assertEqual(sent[-1]["content"], "라떼 one please")

    def test_unknown_values_fall_back_to_safe_defaults(self):
        conversation_id = self.start_cafe()
        output = {**TURN_OUTPUT, "expects": "TELEPORT", "intent": "HACK", "suggestion": ""}
        FakeProvider.replies.append((200, "```json\n" + json.dumps(output) + "\n```"))
        _, turn = self.post(f"/api/conversations/{conversation_id}/turns", {"text": "hello"})
        self.assertEqual(turn["npcLine"]["expects"], "OPEN")
        self.assertEqual(turn["analysis"]["intent"], "UNKNOWN")
        self.assertIsNone(turn["suggestion"])

    def test_failed_turn_can_be_retried_without_duplicated_history(self):
        conversation_id = self.start_cafe()
        FakeProvider.replies.extend([(500, "{}"), (500, "{}"), (200, json.dumps(TURN_OUTPUT))])
        status, body = self.post(f"/api/conversations/{conversation_id}/turns", {"text": "a latte"})
        self.assertEqual((status, body["error"]), (502, "provider_http_500"))
        status, _ = self.post(f"/api/conversations/{conversation_id}/turns", {"text": "a latte"})
        self.assertEqual(status, 200)
        roles = [m["role"] for m in FakeProvider.requests[-1]["messages"]]
        self.assertEqual(roles, ["system", "assistant", "user"])

    def test_end_returns_feedback_only_for_real_learner_sentences(self):
        conversation_id = self.start_cafe()
        FakeProvider.replies.append((200, json.dumps(TURN_OUTPUT)))
        self.post(f"/api/conversations/{conversation_id}/turns", {"text": "latte one please"})
        FakeProvider.replies.append((200, json.dumps({
            "outcome": "라테를 주문했어요.", "strength": "짧고 분명하게 말했어요.",
            "improvement": {"original": "latte one please", "better": "One latte, please.",
                            "reason": "수량을 앞에 둬요."}})))
        status, body = self.post(f"/api/conversations/{conversation_id}/end", {})
        self.assertEqual(status, 200)
        self.assertEqual(body["feedback"]["improvement"]["better"], "One latte, please.")
        status, _ = self.post(f"/api/conversations/{conversation_id}/end", {})
        self.assertEqual(status, 404)

    def test_lost_passerby_does_not_know_the_way(self):
        asking = npc_dialogue.Conversation("alex", "AMBIENT_TRIGGER")
        instruction = npc_dialogue.turn_instruction(asking, "몰라 ㅋㅋ")
        self.assertNotIn("plaza", instruction)
        self.assertIn("never say or guess its location", instruction)
        barista = npc_dialogue.turn_instruction(npc_dialogue.Conversation("emma", "PLAYER_INITIATED"), "hi")
        self.assertIn("plaza with a fountain", barista)

    def test_instruction_quotes_the_latest_learner_message(self):
        instruction = npc_dialogue.turn_instruction(
            npc_dialogue.Conversation("alex", "AMBIENT_TRIGGER"), '공원에 있어, "길 건너편"')
        self.assertTrue(instruction.endswith('"공원에 있어, \\"길 건너편\\""'))

    def test_goodbye_or_model_flag_closes_conversation(self):
        def closing(**changes):
            return npc_dialogue.normalize_turn({**TURN_OUTPUT, **changes}, "bye")["closing"]

        self.assertFalse(closing())
        self.assertTrue(closing(intent="GOODBYE"))
        self.assertTrue(closing(closing=True))
        self.assertFalse(closing(closing="yes"))

    def test_suggestion_label_is_removed(self):
        result = npc_dialogue.normalize_turn(
            {**TURN_OUTPUT, "suggestion": "You said: 'One iced americano to go.'"}, "아이스 아메리카노")
        self.assertEqual(result["suggestion"], "One iced americano to go.")

    def test_invented_improvement_is_dropped(self):
        feedback = npc_dialogue.normalize_feedback(
            {"outcome": "o", "strength": "s",
             "improvement": {"original": "I never said this", "better": "x", "reason": "r"}},
            ["hello"])
        self.assertIsNone(feedback["improvement"])

    def test_end_without_learner_turns_skips_model(self):
        conversation_id = self.start_cafe()
        status, body = self.post(f"/api/conversations/{conversation_id}/end", {})
        self.assertEqual((status, body["feedback"]), (200, None))
        self.assertEqual(FakeProvider.requests, [])

    def test_rejects_bad_requests(self):
        self.assertEqual(self.post("/api/conversations", {"npcId": "mallory", "trigger": "PLAYER_INITIATED",
                                                          "introLine": "Hi!"})[0], 400)
        self.assertEqual(self.post("/api/conversations", {"npcId": "emma", "trigger": "PLAYER_INITIATED"})[0], 400)
        conversation_id = self.start_cafe()
        self.assertEqual(self.post(f"/api/conversations/{conversation_id}/turns", {"text": "  "})[0], 400)
        self.assertEqual(self.post(f"/api/conversations/{conversation_id}/turns", {"text": "x" * 501})[0], 400)
        self.assertEqual(self.post("/api/conversations/conv_0123456789abcdef/turns", {"text": "hi"})[0], 404)
        self.assertEqual(self.post("/api/conversations", {"npcId": "emma"},
                                   {"Origin": "https://evil.example"})[0], 403)

    def test_transcribe_rejects_non_audio(self):
        request = Request(self.base + "/api/transcribe", b"abc", {"Content-Type": "text/plain"})
        with self.assertRaises(HTTPError) as context:
            urlopen(request, timeout=5)
        self.assertEqual(context.exception.code, 415)


if __name__ == "__main__":
    unittest.main()
