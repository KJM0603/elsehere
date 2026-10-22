"""1층 회귀 테스트: 서버 규칙 (모델 호출 없음, 1초 안에 끝남 — 코드를 고칠 때마다 돌린다).

    python -m unittest discover -s tests -v      (prototype/mvp_web 에서)

apply_intent()의 상태 전환과, judge()가 모델 결과를 받아 처리하는 방식(무례 횟수, 호출 실패 대체값, 번역 카드)을
모델 대신 고정된 가짜 결과를 넣어 확인한다. 모델이 무엇을 고르는지는 2층(replay.py)이 본다.
"""
import io
import json
import sys
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import server  # noqa: E402

server.LOG = Path(__file__).resolve().parent.parent / "results" / "test_rules_log.jsonl"   # 진짜 대화 로그를 더럽히지 않게


def conv(npc="emma", state=None, order=None, choice=None):
    u = {"npc_memory": {}, "events": {}}
    c = server.new_conv(u, "test", npc)
    if state:
        c["state"] = state
    if order:
        c["slots"]["order"] = order
        c["slots"]["total"] = server.order_total(server.SCENARIOS[c["scenario"]], order)
    if choice:
        c["slots"]["choice"] = choice
    return c


def latte(iced=False, qty=1):
    return {"name": "latte", "iced": iced, "qty": qty}


def intent(name, items=(), choice="none"):
    return {"intent": name, "items": list(items), "choice": choice, "latency_s": 0}


class CafeRules(unittest.TestCase):
    def test_order_moves_to_paying_with_server_total(self):
        c = conv()
        tr = server.apply_intent(c, intent("order_items", [latte(), {"name": "muffin", "iced": False, "qty": 2}]))
        self.assertEqual(tr["to"], "paying")
        self.assertEqual(c["slots"]["total"], 5 + 3 * 2)
        self.assertIn("$11", tr["note"])

    def test_order_without_items_asks_two_choices(self):
        # '커피' 같은 말에 품목을 짐작하지 않고 되묻는다 (2026-10-13 로그: "하나 내놔봐라 커피랑 해서" → 라떼로 짐작)
        c = conv()
        tr = server.apply_intent(c, intent("order_items", []))
        self.assertEqual(tr["to"], "ordering")
        self.assertNotIn("order", c["slots"])
        self.assertIn("two choices", tr["note"])

    def test_unclear_does_not_push_menu_choices(self):
        # 무슨 말이든 '라떼 아니면 아메리카노?'만 되풀이하던 앵무새 문제 (2026-10-13 15:57)
        for state in ("ordering", "paying", "payment"):
            c = conv(state=state, order=[latte()] if state != "ordering" else None, choice="here" if state == "payment" else None)
            tr = server.apply_intent(c, intent("unclear"))
            self.assertEqual(tr["to"], state)
            self.assertIn("do not offer menu choices", tr["note"])

    def test_iced_only_for_iced_drinks_and_qty_clamped(self):
        c = conv()
        server.apply_intent(c, intent("order_items", [{"name": "muffin", "iced": True, "qty": 99}]))
        self.assertEqual(c["slots"]["order"], [{"name": "muffin", "iced": False, "qty": 5}])

    def test_new_order_replaces_not_appends(self):
        c = conv(state="paying", order=[latte()])
        server.apply_intent(c, intent("order_items", [latte(iced=True)]))
        self.assertEqual(c["slots"]["order"], [latte(iced=True)])
        self.assertEqual(c["state"], "paying")

    def test_order_change_during_payment_stays_in_payment(self):
        c = conv(state="payment", order=[latte()], choice="here")
        tr = server.apply_intent(c, intent("order_items", [latte(), {"name": "bagel", "iced": False, "qty": 1}]))
        self.assertEqual(tr["to"], "payment")
        self.assertEqual(c["slots"]["total"], 8)

    def test_here_or_to_go(self):
        c = conv(state="paying", order=[latte()])
        tr = server.apply_intent(c, intent("choose_here_or_to_go", choice="to_go"))
        self.assertEqual((tr["to"], c["slots"]["choice"]), ("payment", "to_go"))

    def test_here_or_to_go_ignored_outside_paying(self):
        c = conv()
        self.assertEqual(server.apply_intent(c, intent("choose_here_or_to_go", choice="here"))["to"], "ordering")

    def test_no_money_does_not_finish(self):
        # 2026-10-13 로그: "돈 없어, 그냥 줘"에 주문이 끝나 버리던 문제
        for state in ("paying", "payment"):
            c = conv(state=state, order=[latte()], choice="here")
            tr = server.apply_intent(c, intent("cannot_pay"))
            self.assertEqual(tr["to"], state)
            self.assertFalse(c["success"])

    def test_pay_only_in_payment(self):
        c = conv(state="paying", order=[latte()])
        self.assertEqual(server.apply_intent(c, intent("pay"))["to"], "paying")
        c = conv(state="payment", order=[latte()], choice="here")
        tr = server.apply_intent(c, intent("pay"))
        self.assertEqual(tr["to"], "done")
        self.assertTrue(c["success"])

    def test_goodbye_before_and_after_paying(self):
        c = conv(state="payment", order=[latte()], choice="here")
        tr = server.apply_intent(c, intent("goodbye"))
        self.assertEqual(tr["to"], "left")
        self.assertTrue(tr["terminal"])
        self.assertFalse(c["success"])
        c = conv(state="done", order=[latte()], choice="here")
        c["success"] = True
        self.assertEqual(server.apply_intent(c, intent("goodbye"))["to"], "finished")

    def test_change_order_clears_slots(self):
        c = conv(state="payment", order=[latte()], choice="here")
        tr = server.apply_intent(c, intent("change_order"))
        self.assertEqual(tr["to"], "ordering")
        self.assertEqual(c["slots"], {})


