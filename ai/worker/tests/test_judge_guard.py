"""의도 판정(/v1/judge)이 무례도 함께 판정하는 설정(JUDGE_GUARD). 무례 판정 전용 모델(/v1/guard의 GPU LoRA vLLM)을
따로 띄우지 않고 의도 판정 한 번으로 끝내 GPU 서버 메모리를 줄이려는 것이다. 꺼져 있으면 지금처럼 의도·사건만. 가짜 공급자라 진짜 호출 없음."""

import json

from test_api import judge_body

from app import config
from app import prompts as P
from app.schemas import Line, Npc, State
from conftest import make_client, ok

NPC = Npc(id="emma", name="Emma", role="the barista.", facts="", scene="Cafe.")
STATE = State(id="ordering", desc="waiting", intents=[{"id": "order_items", "desc": "orders"}, {"id": "unclear", "desc": "?"}])
HISTORY = [
    Line(who="me", text="hi"),
    Line(who="npc", text="Hello! What can I get you?"),
    Line(who="me", text="a latte"),
    Line(who="npc", text="Hot or iced?"),
    Line(who="me", text="hot"),
    Line(who="npc", text="Anything else?"),
]
ORDER = {"intents": ["order_items"], "items": [{"name": "latte", "iced": False, "qty": 1}], "choice": "none", "events": []}


def judge(provider, answer: dict | str, history=None, **settings) -> tuple[dict, list[dict]]:
    """반환: (응답 본문, 의도 판정 요청들)."""
    seen = []
    out = answer if isinstance(answer, str) else json.dumps(answer)
    provider.answers["intent"] = lambda b: seen.append(b) or ok(out)
    body = judge_body("One latte, please.")
    if history is not None:
        body["history"] = history
    with make_client(provider, **{"judge_guard": True, **settings}) as c:
        r = c.post("/v1/judge", json=body)
    assert r.status_code == 200, r.text
    return r.json(), seen


def test_combined_prompt_adds_rudeness_rules_and_recent_conversation():
    msgs = P.intent_messages(NPC, STATE, HISTORY, "give me coffee", with_guard=True)
    user = msgs[1]["content"]

    assert P.GUARD_RULES in user
    assert "Do not judge rudeness here" not in user
    # 무례는 앞 대화를 보고 판정한다(/v1/guard와 같은 마지막 4줄): 위협을 잇는 조용한 말
    assert "Recent conversation:\nLearner: a latte\nEmma: Hot or iced?\nLearner: hot\nEmma: Anything else?" in user
    assert "Learner: hi" not in user


def test_prompt_without_guard_is_unchanged():
    user = P.intent_messages(NPC, STATE, HISTORY, "give me coffee")[1]["content"]

    assert P.GUARD_RULES not in user and "Recent conversation:" not in user
    assert "Do not judge rudeness here" in user


def test_guard_system_prompt_still_uses_the_same_rules():
    assert P.GUARD_RULES in P.GUARD_SYSTEM
    assert P.GUARD_SYSTEM.startswith("You moderate") and P.GUARD_SYSTEM.endswith("yes (abusive) or no.")


def test_combined_schema_requires_abusive():
    schema = P.intent_schema(STATE, with_guard=True)

    assert schema["properties"]["abusive"] == {"type": "boolean"}
    assert "abusive" in schema["required"]
    assert "abusive" not in P.intent_schema(STATE)["properties"]


def test_abusive_line_returns_guard_and_rude_affinity(provider):
    body, seen = judge(provider, ORDER | {"abusive": True})

    assert body["guard"] == {"abusive": True, "error": None, "error_code": None}
    assert isinstance(body["guard_affinity_delta"], int) and body["guard_affinity_delta"] < 0
    assert body["intent"]["id"] == "order_items"
    assert "abusive" in seen[0]["response_format"]["json_schema"]["schema"]["required"]
    assert [c[0] for c in provider.calls] == ["intent"]  # 무례 판정을 따로 부르지 않는다


def test_polite_line_has_no_rude_affinity(provider):
    body, _ = judge(provider, ORDER | {"abusive": False})

    assert body["guard"] == {"abusive": False, "error": None, "error_code": None}
    assert body["guard_affinity_delta"] is None


def test_missing_abusive_is_undecided_not_rude(provider):
    """형식 강제가 풀린 대체 모드에서 abusive가 빠지거나 불리언이 아니면 미판정 (Spring은 무례로 세지 않는다)."""
    body, _ = judge(provider, ORDER | {"abusive": "yes"})

    assert body["guard"]["abusive"] is None and body["guard"]["error_code"] == "unparsed"
    assert body["guard_affinity_delta"] is None
    assert body["intent"]["id"] == "order_items"


def test_intent_failure_leaves_guard_undecided(provider):
    body, _ = judge(provider, "not json")

    assert body["intent"]["id"] == "unclear"
    assert body["guard"]["abusive"] is None and body["guard"]["error"]


def test_guard_off_keeps_judge_as_before(provider):
    body, seen = judge(provider, ORDER, judge_guard=False)

    assert "guard" not in body and "guard_affinity_delta" not in body  # 응답도 지금 그대로
    assert "abusive" not in seen[0]["response_format"]["json_schema"]["schema"]["properties"]


def test_action_only_line_has_no_guard_call(provider):
    with make_client(provider, judge_guard=True) as c:
        body = c.post("/v1/judge", json=judge_body("*waves*")).json()

    assert body["dropped"] is True and body["guard"] is None and body["guard_affinity_delta"] is None
    assert provider.calls == []


def test_judge_guard_setting_from_env(monkeypatch):
    env = {"AI_WORKER_TOKEN": "t", "LLM_PROFILE": "groq", "GROQ_API_KEY": "q"}
    monkeypatch.setattr(config, "load_dotenv", lambda *a, **kw: None)
    monkeypatch.setattr(config.os, "environ", env)
    assert config.Settings.from_env().judge_guard is False
    env["JUDGE_GUARD"] = "true"
    assert config.Settings.from_env().judge_guard is True
