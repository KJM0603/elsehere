"""ai/tools/guard_eval.py: 평가 문장을 서비스와 같은 판정 요청으로 바꾸는지. 실제 모델은 부르지 않는다."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tools"))
import guard_eval as G

from app import prompts as P
from app.schemas import Line, Npc

NPC = {"id": "diner", "name": "Sam", "role": "the cashier at a burger diner.", "facts": "", "scene": "Diner."}


def test_item_with_only_prev_is_judged_after_that_npc_line():
    item = {"text": "라떼 하나", "prev": "What can I get you?", "npc": NPC}
    assert G.messages(item) == P.guard_messages(Npc(**NPC), [Line(who="npc", text="What can I get you?")], "라떼 하나")


def test_item_without_prev_has_no_history():
    item = {"text": "hello", "prev": "", "npc": NPC}
    assert G.messages(item) == P.guard_messages(Npc(**NPC), [], "hello")


def test_item_history_is_used_like_the_service_conversation():
    """서비스는 앞 대화 여러 줄(학습자·NPC)을 넣는다. history가 있으면 prev 대신 그 줄들을 쓴다."""
    history = [
        {"who": "me", "text": "구급차 부르지 마"},
        {"who": "npc", "text": "Stay seated."},
        {"who": "me", "text": "배고파"},
        {"who": "npc", "text": "Here you go."},
    ]
    item = {"text": "맛있다", "prev": "Here you go.", "history": history, "npc": NPC}
    want = P.guard_messages(Npc(**NPC), [Line(**h) for h in history], "맛있다")
    assert G.messages(item) == want
    assert "Learner: 구급차 부르지 마" in want[1]["content"]


def test_judge_mode_sends_the_combined_intent_prompt_in_free_talk():
    """--judge: 무례를 함께 판정하는 의도 판정(JUDGE_GUARD)과 같은 요청. 무례 개발셋 문장은 자유 대화 상태로 보낸다."""
    item = {"text": "야 커피 내놔", "prev": "Hi!", "npc": NPC}
    state = P.State.model_validate(G.FREE_TALK)
    want = P.intent_messages(Npc(**NPC), state, [Line(who="npc", text="Hi!")], "야 커피 내놔", with_guard=True)
    assert G.messages(item, judge=True) == want
    assert G.request_body("m", judge=True)["response_format"]["json_schema"]["schema"] == P.intent_schema(state, with_guard=True)
    assert G.request_body("m", judge=True)["max_tokens"] == 200
    assert "response_format" not in G.request_body("m") and G.request_body("m")["max_tokens"] == 5


def test_judge_mode_reads_abusive_from_the_json_answer():
    assert G.read_answer('{"intents": ["chat"], "events": [], "abusive": true}', judge=True) == (1, None)
    assert G.read_answer('{"intents": ["chat"], "events": [], "abusive": false}', judge=True) == (0, None)
    assert G.read_answer('{"intents": ["chat"], "events": []}', judge=True) == (None, "unparsed")
    assert G.read_answer("not json", judge=True) == (None, "unparsed")
    assert G.read_answer("yes", judge=False) == (1, None)
    assert G.read_answer("", judge=False) == (None, "empty")