class DirectionRules(unittest.TestCase):
    def test_outcomes(self):
        for name, to, success in (("give_directions", "helped", True), ("unsure", "unsure", False),
                                  ("refuse", "refused", False), ("ask_clarify", "asking", False), ("unclear", "asking", False)):
            c = conv("alex")
            tr = server.apply_intent(c, {"intent": name})
            self.assertEqual((tr["to"], c["success"]), (to, success), name)


class Places(unittest.TestCase):
    """장소는 데이터(places/*.json)다. 새 장소를 파일로만 넣어도 규칙 엔진이 그대로 돌아야 한다 (2026-10-14 약국)."""

    def test_all_places_load(self):
        self.assertTrue({"emma", "alex", "ben"} <= set(server.NPCS))
        for sc in server.SCENARIOS.values():
            server.intent_schema(sc["id"], sc["start"])   # 판정 스키마가 모든 장소에서 만들어진다

    def test_broken_place_is_rejected(self):
        d = json.loads((server.PLACES / "pharmacy.json").read_text(encoding="utf-8"))
        d["scenario"]["actions"]["ordering"]["fly"] = "order"          # 없는 의도
        with self.assertRaises(ValueError):
            server.check_place(Path("broken.json"), d["npc"], d["scenario"])
        d = json.loads((server.PLACES / "pharmacy.json").read_text(encoding="utf-8"))
        del d["scenario"]["notes"]["paid"]                             # 빠진 대답 지시
        with self.assertRaises(ValueError):
            server.check_place(Path("broken.json"), d["npc"], d["scenario"])

    def test_cafe_only_has_iced_and_option(self):
        cafe, ph = server.intent_schema("cafe_order", "ordering"), server.intent_schema("pharmacy_buy", "ordering")
        self.assertIn("iced", cafe["properties"]["items"]["items"]["properties"])
        self.assertIn("choice", cafe["properties"])
        self.assertNotIn("iced", ph["properties"]["items"]["items"]["properties"])
        self.assertNotIn("choice", ph["properties"])


class PharmacyRules(unittest.TestCase):
    def test_symptom_suggests_without_moving(self):
        c = conv("ben")
        tr = server.apply_intent(c, intent("describe_symptom"))
        self.assertEqual(tr["to"], "ordering")
        self.assertIn("suggest one product", tr["note"])
        self.assertNotIn("order", c["slots"])

    def test_buy_goes_straight_to_payment(self):
        # 약국은 매장/포장 같은 선택지가 없어서 고르면 바로 결제
        c = conv("ben")
        tr = server.apply_intent(c, intent("order_items", [{"name": "pain reliever", "qty": 1}, {"name": "band-aids", "qty": 2}]))
        self.assertEqual(tr["to"], "payment")
        self.assertEqual(c["slots"]["total"], 6 + 3 * 2)
        self.assertIn("$12", tr["note"])
        tr = server.apply_intent(c, intent("pay"))
        self.assertEqual(tr["to"], "done")
        self.assertTrue(c["success"])

    def test_vague_medicine_asks_and_unknown_product_dropped(self):
        c = conv("ben")
        tr = server.apply_intent(c, intent("order_items", [{"name": "antibiotics", "qty": 1}]))
        self.assertEqual(tr["to"], "ordering")
        self.assertIn("symptoms", tr["note"])
        tr = server.apply_intent(c, intent("order_unavailable"))
        self.assertIn("prescription", tr["note"])

    def test_remember_and_greet_with_place_greetings(self):
        u = {"npc_memory": {}, "events": {}}
        self.assertIn("Maple Pharmacy", server.greeting(u, "ben"))
        c = conv("ben", state="done", order=[{"name": "cold medicine", "iced": False, "qty": 1}])
        c["success"] = True
        server.remember(u, c, server.outcome_of(c), said=True)
        self.assertTrue(u["events"]["pharmacy_buy"]["success"])
        g = server.SCENARIOS["pharmacy_buy"]["greetings"]   # 문구는 장소 파일(인격)에 따라 바뀌니 틀로 비교
        self.assertEqual(server.greeting(u, "ben"), g["again_item"].format(item="cold medicine"))


class SocialRules(unittest.TestCase):
    """잡담(social): 단계 없이 '이번 말로 해낸 대화 목표'를 쌓고, need개를 채우면 성공 (2026-10-14 대화 종류 실험)."""

    def say(self, c, intent="chat", moves=()):
        return server.apply_intent(c, {"intent": intent, "moves": list(moves)})

    def test_goals_accumulate_once_and_unknown_dropped(self):
        c = conv("mia")
        tr = self.say(c, moves=["share_self", "learn_name", "share_self", "fly_away"])
        self.assertEqual(c["slots"]["goals"], ["share_self", "learn_name"])
        self.assertIn("대화 목표", tr["event_ko"])
        self.assertEqual(self.say(c, moves=["share_self"])["event_ko"], "")   # 이미 해낸 목표는 다시 알리지 않음
        self.assertFalse(c["success"])

    def test_success_at_need_and_goodbye_outcomes(self):
        c = conv("mia")
        self.say(c, moves=["share_self", "learn_name"])
        tr = self.say(c, "goodbye")
        self.assertEqual((tr["to"], tr["terminal"], c["success"]), ("left", True, False))
        c = conv("jake")
        self.say(c, moves=["ask_about_game", "share_self"])
        self.say(c, moves=["follow_up"])
        self.assertTrue(c["success"])
        self.assertEqual(c["state"], "chatting")             # 목표를 채워도 대화는 학습자가 끝낼 때까지
        tr = self.say(c, "goodbye")
        self.assertEqual(tr["to"], "finished")
        self.assertEqual(server.outcome_of(c), "즐겁게 대화를 마침")

    def test_unclear_without_goal_asks_again(self):
        c = conv("jake")
        self.assertIn("not sure", self.say(c, "unclear")["note"])
        self.assertNotIn("not sure", self.say(c, "unclear", ["share_self"])["note"])   # 목표를 해냈으면 그냥 대화

    def test_social_schema_has_moves(self):
        props = server.intent_schema("bar_chat", "chatting")["properties"]
        self.assertEqual(props["intents"]["items"]["enum"], ["chat", "unclear", "goodbye"])
        self.assertIn("follow_up", props["moves"]["items"]["enum"])


