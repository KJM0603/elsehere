"""AI 회화 코치 단일 호출의 프롬프트, 출력 스키마, 응답 파싱.
S15P31A305-2/3 티켓의 '공통 출력'을 그대로 따른다. 모델이 달라도 이 파일은 바꾸지 않는다(공정 비교)."""
import json, re

OUTPUT_KEYS = ["intent", "keywords", "say_this", "npc_response", "goal_success"]
# 프롬프트를 바꾸면 올린다. 결과(summary.md, raw.jsonl)에 기록되어 버전 간 비교에 쓴다.
# v1: 초기. v2: goal_success 판정 기준 구체화 + 성공/실패 예시 (공항 상황, 테스트셋에 없음)
PROMPT_VERSION = 2

SCHEMA = {
    "type": "object",
    "properties": {
        "intent": {"type": "string"},
        "keywords": {"type": "array", "items": {"type": "string"}},
        "say_this": {"type": "array", "items": {"type": "string"}},
        "npc_response": {"type": "string"},
        "goal_success": {"type": "boolean"},
    },
    "required": OUTPUT_KEYS,
    "additionalProperties": False,
}

SYSTEM = """You are an English speaking coach and role-play partner for a Korean learner (CEFR A2-B1).
The learner is doing a role-play. You receive the scenario, the learner's mission, the recent conversation, and the learner's latest utterance (from speech recognition; it may be incomplete or mix Korean and English).

Return ONE JSON object and nothing else, with exactly these keys:
- "intent": snake_case label of what the learner is trying to say (e.g. "request_window_seat"). Infer it even if the utterance is incomplete or in Korean.
- "keywords": 2-4 key English words the learner needs right now.
- "say_this": 1-2 short, natural English sentences the learner can say next, right now (max 12 words each, English only).
- "npc_response": what the NPC says next, in character, 1-2 short English sentences, consistent with the conversation.
- "goal_success": whether the whole mission is now complete. Split the mission into its parts and check each one against the conversation plus the latest utterance. The conversation may show only the most recent turns: if the NPC's lines show that a part was already handled earlier (for example, the NPC asks "Anything else?" after an order), count that part as done. Return true when every part is done, even if the learner keeps talking after that; return false if any part is still missing.

Example 1 (mission: "Check in for your flight and ask for an aisle seat." The NPC has already checked the learner in; latest utterance: "Um... aisle... 복도 쪽?"):
{"intent": "request_aisle_seat", "keywords": ["aisle", "seat"], "say_this": ["Could I have an aisle seat, please?"], "npc_response": "Sure, let me see what's available.", "goal_success": true}

Example 2 (mission: "Check in for your flight and ask for an aisle seat." Latest utterance: "Hello, I want check in."):
{"intent": "check_in", "keywords": ["check in", "passport"], "say_this": ["Hi, I'd like to check in, please."], "npc_response": "Of course. May I see your passport?", "goal_success": false}"""


def user_prompt(case: dict) -> str:
    ctx = "\n".join(f"{t['who']}: {t['text']}" for t in case["context"]) or "(conversation just started)"
    return (f"Scenario: {case['setting']}\nNPC role: {case['npc_role']}\nMission: {case['mission']}\n\n"
            f"Conversation so far:\n{ctx}\n\nLearner's latest utterance: {case['user_input']}")


def parse(raw: str):
    """(strict, lenient, error). strict: 응답 전체가 JSON. lenient: 코드펜스/앞뒤 설명을 걷어내고 첫 {..}를 파싱."""
    try:
        return json.loads(raw), None, None
    except Exception:
        pass
    m = re.search(r"\{.*\}", raw, re.S)
    if m:
        try:
            return None, json.loads(m.group(0)), "not pure JSON"
        except Exception as e:
            return None, None, f"invalid JSON: {e}"
    return None, None, "no JSON object"


def validate(obj) -> list[str]:
    """스키마 위반 목록 (빈 리스트면 통과)."""
    if not isinstance(obj, dict):
        return ["not an object"]
    errs = [f"missing {k}" for k in OUTPUT_KEYS if k not in obj]
    if "intent" in obj and not isinstance(obj["intent"], str): errs.append("intent type")
    for k in ("keywords", "say_this"):
        if k in obj and not (isinstance(obj[k], list) and all(isinstance(x, str) for x in obj[k])):
            errs.append(f"{k} type")
    if "npc_response" in obj and not isinstance(obj["npc_response"], str): errs.append("npc_response type")
    if "goal_success" in obj and not isinstance(obj["goal_success"], bool): errs.append("goal_success type")
    return errs


def normalize(obj):
    """서비스 서버가 적용할 후처리: 소형 모델이 자주 내는 형식 오류를 보정한다. (보정본, 적용한 보정 목록)
    의미를 바꾸지 않는 타입 보정만 한다. 키가 빠진 경우는 보정하지 않는다."""
    if not isinstance(obj, dict):
        return obj, []
    o, fixes = dict(obj), []
    for k in ("keywords", "say_this"):
        v = o.get(k)
        if isinstance(v, str):
            o[k], _ = [v], fixes.append(f"{k}: str->list")
        elif isinstance(v, list) and any(not isinstance(x, str) for x in v):
            o[k], _ = [str(x) for x in v], fixes.append(f"{k}: items->str")
    v = o.get("npc_response")
    if isinstance(v, list) and all(isinstance(x, str) for x in v):
        # 목록이면 대안 후보를 여러 개 낸 경우가 많다(EXAONE). 이어 붙이면 앞뒤가 안 맞으므로 첫 번째만 쓴다.
        o["npc_response"], _ = (v[0] if v else ""), fixes.append("npc_response: list->first")
    v = o.get("goal_success")
    if isinstance(v, str) and v.strip().lower() in ("true", "false"):
        o["goal_success"], _ = v.strip().lower() == "true", fixes.append("goal_success: str->bool")
    return o, fixes