class SeveralActions(unittest.TestCase):
    """한 줄에 행동 여러 개: 말한 순서대로 차례로 적용 (2026-10-14 팀원 플레이 'to go. cash', 'here. bye')."""

    def test_to_go_and_pay(self):
        c = conv(state="paying", order=[latte()])
        tr = server.apply_intent(c, {"intents": ["choose_here_or_to_go", "pay"], "intent": "choose_here_or_to_go", "choice": "to_go", "items": []})
        self.assertEqual((tr["to"], c["slots"]["choice"], c["success"]), ("done", "to_go", True))
        self.assertEqual(tr["intents"], ["choose_here_or_to_go", "pay"])
        self.assertIn("several things", tr["note"])
        self.assertIn("포장", tr["event_ko"])

    def test_pay_and_bye_is_success(self):
        c = conv(state="payment", order=[latte()], choice="to_go")
        tr = server.apply_intent(c, {"intents": ["pay", "goodbye"], "intent": "pay", "items": []})
        self.assertEqual((tr["to"], tr["terminal"], c["success"]), ("finished", True, True))

    def test_skips_intent_that_no_longer_fits_and_stops_at_end(self):
        c = conv(state="payment", order=[latte()], choice="here")
        tr = server.apply_intent(c, {"intents": ["goodbye", "pay"], "intent": "goodbye", "items": []})   # 나간 뒤의 결제는 없음
        self.assertEqual((tr["to"], tr["intents"], c["success"]), ("left", ["goodbye"], False))
        c = conv()
        tr = server.apply_intent(c, {"intents": ["pay"], "intent": "pay", "items": []})   # 고르기 단계엔 결제가 없음 → 못 알아들음
        self.assertEqual((tr["to"], tr["intents"]), ("ordering", ["unclear"]))

    def test_social_chat_then_goodbye(self):
        c = conv("jake")
        server.apply_intent(c, {"intent": "chat", "moves": ["ask_about_game", "share_self"]})
        tr = server.apply_intent(c, {"intents": ["chat", "goodbye"], "intent": "chat", "moves": ["learn_name"]})
        self.assertEqual((tr["to"], c["success"]), ("finished", True))

    def test_intent_without_note_does_not_crash(self):
        # 2026-10-15: 약국 고르기 단계의 질문은 대답 지시가 없어 빈 목록에서 꺼내다 'list index out of range'로 턴이 죽음
        for npc, state in (("ben", "ordering"), ("emma", "ordering"), ("alex", "asking")):
            for name in server.SCENARIOS[server.NPCS[npc]["scenario"]]["states"][state]["intents"]:
                c = conv(npc)
                tr = server.apply_intent(c, {"intent": name, "intents": [name], "items": [], "moves": []})
                self.assertIsInstance(tr["note"], str, f"{npc} {name}")

    def test_schema_offers_later_intents(self):
        names = server.intent_schema("cafe_order", "paying")["properties"]["intents"]["items"]["enum"]
        self.assertIn("pay", names)                     # 포장을 고르는 단계에서도 '이어서 결제'를 고를 수 있어야 한다
        self.assertEqual(names[0], "choose_here_or_to_go")


class SubwayRules(unittest.TestCase):
    def test_apology_paths(self):
        for name, to, success in (("accept_apology", "resolved", True), ("say_problem", "fixing", False),
                                  ("ask_help", "fixing", False), ("goodbye", "left", False), ("unclear", "apologized", False)):
            c = conv("dana")
            tr = server.apply_intent(c, {"intent": name})
            self.assertEqual((tr["to"], c["success"]), (to, success), name)

    def test_asking_too_much_stays(self):
        c = conv("dana", state="fixing")
        tr = server.apply_intent(c, {"intent": "ask_more"})
        self.assertEqual(tr["to"], "fixing")
        self.assertIn("$20", tr["note"])


class JudgePipeline(unittest.TestCase):
    """judge(): 모델 호출 세 개를 가짜로 바꿔 서버 쪽 처리만 본다."""

    def run_judge(self, c, text, guard=False, intent_out=None, english=None, intent_error=None):
        def fake_intent(conv_, text_):
            if intent_error:
                raise RuntimeError(intent_error)
            return intent_out or intent("unclear")
        with mock.patch.object(server, "classify_guard", lambda c_, t_: {"abusive": guard, "latency_s": 0}), \
             mock.patch.object(server, "classify_intent", fake_intent), \
             mock.patch.object(server, "translate", mock.Mock(return_value={"english": english or "-", "latency_s": 0})) as tr_mock:
            j = server.judge(c, text)
        return j, tr_mock

    def test_abusive_keeps_state_even_if_intent_matches(self):
        # "here 병신아": 무례한 말은 매장/포장 선택으로 넘어가지 않는다
        c = conv(state="paying", order=[latte()])
        j, _ = self.run_judge(c, "here 병신아", guard=True, intent_out=intent("choose_here_or_to_go", choice="here"), english="Here, idiot.")
        self.assertEqual(j["tr"]["to"], "paying")
        self.assertEqual(j["tr"]["intent"], "abusive")
        self.assertIsNone(j["heard"])           # 욕은 번역 카드로 보여 주지 않는다
        self.assertEqual(j["english"], "here 병신아")

    def test_three_rude_lines_end_conversation(self):
        c = conv()
        for k in range(1, server.RUDE_LIMIT + 1):
            j, _ = self.run_judge(c, "꺼져", guard=True)
        self.assertEqual(c["state"], "asked_to_leave")
        self.assertTrue(j["tr"]["terminal"])
        self.assertEqual(server.outcome_of(c), server.RUDE_END_KO)

    def test_intent_failure_falls_back_to_unclear(self):
        # 2026-10-13 로그: 한국어 욕설에서 JSON 400이 나 턴 전체가 죽었다 → 의도만 unclear로 대체하고 턴은 이어 간다
        c = conv()
        j, _ = self.run_judge(c, "사장 불러!!!!!!!!!!", intent_error="모델 서버 오류 400: Failed to validate JSON")
        self.assertEqual(j["tr"]["to"], "ordering")
        self.assertEqual(j["res"]["intent"]["intent"], "unclear")
        self.assertIn("400", j["res"]["intent"]["error"])

    def test_translation_only_for_korean_and_shown_as_card(self):
        c = conv()
        j, tr_mock = self.run_judge(c, "I want a latte", intent_out=intent("order_items", [latte()]))
        tr_mock.assert_not_called()
        self.assertIsNone(j["heard"])
        c = conv(state="paying", order=[latte()])
        j, tr_mock = self.run_judge(c, "여기서 먹고 가지 뭐", intent_out=intent("choose_here_or_to_go", choice="here"), english="I'll just eat here.")
        tr_mock.assert_called_once()
        self.assertEqual(j["heard"]["english"], "I'll just eat here.")
        self.assertEqual(j["tr"]["to"], "payment")

    def test_gibberish_is_not_translated(self):
        c = conv()
        j, _ = self.run_judge(c, "임엘엘ㅇㄹㅇㄹ;ㅏㅓ", english="-")
        self.assertIsNone(j["heard"])
        self.assertEqual(j["english"], "임엘엘ㅇㄹㅇㄹ;ㅏㅓ")


class ApiRetry(unittest.TestCase):
    # 재시도·대체 모델 사슬은 groq 구성(qwen → gpt-oss-20b → 120b)으로 확인한다 (기본 구성과 상관없이)
    def setUp(self):
        server.use_profile("groq")

    def tearDown(self):
        server.use_profile(server.PROFILES["default_profile"])

    def test_stalled_call_is_cut_and_retried(self):
        # 2026-10-13: 오류 없이 31.5초 멈춘 호출 → 대기 상한에서 끊고 같은 모델로 바로 다시
        ok = object()
        urlopen = mock.Mock(side_effect=[TimeoutError("timed out"), ok])
        with mock.patch.object(server.urllib.request, "urlopen", urlopen), mock.patch.object(server.time, "sleep") as sleep:
            self.assertIs(server.open_api({"model": "qwen/qwen3.8-27b", "messages": []}, server.TURN_TIMEOUT), ok)
        self.assertEqual(urlopen.call_count, 2)
        self.assertEqual(urlopen.call_args.kwargs["timeout"], server.TURN_TIMEOUT)
        self.assertEqual(json_model(urlopen.call_args.args[0]), "qwen/qwen3.8-27b")
        sleep.assert_not_called()

    def test_stalled_twice_goes_to_fallback_model(self):
        ok = object()
        urlopen = mock.Mock(side_effect=[TimeoutError(), TimeoutError(), ok])
        with mock.patch.object(server.urllib.request, "urlopen", urlopen):
            self.assertIs(server.open_api({"model": "qwen/qwen3.8-27b", "messages": []}, 1), ok)
        self.assertEqual(json_model(urlopen.call_args.args[0]), server.FALLBACK["qwen/qwen3.8-27b"])


    def test_daily_limit_skips_model_without_waiting(self):
        # 하루 한도 429 → 그 모델은 한동안 건너뛰고 바로 대체 모델 (매 호출 쉬고 재시도해 6~12초 걸리던 문제)
        ok = object()
        tpd = server.urllib.error.HTTPError("u", 429, "rate", {}, io.BytesIO(b'{"error":{"message":"... tokens per day (TPD) ..."}}'))
        urlopen = mock.Mock(side_effect=[tpd, ok, ok])
        with mock.patch.object(server.urllib.request, "urlopen", urlopen), mock.patch.object(server.time, "sleep") as sleep, \
             mock.patch.dict(server.EXHAUSTED, clear=True):
            server.open_api({"model": "qwen/qwen3.8-27b", "messages": []}, 1)
            server.open_api({"model": "qwen/qwen3.8-27b", "messages": []}, 1)
        self.assertEqual([json_model(c.args[0]) for c in urlopen.call_args_list],
                         ["qwen/qwen3.8-27b", "openai/gpt-oss-20b", "openai/gpt-oss-20b"])
        sleep.assert_not_called()

    def test_fallback_cycle_ends(self):
        # 20b ↔ 120b가 서로를 대체 모델로 가리켜도 모두 실패하면 끝난다 (무한 반복 안 함)
        urlopen = mock.Mock(side_effect=TimeoutError())
        with mock.patch.object(server.urllib.request, "urlopen", urlopen), mock.patch.dict(server.EXHAUSTED, clear=True):
            with self.assertRaises(RuntimeError):
                server.open_api({"model": "qwen/qwen3.8-27b", "messages": []}, 1)
        self.assertEqual(urlopen.call_count, 6)   # 모델 3개 × 2번


def json_model(req) -> str:
    import json
    return json.loads(req.data)["model"]


def reply(content="ok", usage=(120, 7), model=None):
    body = {"choices": [{"message": {"content": content}}], "usage": {"prompt_tokens": usage[0], "completion_tokens": usage[1]}}
    return io.BytesIO(json.dumps({**body, **({"model": model} if model else {})}).encode())


class Profiles(unittest.TestCase):
    """모델 구성 (ai/worker/llm_profiles.json): 이름 하나로 공급자·키·모델이 바뀌고, 호출마다 역할별 토큰이 남는다."""
    KEYS = {"GROQ_API_KEY": "groq-key", "GMS_KEY": "gms-key"}

    def setUp(self):
        server.use_profile("groq")

    def tearDown(self):
        server.use_profile(server.PROFILES["default_profile"])

    def test_default_is_gms_luna(self):
        # 2026-10-21 게임 기본을 gms-luna로 (판정 F1 0.803, SOL의 약 1/20 크레딧)
        self.assertEqual(server.PROFILES["default_profile"], "gms-luna")

    def test_groq_profile(self):
        self.assertEqual(server.MODELS["intent"], "qwen/qwen3.8-27b")
        self.assertEqual(server.FALLBACK["qwen/qwen3.8-27b"], "openai/gpt-oss-20b")
        self.assertEqual(server.endpoint("npc")[0], "https://api.groq.com/openai/v1")

    def test_gms_profile_switches_url_key_and_models(self):
        with mock.patch.dict(server.os.environ, self.KEYS):
            self.assertEqual(server.use_profile("gms-luna", {"feedback": "gpt-6.1-sol"}), [])
        self.assertEqual(server.MODELS["npc"], "gpt-6-luna")
        self.assertEqual(server.MODELS["feedback"], "gpt-6.1-sol")        # 역할 하나만 덮어쓰기
        self.assertEqual(server.endpoint("intent"), (server.PROFILES["providers"]["gms"]["base_url"], "gms-key"))
        self.assertEqual(server.endpoint("stt"), ("https://api.groq.com/openai/v1", "groq-key"))   # 음성 인식은 Groq 그대로
        urlopen = mock.Mock(return_value=reply("no"))
        with mock.patch.object(server.urllib.request, "urlopen", urlopen):
            out, _, usage = server.chat("guard", [{"role": "system", "content": "s"}], 0.0, 5)
        req = urlopen.call_args.args[0]
        self.assertTrue(req.full_url.startswith("https://gms.ssafy.io/"))
        self.assertEqual(req.get_header("Authorization"), "Bearer gms-key")
        self.assertEqual((out, usage), ("no", {"role": "guard", "model": "gpt-6-luna", "in": 120, "out": 7}))

    def test_missing_keys_are_reported(self):
        with mock.patch.dict(server.os.environ, {}, clear=True):
            missing = server.use_profile("gms-sol")
        self.assertEqual(len(missing), 2)   # GMS(대화) + Groq(음성 인식)
        self.assertTrue(any("GMS_KEY" in m for m in missing))

    def test_gpt6_request_fields(self):
        # GPT-6.1 SOL: max_tokens 대신 max_completion_tokens(생각 몫까지 600 이상), temperature 없음, 생각은 최소 low
        b = server.model_body({"model": "gpt-6.1-sol", "temperature": 0.0, "max_tokens": 5, "messages": []})
        self.assertNotIn("temperature", b)
        self.assertNotIn("max_tokens", b)
        self.assertEqual((b["max_completion_tokens"], b["reasoning_effort"]), (600, "low"))
        # GPT-6 Luna: 생각 끄고 temperature는 그대로
        b = server.model_body({"model": "gpt-6-luna", "temperature": 0.0, "max_tokens": 5, "messages": []})
        self.assertEqual((b["max_completion_tokens"], b["reasoning_effort"], b["temperature"]), (5, "none", 0.0))
        self.assertNotIn("max_tokens", b)
        self.assertEqual(server.model_body({"model": "openai/gpt-oss-20b", "max_tokens": 80})["max_tokens"], 600)
        self.assertEqual(server.model_body({"model": "gpt-4o-mini", "max_tokens": 80, "temperature": 0.2}),
                         {"model": "gpt-4o-mini", "max_tokens": 80, "temperature": 0.2})

    def test_usage_records_fallback_model(self):
        urlopen = mock.Mock(side_effect=[TimeoutError(), TimeoutError(), reply()])
        with mock.patch.object(server.urllib.request, "urlopen", urlopen), mock.patch.dict(server.EXHAUSTED, clear=True):
            _, _, usage = server.chat("intent", [{"role": "system", "content": "s"}], 0.0, 200)
        self.assertEqual(usage, {"role": "intent", "model": "openai/gpt-oss-20b", "in": 120, "out": 7, "fallback": True})

    def test_npc_stream_usage(self):
        def sse(*chunks):
            return io.BytesIO("".join(f"data: {json.dumps(c)}\n\n" for c in chunks).encode() + b"data: [DONE]\n\n")
        def done(resp):
            with mock.patch.object(server.urllib.request, "urlopen", mock.Mock(return_value=resp)):
                return next(v for k, v in server.npc_stream(conv(), "hi", "", "") if k == "done")
        whole = done(sse({"choices": [{"delta": {"content": "Hi there!"}}]},
                         {"choices": [], "usage": {"prompt_tokens": 300, "completion_tokens": 4}}))
        cut = done(sse({"choices": [{"delta": {"content": "Hi!\nNPC: more"}}]},
                       {"choices": [], "usage": {"prompt_tokens": 300, "completion_tokens": 9}}))
        self.assertEqual(whole["usage"], {"role": "npc", "model": "qwen/qwen3.8-27b", "in": 300, "out": 4})
        self.assertEqual(cut["text"], "Hi!")
        self.assertTrue(cut["usage"]["est"])   # 첫 줄에서 끊으면 마지막 조각을 못 받아 어림값

    def test_turn_usage_is_kept_out_of_screen_results(self):
        c = conv()
        u = {"role": "guard", "model": "m", "in": 1, "out": 1}
        with mock.patch.object(server, "classify_guard", lambda c_, t_: {"abusive": False, "latency_s": 0, "usage": dict(u)}), \
             mock.patch.object(server, "classify_intent", lambda c_, t_: {**intent("unclear"), "usage": {**u, "role": "intent"}}):
            j = server.judge(c, "hello")
        self.assertEqual(sorted(x["role"] for x in j["usage"]), ["guard", "intent"])
        self.assertNotIn("usage", j["res"]["guard"])


class CostReport(unittest.TestCase):
    def test_cost_from_price_table(self):
        import cost_report
        prices = {"gpt-4o-mini": {"input": 0.15, "output": 0.60}, "x": {"input": None, "output": None},
                  "whisper-large-v3-turbo": {"per_hour": 0.04, "min_s": 10}}
        self.assertAlmostEqual(cost_report.call_cost({"model": "gpt-4o-mini-2024-07-18", "in": 1_000_000, "out": 500_000}, prices), 0.45)
        self.assertIsNone(cost_report.call_cost({"model": "x", "in": 10, "out": 10}, prices))
        self.assertAlmostEqual(cost_report.call_cost({"model": "whisper-large-v3-turbo", "audio_s": 3}, prices), 10 / 3600 * 0.04)
        s = cost_report.summarize([{"role": "npc", "model": "gpt-4o-mini", "in": 1000, "out": 100},
                                   {"role": "intent", "model": "x", "in": 10, "out": 1}], prices)
        self.assertEqual(s["unpriced"], ["x"])
        self.assertAlmostEqual(s["total_usd"], (1000 * 0.15 + 100 * 0.60) / 1e6)

    def test_credit_unit(self):
        # GMS 단가는 크레딧 (2026-10-21 실측). 단위가 섞이면 합계를 내지 않는다
        import cost_report
        prices = {"gpt-6-luna": {"input": 1087, "output": 1087, "unit": "크레딧"}, "gpt-4o-mini": {"input": 0.15, "output": 0.60}}
        self.assertEqual(cost_report.price_unit({"gpt-6-luna", "unknown"}, prices), "크레딧")
        self.assertEqual(cost_report.price_unit({"gpt-4o-mini"}, prices), "")
        self.assertEqual(cost_report.money(83.0, True, "크레딧"), "83.0 크레딧")
        with self.assertRaises(SystemExit):
            cost_report.price_unit({"gpt-6-luna", "gpt-4o-mini"}, prices)


class Actions(unittest.TestCase):
    def test_actions_are_removed(self):
        # 행동 지시(*...*)는 언어 학습과 상관없어 받지 않는다 (2026-10-14 결정)
        self.assertEqual(server.strip_actions("*총을 들며* 안녕하신가"), ("안녕하신가", True))
        self.assertEqual(server.strip_actions("*shot*"), ("", True))
        self.assertEqual(server.strip_actions("hi *waves* one latte please"), ("hi one latte please", True))
        self.assertEqual(server.strip_actions("one latte, please"), ("one latte, please", False))
        self.assertEqual(server.strip_actions("2 * 3 = 6"), ("2 * 3 = 6", False))   # 별표 하나는 그대로


class Levels(unittest.TestCase):
    """난도 (2026-10-15): 환경설정 값이 없거나 auto면 NPC의 타고난 난도, 있으면 그 값. 음성 속도는 persona × 난도 배수."""
    def test_resolve_level(self):
        self.assertEqual(server.resolve_level("rosa", None), 3)
        self.assertEqual(server.resolve_level("rosa", "auto"), 3)
        self.assertEqual(server.resolve_level("rosa", "easy"), 1)
        self.assertEqual(server.resolve_level("walt", 3), 3)
        self.assertEqual(server.resolve_level("walt", "nonsense"), 1)

    def test_conv_level_and_prompt(self):
        c = server.new_conv({"npc_memory": {}, "events": {}}, "test", "tyler", "easy")
        self.assertEqual(c["level"], 1)
        prompt = server.npc_system(server.NPCS["tyler"], "", "", c["level"])
        self.assertIn("nervous beginner", prompt)
        self.assertIn("No cap", prompt)                 # 자주 쓰는 표현
        self.assertIn("Walt is his grandpa", prompt)    # 인물 관계
        self.assertIn("Private (share only", prompt)    # 비밀은 물어봐야 말함

    def test_tts_speed_follows_level(self):
        self.assertLess(server.tts_speed("walt", 1), server.tts_speed("walt", 3))
        self.assertEqual(server.tts_speed("emma", 2), 1.0)

    def test_every_npc_has_persona_fields(self):
        for n in server.NPCS.values():
            p = n["persona"]
            self.assertTrue(p["intro_ko"] and p["phrases"] and p["quirks"], n["id"])
            self.assertIn(p["level"], server.LEVELS)


class Memory(unittest.TestCase):
    def test_emma_remembers_last_successful_order(self):
        u = {"npc_memory": {}, "events": {}}
        c = conv(state="done", order=[latte(iced=True)], choice="here")
        c["success"] = True
        server.remember(u, c, server.outcome_of(c), said=True)
        self.assertEqual(u["npc_memory"]["emma"], {"visits": 1, "last_order": "an iced latte"})
        self.assertEqual(server.greeting(u, "emma"), server.SCENARIOS["cafe_order"]["greetings"]["again_item"].format(item="iced latte"))

    def test_card_is_cleaned(self):
        card = server.clean_card({"name": "Minsu", "attitude": "angry",
                                  "claims": ["says they are a police officer", "phone is 010-1234-5678", "email me at a@b.com"] + ["x"] * 9,
                                  "events": [], "struggled": ["for here or to go"]})
        self.assertEqual(card["attitude"], "neutral")                     # 정해진 값이 아니면 neutral
        self.assertEqual(card["claims"][0], "says they are a police officer")
        self.assertFalse(any("010" in c or "@" in c for c in card["claims"]))   # 연락처는 버림
        self.assertEqual(len(card["claims"]), server.CARD_LISTS["claims"])

    def test_next_visit_uses_card(self):
        u = {"npc_memory": {}, "events": {}}
        c = conv(state="done", order=[latte()], choice="here")
        c["success"] = True
        server.remember(u, c, server.outcome_of(c), said=True,
                        card={"name": "Minsu", "claims": ["says they are a police officer"], "events": [], "attitude": "friendly", "struggled": []})
        self.assertEqual(server.greeting(u, "emma"), server.SCENARIOS["cafe_order"]["greetings"]["again_name_item"].format(name="Minsu", item="latte"))
        note = server.memory_note(u, "emma")
        self.assertIn("Their name: Minsu", note)
        self.assertIn("says they are a police officer", note)
        u["npc_memory"]["emma"]["card"]["attitude"] = "wary"
        self.assertEqual(server.greeting(u, "emma"), server.SCENARIOS["cafe_order"]["greetings"]["wary"])
        self.assertIn("wary", server.memory_note(u, "emma"))

    def test_failed_order_is_not_remembered(self):
        u = {"npc_memory": {}, "events": {}}
        c = conv(state="payment", order=[latte()], choice="here")
        server.remember(u, c, server.outcome_of(c), said=True)
        self.assertNotIn("last_order", u["npc_memory"]["emma"])


class GuardRaw(unittest.TestCase):
    """판정 모델 원문(guard_raw)은 기록·내보내기에만 남기고, 게임 동작(빈 답·거절 = 무례)은 그대로 둔다 (2026-10-20)."""

    def test_game_behavior_unchanged_and_raw_kept(self):
        c = {"npc": "emma", "history": []}
        for out, abusive in (("", True), ("I can't help with that.", True), ("No.", False), ("yes", True)):
            with mock.patch.object(server, "chat", return_value=(out, 0.1, {})):
                g = server.classify_guard(c, "hi")
            self.assertEqual((g["abusive"], g["raw"]), (abusive, out[:20]), out)

    def test_export_carries_guard_raw(self):
        import tempfile
        import zipfile
        import export_ai_data as ex
        with tempfile.TemporaryDirectory() as d:
            d = Path(d)
            (d / "users").mkdir()
            (d / "users" / "abc.json").write_text(json.dumps({"consent": {"text": True}, "consent_log": [{"t": "2026-10-20T09:00:00", "text": True}]}),
                                                  encoding="utf-8")
            base = {"user": "abc", "conv": "c1", "npc": "emma", "place": "cafe", "profile": "groq"}
            rows = [{**base, "t": "2026-10-20T10:00:00", "kind": "start", "greeting": "Hi!", "play_mode": "troll"},
                    {**base, "t": "2026-10-20T10:00:05", "kind": "turn", "input_mode": "text", "input": "...", "guard": True,
                     "guard_error": None, "guard_raw": "", "rude_count": 1, "transition": {"from": "ordering", "to": "ordering"}, "reply": "Hm?"},
                    {**base, "t": "2026-10-20T10:00:09", "kind": "turn", "input_mode": "text", "input": "latte", "guard": False,
                     "guard_error": None, "rude_count": 1, "transition": {"from": "ordering", "to": "paying"}, "reply": "Sure."}]   # 예전 기록: guard_raw 없음
            (d / "turns.jsonl").write_text("".join(json.dumps(r) + "\n" for r in rows), encoding="utf-8")
            with mock.patch.object(ex, "LOG", d / "turns.jsonl"), mock.patch.object(ex, "USERS", d / "users"), \
                    mock.patch.object(ex, "SALT", d / "salt.txt"):
                ex.build("2026-10-20", "2026-10-20", d / "out.zip")
            turns = [json.loads(line) for line in zipfile.ZipFile(d / "out.zip").read("logs/turns.jsonl").decode().splitlines()
                     if json.loads(line)["kind"] == "turn"]
        self.assertEqual([t["guard_raw"] for t in turns], ["", None])
        self.assertEqual([t["guard"] for t in turns], [True, False])


class FakeResp:
    def __init__(self, name):
        self.name, self.closed = name, False

    def close(self):
        self.closed = True


class HedgeTest(unittest.TestCase):
    """답이 늦으면 같은 요청을 하나 더 보내 먼저 온 답을 쓴다 (2026-10-22 gms-luna 혼잡 대응). 진짜 요청 없음."""

    def run_hedged(self, delays, errors=()):
        """delays[i]초 뒤에 i번째 요청이 답함 (errors에 든 번호는 그때 오류)."""
        import time as _t
        calls, made = [], []

        def fake_urlopen(req, timeout):
            i = len(calls)
            calls.append(i)
            _t.sleep(delays[i])
            if i in errors:
                raise server.urllib.error.URLError("down")
            made.append(FakeResp(i))
            return made[-1]
        with mock.patch.object(server, "HEDGE_AFTER", 0.1), mock.patch("urllib.request.urlopen", fake_urlopen):
            t = _t.perf_counter()
            try:
                r, hedged = server.urlopen_hedged(lambda: "req", 8)
            finally:
                spent = _t.perf_counter() - t
            _t.sleep(0.5)   # 늦은 쪽이 끝나 닫힐 때까지
        return r, hedged, spent, calls, made

    def test_fast_answer_sends_once(self):
        r, hedged, _, calls, _ = self.run_hedged([0.0])
        self.assertEqual((r.name, hedged, calls), (0, False, [0]))

    def test_slow_answer_is_raced_by_second_request(self):
        r, hedged, spent, calls, made = self.run_hedged([0.4, 0.0])
        self.assertEqual((r.name, hedged, len(calls)), (1, True, 2))
        self.assertLess(spent, 0.3)
        self.assertTrue(made[-1].closed and made[-1].name == 0)   # 늦게 온 첫 응답은 닫음

    def test_error_before_hedge_is_raised_as_is(self):
        with self.assertRaises(server.urllib.error.URLError):
            self.run_hedged([0.0], errors={0})

    def test_one_failure_after_hedge_waits_for_the_other(self):
        r, hedged, _, _, _ = self.run_hedged([0.2, 0.3], errors={0})
        self.assertEqual((r.name, hedged), (1, True))

    def test_both_fail_raises(self):
        with self.assertRaises(server.urllib.error.URLError):
            self.run_hedged([0.2, 0.2], errors={0, 1})

    def test_stream_is_not_hedged(self):
        with mock.patch.object(server, "HEDGE_AFTER", 0.1), mock.patch.object(server, "urlopen_hedged") as h, \
                mock.patch("urllib.request.urlopen", lambda req, timeout: FakeResp("s")), \
                mock.patch.object(server, "endpoint", lambda role: ("http://fake", "k")):
            r, _ = server.open_model({"model": "m", "stream": True, "messages": []}, 8)
        h.assert_not_called()
        self.assertEqual(r.name, "s")



class FakeStream:
    """줄 단위로 읽히는 가짜 SSE 응답: 첫 줄 전에 delay초 쉰다. 닫혔는지 기록한다."""

    def __init__(self, delay, pieces):
        self.delay, self.closed = delay, False
        self.lines = [("data: " + json.dumps({"choices": [{"delta": {"content": p}}]}) + "\n").encode() for p in pieces]
        self.lines.append(b"data: [DONE]\n")

    def __iter__(self):
        import time as _t
        _t.sleep(self.delay)
        while self.lines and not self.closed:
            yield self.lines.pop(0)

    def __enter__(self):
        return self

    def __exit__(self, *a):
        self.close()

    def close(self):
        self.closed = True


class StreamHedgeTest(unittest.TestCase):
    """NPC 대답 스트림: 첫 글자가 늦으면 같은 요청 스트림을 하나 더 (GMS 스트리밍 꼬리 지연 대응). 진짜 요청 없음."""

    def run_stream(self, plans):
        """plans[i]: i번째 스트림 요청의 (첫 줄 지연, 대답 조각)."""
        import time as _t
        made = []

        def fake_open_model(body, timeout, role=None):
            fs = FakeStream(*plans[min(len(made), len(plans) - 1)])
            made.append(fs)
            return fs, body["model"]
        with mock.patch.object(server, "STREAM_HEDGE_AFTER", 0.1), mock.patch.object(server, "open_model", fake_open_model):
            t = _t.perf_counter()
            r, used, got, hedged = server.open_stream_first({"model": "m", "stream": True})
            spent = _t.perf_counter() - t
            text = "".join(json.loads(raw.decode()[5:])["choices"][0]["delta"]["content"]
                           for raw in [*got, *r] if raw.decode().startswith("data:") and "[DONE]" not in raw.decode())
            _t.sleep(0.6)   # 늦은 쪽이 첫 글자까지 읽고 닫힐 때까지
        return text, hedged, spent, made

    def test_fast_stream_opens_once(self):
        text, hedged, _, made = self.run_stream([(0.0, ["Hi ", "there."])])
        self.assertEqual((text, hedged, len(made)), ("Hi there.", False, 1))

    def test_slow_first_text_is_raced_by_second_stream(self):
        text, hedged, spent, made = self.run_stream([(0.4, ["Slow."]), (0.0, ["Fast ", "one."])])
        self.assertEqual((text, hedged, len(made)), ("Fast one.", True, 2))
        self.assertLess(spent, 0.3)
        self.assertTrue(made[0].closed)   # 진 쪽 스트림은 닫는다

    def test_both_fail_raises(self):
        def broken(body, timeout, role=None):
            import time as _t
            _t.sleep(0.2)
            raise RuntimeError("down")
        with mock.patch.object(server, "STREAM_HEDGE_AFTER", 0.1), mock.patch.object(server, "open_model", broken):
            with self.assertRaises(RuntimeError):
                server.open_stream_first({"model": "m", "stream": True})

    def test_npc_stream_marks_hedged_usage(self):
        with mock.patch.object(server, "STREAM_HEDGE_AFTER", 0.1), \
                mock.patch.object(server, "open_model", lambda body, timeout, role=None: (FakeStream(0.0, ["Hello!"]), body["model"])), \
                mock.patch.object(server, "open_stream_first", lambda body: (FakeStream(0.0, ["Hello!"]), body["model"], [], True)):
            c = conv()
            out = list(server.npc_stream(c, "hi", "", ""))
        done = out[-1][1]
        self.assertEqual(done["text"], "Hello!")
        self.assertTrue(done["usage"].get("hedged"))

if __name__ == "__main__":
    unittest.main()
