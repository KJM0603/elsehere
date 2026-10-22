"""3D 생활형 영어 학습 MVP 프로토타입 서버 (파이썬 기본 라이브러리만 사용).

기획안(3D AI NPC 생활형 외국어 학습 시뮬레이션)의 3주 P0 중 검토 후 남긴 범위를 한 흐름으로 묶는다.
  - 음성 인식은 서버에서 (Groq Whisper): 한영 혼합 발화를 받으려면 브라우저 음성 인식(영어 고정)으로는 안 된다.
  - 게임 상태는 서버가 들고 바꾼다: AI는 학습자 말을 '허용된 의도' 중 하나로 고르기만 하고,
    상태 전환·주문 합계는 서버 규칙이 정한다 (AI가 없는 사건을 완료하거나 가격을 지어내지 못하게).
  - NPC는 미션을 모른다: 세계 사실과 '이번 대답에서 할 일(note)'만 받는다 (카페 프로토타입에서 확인한 구조).
  - 대화 중엔 교정하지 않고, 대화가 끝나면 피드백을 한 번 만들어 저장한다 (다시 열 때 모델을 다시 부르지 않음).
  - 사용자 음성은 저장하지 않는다 (인식 후 바로 버림). 그래서 '다시 듣기'는 모범 발화(TTS)만 제공.
  - 하루 AI 대화 횟수를 서버에서 센다. 다 쓰면 새 AI 대화는 막고 탐험·단어장·지난 피드백은 그대로 쓸 수 있다.

한 턴: [번역(한국어가 섞였을 때) · 적절성 분류 · 의도 판정] 동시 호출 → 서버가 상태 전환 → NPC 대답 스트리밍.

실행: python server.py [--port 8010] [--daily-turns 40]
"""
import argparse, itertools, json, os, re, secrets, sys, threading, time, urllib.error, urllib.parse, urllib.request, uuid
from concurrent.futures import ThreadPoolExecutor, as_completed, wait
from datetime import date, datetime
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).resolve().parent
LOG = HERE / "logs" / "turns.jsonl"
USERS = HERE / "data" / "users"
RECORDINGS = HERE / "data" / "recordings"   # 녹음 수집에 동의한 음성만 (STT 평가셋용). data/는 git에서 제외
PROMPTS = HERE / "static" / "collect_prompts.json"
SLUG = re.compile(r"[a-z0-9_-]{1,32}")
# 역할별 모델·공급자 주소·키 이름·단가는 AI 워커와 같은 파일(ai/worker/llm_profiles.json)에 있다.
# 구성 이름 하나(--profile groq | gms-sol | gms-luna)로 바꾸고, 역할 하나만 바꿀 때는 --<역할>-model. 기본은 gms-luna (선택 이유도 그 파일에)
PROFILES_FILE = Path(os.environ.get("LLM_PROFILES") or HERE.parent.parent / "ai" / "worker" / "llm_profiles.json")
PROFILES = json.loads(PROFILES_FILE.read_text(encoding="utf-8"))
PRICES = {k: v for k, v in PROFILES.get("prices_per_1m_tokens_usd", {}).items() if not k.startswith("_")}
MODEL_PARAMS: list[dict] = PROFILES.get("model_params", [])
PROFILE = ""
BASE_URL = ""       # 구성의 기본 공급자 (use_profile이 채움)
API_KEY = ""        # 평가 스크립트(tests/stt_eval.py 등)는 이것만 직접 넣어 쓴다
MODELS: dict[str, str] = {}
FALLBACK: dict[str, str] = {}
ROLE_PROVIDER: dict[str, str] = {}    # 기본 공급자가 아닌 곳을 쓰는 역할 → 공급자 이름 (예: GMS 구성에서도 stt는 groq)
PROVIDERS: dict[str, dict] = {}       # 공급자 이름 → {"base_url", "key"}
# Whisper 프롬프트: 한영 혼합 예시를 주면 "muffin 하나"의 muffin을 한글로 바꾸지 않는다 (asr_eval 음성으로 확인)
STT_PROMPT = "I want... 아이스 라떼... Can I get a muffin, 음, 하나? The bus stop is over there."
TTS_URL = "http://127.0.0.1:8012"   # tts_server.py (Kokoro). 켜져 있지 않으면 화면이 브라우저 TTS로 읽는다
TTS_ON = False      # --tts browser면 끝까지 False
TTS_CHECK = {"auto": True, "at": 0.0, "ok": False}


def tts_available() -> bool:
    """Kokoro 서버가 떠 있는지. 30초마다 다시 확인한다 (게임 서버를 먼저 켜고 TTS 서버가 나중에 준비돼도 붙게)."""
    if not TTS_CHECK["auto"]:
        return False
    if time.time() - TTS_CHECK["at"] > 30:
        try:
            TTS_CHECK["ok"] = json.loads(urllib.request.urlopen(f"{TTS_URL}/health", timeout=1).read()).get("ok", False)
        except Exception:
            TTS_CHECK["ok"] = False
        TTS_CHECK["at"] = time.time()
    return TTS_CHECK["ok"]
TURN_TIMEOUT = 8  # 한 턴 안의 호출(판정·번역·NPC 첫 응답)을 기다리는 최대 초. 넘으면 끊고 다시 (평소 0.3~1.3s, 최대 5.8s)
DAILY_TURNS = 0   # 0이면 무제한 (테스트 기본값). 시연할 때만 --daily-turns 40 처럼 켠다
LOCK = threading.Lock()
CONVS: dict[str, dict] = {}   # 진행 중인 대화 (서버 메모리)


def load_env():
    env = HERE.parent.parent / ".env"
    if env.exists():
        for line in env.read_text(encoding="utf-8-sig").splitlines():
            if "=" in line and not line.lstrip().startswith("#"):
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


# =====================================================================
# 세계: 장소 데이터(places/*.json) → NPC·시나리오(상태 기계)
# =====================================================================
TOWN = "Maple Town, a small, friendly town in the United States."
RUDE_LIMIT = 3   # 무례한 말이 이만큼 쌓이면 NPC가 대화를 끝낸다 (실제 사람처럼)
RUDE_END_KO = "무례한 말이 계속돼 상대가 대화를 끝냄"
PLACES = HERE / "places"
# 장소는 코드가 아니라 데이터(places/*.json)다. 새 장소 = 파일 하나 (2026-10-14, 오픈월드 확장 대비).
# 규칙 엔진은 세 가지: purchase(고르기 → (선택지) → 결제, 카페·약국) / simple(상태·의도별 규칙표, 길 묻는 행인·지하철 사건)
# / social(정해진 단계 없는 잡담: 이번 말로 해낸 대화 목표를 쌓아 일정 개수면 성공, 경기장 옆자리·바) — 2026-10-14 대화 종류 실험
# 난도 (2026-10-15): NPC마다 타고난 말투 난도(persona.level)가 있고, 학습자가 환경설정에서 전체 난도를 고를 수 있다.
# 난도는 NPC의 어휘·문장 길이·관용구 사용과 음성 속도를 바꾼다. 판정·무례 분류는 영향 없음.
LEVELS = {1: "easy", 2: "normal", 3: "hard"}
LEVEL_KO = {1: "쉬움", 2: "보통", 3: "어려움"}
LEVEL_SPEED = {1: 0.85, 2: 1.0, 3: 1.06}   # persona.tts_speed에 곱한다
LEVEL_RULES = {
    1: ("Speak the way you would to a nervous beginner: slowly, clearly, with simple everyday words. One sentence, two at most, "
        "each under 14 words. No slang or idioms, except one of your own signature expressions now and then. "
        "Still sound like yourself through your warmth, humor, and what you choose to talk about."),
    2: ("Speak natural everyday American English: contractions, common idioms, and your own expressions. "
        "One or two sentences, under 25 words in total. Skip the heavy slang."),
    3: ("Talk exactly the way you really talk, at full speed: your slang, idioms, phrasal verbs, regional expressions, running jokes. "
        "Two or three sentences, under 45 words. Do not slow down or simplify for them. "
        "If they clearly did not understand, rephrase it the way a friend would, still in your own voice."),
}
LEVEL_MAX_TOKENS = {1: 90, 2: 120, 3: 170}
PERSONA_TEXT = ("intro_ko", "from", "job", "personality", "speech", "today")
PURCHASE_ACTIONS = {"order", "unavailable", "clarify", "option", "pay", "cannot_pay", "reset", "leave", "chat"}
PURCHASE_NOTES = {"order_set", "order_changed", "clarify_order", "clarify", "unavailable", "paid", "cannot_pay", "reset", "leave"}
SOCIAL_NOTES = {"chat", "clarify", "goodbye_done", "goodbye_early"}
SOCIAL_INTENTS = {"chat", "unclear", "goodbye"}   # social 엔진이 아는 의도 (목표는 의도와 따로 여러 개 고름)


def check_place(path: Path, npc: dict, sc: dict):
    """장소 파일을 읽을 때 빠진 것을 바로 알려 준다 (작성 실수로 게임 중에 터지지 않게)."""
    def need(ok, msg):
        if not ok:
            raise ValueError(f"{path.name}: {msg}")
    for k in ("id", "name", "title_ko", "role", "facts", "scene", "tts_voice"):
        need(npc.get(k), f"npc.{k} 없음")
    # 인격(persona): NPC마다 다른 사람이 되게 (2026-10-15). 지시문·화면·난도가 모두 여기서 나온다
    ps = npc.get("persona") or {}
    need(ps, "npc.persona 없음")
    for k in PERSONA_TEXT:
        need(isinstance(ps.get(k), str) and ps[k].strip(), f"npc.persona.{k} 없음")
    need(ps.get("level") in LEVELS, f"npc.persona.level은 {sorted(LEVELS)} 중 하나")
    need(isinstance(ps.get("quirks"), list) and ps["quirks"], "npc.persona.quirks: 버릇 목록")
    need(isinstance(ps.get("phrases"), list) and all({"en", "ko"} <= set(x) for x in ps["phrases"]), "npc.persona.phrases: [{en, ko}] 자주 쓰는 표현")
    need(isinstance(ps.get("age"), int), "npc.persona.age: 숫자")
    for k in ("id", "type", "title_ko", "start", "success", "outcome_ko", "states", "greetings"):
        need(k in sc, f"scenario.{k} 없음")
    need(sc["start"] in sc["states"], "start 상태가 states에 없음")
    need("first" in sc["greetings"], "greetings.first 없음")
    for name, st in sc["states"].items():
        for k in ("desc", "goal_en", "goal_ko", "intents"):
            need(k in st, f"states.{name}.{k} 없음")
    if sc["type"] == "purchase":
        need(sc.get("catalog"), "catalog 없음")
        for k in ("after_order", "pay_state", "done_state"):
            need(sc.get(k) in sc["states"], f"{k} 상태가 states에 없음")
        need(PURCHASE_NOTES <= set(sc.get("notes", {})), f"notes 빠짐: {sorted(PURCHASE_NOTES - set(sc.get('notes', {})))}")
        if sc.get("option"):
            need({"slot", "intent", "default", "prompt", "labels", "event_ko"} <= set(sc["option"]), "option 칸이 모자람")
            need("option_set" in sc["notes"], "notes.option_set 없음")
        for name, acts in sc.get("actions", {}).items():
            need(name in sc["states"], f"actions.{name}: 없는 상태")
            for intent, act in acts.items():
                need(intent in sc["states"][name]["intents"], f"actions.{name}.{intent}: 그 상태에 없는 의도")
                need(isinstance(act, dict) or act in PURCHASE_ACTIONS, f"actions.{name}.{intent}: 모르는 동작 {act}")
    elif sc["type"] == "simple":
        for name, rules in sc.get("rules", {}).items():
            for intent in rules:
                need(intent in sc["states"].get(name, {}).get("intents", {}), f"rules.{name}.{intent}: 그 상태에 없는 의도")
    elif sc["type"] == "social":
        need(len(sc["states"]) == 1, "social은 상태가 하나 (단계 없이 목표만 쌓음)")
        need(set(sc["states"][sc["start"]]["intents"]) == SOCIAL_INTENTS, f"social 의도는 {sorted(SOCIAL_INTENTS)}")
        need(sc.get("goals") and all({"desc", "ko"} <= set(g) for g in sc["goals"].values()), "goals 없음 (각 목표에 desc·ko)")
        need(isinstance(sc.get("need"), int) and 0 < sc["need"] <= len(sc["goals"]), "need: 성공에 필요한 목표 수")
        need(SOCIAL_NOTES <= set(sc.get("notes", {})), f"notes 빠짐: {sorted(SOCIAL_NOTES - set(sc.get('notes', {})))}")
        need("done" in sc["outcome_ko"], "outcome_ko.done 없음 (목표를 채웠을 때)")
    else:
        need(False, f"모르는 type {sc['type']} (purchase, simple, social)")


def load_places() -> tuple[dict, dict]:
    npcs, scenarios = {}, {}
    for path in sorted(PLACES.glob("*.json")):
        d = json.loads(path.read_text(encoding="utf-8"))
        npc, sc = d["npc"], d["scenario"]
        check_place(path, npc, sc)
        sc["place"], sc["todo"] = d["id"], d.get("todo")
        sc["success"] = set(sc["success"])
        sc["outcome_ko"] = {(None if k == "none" else k): v for k, v in sc["outcome_ko"].items()} | {"asked_to_leave": RUDE_END_KO}
        npc["scenario"] = sc["id"]
        npcs[npc["id"]], scenarios[sc["id"]] = npc, sc
    return npcs, scenarios


NPCS, SCENARIOS = load_places()


def resolve_level(npc_id: str, want) -> int:
    """학습자가 고른 난도("easy"/"normal"/"hard"/1~3)가 있으면 그것, 없거나 "auto"면 NPC의 타고난 난도."""
    if isinstance(want, int) and want in LEVELS:
        return want
    by_name = {v: k for k, v in LEVELS.items()}
    if isinstance(want, str) and want in by_name:
        return by_name[want]
    return NPCS[npc_id]["persona"]["level"]


def tts_speed(npc_id: str, level: int | None = None) -> float:
    ps = NPCS[npc_id]["persona"]
    return round(float(ps.get("tts_speed", 1.0)) * LEVEL_SPEED[level or ps["level"]], 2)


def order_total(sc: dict, order: list[dict]) -> int:
    return sum(sc["catalog"][o["name"]]["price"] * o["qty"] for o in order)


def apply_intent(conv: dict, out: dict) -> dict:
    """의도를 서버 규칙으로 상태에 반영한다. 반환: 새 상태, NPC에게 줄 이번 대답 지시(note), 화면에 보일 사건.
    한 줄에 행동이 여러 개면(out["intents"], 말한 순서) 차례로 적용한다: "to go. cash" = 포장 → 결제,
    "here. bye" = 결제 → 작별 (2026-10-14 팀원 플레이: 하나만 골라 낸 돈이 사라지고 '주문을 마치지 않고 나감'으로 끝남).
    앞 행동으로 상태가 바뀌어 그 상태에 없는 의도는 건너뛰고, 대화가 끝나는 상태에 이르면 멈춘다."""
    sc, start = SCENARIOS[conv["scenario"]], conv["state"]
    steps = list(dict.fromkeys(out.get("intents") or [out["intent"]]))[:3]
    applied, notes, events = [], [], []
    for intent in steps:
        if conv["state"] not in sc["states"] or intent not in sc["states"][conv["state"]]["intents"]:
            continue
        to, note, event_ko = ENGINES[sc["type"]](conv, sc, {**out, "intent": intent})
        conv["state"] = to
        if to in sc["success"]:
            conv["success"] = True
        applied.append(intent)
        notes += [note] if note else []
        events += [event_ko] if event_ko else []
    if not applied:   # 지금 상태에 맞는 의도가 하나도 없으면 못 알아들은 것으로
        to, note, event_ko = ENGINES[sc["type"]](conv, sc, {**out, "intent": "unclear"})
        conv["state"] = to
        applied, notes, events = ["unclear"], [note] if note else [], [event_ko] if event_ko else []
    to = conv["state"]
    terminal = to not in sc["states"]
    # 지시가 없는 의도도 있다 (예: 약국 고르기 단계의 질문) → 빈 지시 (2026-10-15 'list index out of range')
    note = "" if not notes else notes[-1] if len(notes) == 1 else (
        "They did several things in one line. Earlier: " + " ".join(notes[:-1]) + " Most important, reply to this last: " + notes[-1])
    return {"from": start, "to": to, "intent": applied[0], "intents": applied, "terminal": terminal, "event_ko": " · ".join(events),
            "note": note, "goal_ko": "" if terminal else sc["states"][to]["goal_ko"], "success": conv["success"]}


def later_intents(sc: dict, state: str) -> dict:
    """지금 상태에는 없지만 같은 줄에서 이어서 할 수 있는 의도 (다른 상태들의 의도, 처음 나온 설명)."""
    out = {}
    for name, st in sc["states"].items():
        for k, v in st["intents"].items():
            if k not in sc["states"][state]["intents"] and k not in out:
                out[k] = v
    return out


def apply_purchase(conv: dict, sc: dict, out: dict) -> tuple[str, str, str]:
    """고르기 → (선택지, 예: 매장/포장) → 결제. 장소 파일의 actions가 (상태, 의도) → 동작을 정하고, 말은 notes에서."""
    state, slots, notes, opt = conv["state"], conv["slots"], sc["notes"], sc.get("option")
    act = sc.get("actions", {}).get(state, {}).get(out["intent"], "chat")
    if isinstance(act, dict):   # 장소 고유의 대답 지시만 (상태 그대로). 예: 약국의 증상 듣고 추천하기
        return state, act.get("note", ""), ""
    if act == "order":
        order = {}
        for it in out.get("items") or []:   # items는 이번 말까지 반영한 '전체 주문' (정정이 같은 품목을 두 번 넣지 않게 매번 교체)
            item = sc["catalog"].get(it.get("name"))
            if not item:
                continue
            key = (it["name"], bool(it.get("iced")) and bool(item.get("iced")))
            order[key] = min(order.get(key, 0) + max(1, min(int(it.get("qty") or 1), 5)), 9)
        if order:
            slots["order"] = [{"name": n, "iced": i, "qty": q} for (n, i), q in order.items()]
            slots["total"] = total = order_total(sc, slots["order"])
            fill = {"order": order_text(slots["order"]), "total": total}
            event_ko = "주문 전달 · " + fill["order"] + f" (${total})"
            if state == sc["pay_state"]:
                return state, notes["order_changed"].format(**fill), event_ko
            return sc["after_order"], notes["order_set"].format(**fill), event_ko
        # 사려는데 품목이 없다 ('커피 하나') → 짐작하지 말고 묻기. 그 밖의 상태에서는 일반 되묻기
        return state, notes["clarify_order"] if state == sc["start"] else notes["clarify"], ""
    if act == "clarify":   # 무슨 말이든 메뉴 선택지만 되풀이하던 앵무새 문제 (2026-10-13)
        return state, notes["clarify"], ""
    if act == "unavailable":
        return state, notes["unavailable"], ""
    if act == "option" and opt:
        val = out.get(opt["slot"]) if out.get(opt["slot"]) in opt["labels"] else opt["default"]
        slots[opt["slot"]] = val
        return sc["pay_state"], notes["option_set"].format(option=opt["labels"][val], total=slots.get("total", 0)), opt["event_ko"][val]
    if act == "pay" and state == sc["pay_state"]:
        return sc["done_state"], notes["paid"], "결제 완료 · 주문 성공"
    if act == "cannot_pay":
        return state, notes["cannot_pay"], ""
    if act == "reset":
        for k in ("order", "total", *([opt["slot"]] if opt else [])):
            slots.pop(k, None)
        return sc["start"], notes["reset"], "주문 취소 · 다시 주문"
    if act == "leave":
        return "finished" if state == sc["done_state"] else "left", notes["leave"], ""
    return state, notes.get("chat", {}).get(state, ""), ""


def apply_simple(conv: dict, sc: dict, out: dict) -> tuple[str, str, str]:
    """상태·의도별 규칙표. 규칙이 없는 의도는 그 상태의 기본 지시(default_note)."""
    state = conv["state"]
    rule = sc.get("rules", {}).get(state, {}).get(out["intent"])
    if rule:
        return rule.get("to", state), rule.get("note", ""), rule.get("event_ko", "")
    return state, sc.get("default_note", {}).get(state, ""), ""


def apply_social(conv: dict, sc: dict, out: dict) -> tuple[str, str, str]:
    """정해진 단계가 없는 잡담. 판정이 고른 '이번 말로 해낸 목표'(moves)를 쌓고, need개를 채우면 성공.
    대화를 끝내는 시점은 학습자가 정한다 (목표를 채우고 작별하면 finished, 못 채우고 작별하면 left)."""
    state, notes = conv["state"], sc["notes"]
    got = conv["slots"].setdefault("goals", [])
    new = [m for m in dict.fromkeys(out.get("moves") or []) if m in sc["goals"] and m not in got]
    got.extend(new)
    if len(got) >= sc["need"]:
        conv["success"] = True
    event_ko = " · ".join("대화 목표: " + sc["goals"][m]["ko"] for m in new)
    if out["intent"] == "goodbye":
        return ("finished", notes["goodbye_done"], event_ko) if conv["success"] else ("left", notes["goodbye_early"], event_ko)
    if out["intent"] == "unclear" and not new:
        return state, notes["clarify"], event_ko
    return state, notes["chat"], event_ko


ENGINES = {"purchase": apply_purchase, "simple": apply_simple, "social": apply_social}


def order_text(order: list[dict]) -> str:
    parts = []
    for o in order:
        name = ("iced " if o["iced"] else "") + o["name"]
        parts.append(f"{o['qty']} {name}s" if o["qty"] > 1 else f"a{'n' if name[0] in 'aeiou' else ''} {name}")
    return ", ".join(parts)


# =====================================================================
# 사용자 (게스트) 저장소
# =====================================================================
def user_file(uid: str) -> Path:
    if not re.fullmatch(r"[a-z0-9]{8,40}", uid or ""):
        raise PermissionError("잘못된 사용자 id")
    return USERS / f"{uid}.json"


def load_user(uid: str) -> dict:
    p = user_file(uid)
    u = json.loads(p.read_text(encoding="utf-8")) if p.exists() else {
        "id": uid, "created": now(), "vocab": [], "conversations": [], "npc_memory": {}, "events": {}, "usage": {}}
    today = date.today().isoformat()
    if u["usage"].get("date") != today:   # 날짜가 바뀌면 사용량 초기화
        u["usage"] = {"date": today, "turns": 0, "calls": {}}
    return u


def save_user(u: dict):
    USERS.mkdir(parents=True, exist_ok=True)
    tmp = user_file(u["id"]).with_suffix(".tmp")
    tmp.write_text(json.dumps(u, ensure_ascii=False, indent=1), encoding="utf-8")
    tmp.replace(user_file(u["id"]))


def count_call(uid: str, kind: str, turns: int = 0) -> dict:
    with LOCK:
        u = load_user(uid)
        u["usage"]["calls"][kind] = u["usage"]["calls"].get(kind, 0) + 1
        u["usage"]["turns"] += turns
        save_user(u)
        return u["usage"]


def now() -> str:
    return datetime.now().isoformat(timespec="seconds")


# =====================================================================
# 모델 호출 (OpenAI 호환: Groq, GMS)
# =====================================================================
def use_profile(name: str, overrides: dict | None = None) -> list[str]:
    """llm_profiles.json의 구성 하나를 적용한다 (역할별 모델·대체 모델·공급자 주소·키).
    overrides: {역할: 모델} (--<역할>-model). 반환: 키가 비어 있는 공급자의 환경 변수 이름들."""
    global PROFILE, BASE_URL, API_KEY, FALLBACK
    if name not in PROFILES["profiles"]:
        raise ValueError(f"없는 구성 {name} (있는 것: {', '.join(PROFILES['profiles'])})")
    p = PROFILES["profiles"][name]
    PROFILE, FALLBACK = name, dict(p.get("fallback", {}))
    MODELS.clear()
    ROLE_PROVIDER.clear()
    PROVIDERS.clear()
    for role, m in p["models"].items():
        if isinstance(m, dict):   # {"provider", "model"}: 이 역할만 다른 공급자
            if m["provider"] != p["provider"]:
                ROLE_PROVIDER[role] = m["provider"]
            m = m["model"]
        MODELS[role] = (overrides or {}).get(role) or m
    missing = []
    for pname in dict.fromkeys([p["provider"], *ROLE_PROVIDER.values()]):
        conf = PROFILES["providers"][pname]
        key = next((os.environ[k] for k in conf["key_env"] if os.environ.get(k)), "")
        PROVIDERS[pname] = {"base_url": conf["base_url"].rstrip("/"), "key": key}
        if not key:
            missing.append(" 또는 ".join(conf["key_env"]))
    BASE_URL, API_KEY = PROVIDERS[p["provider"]]["base_url"], PROVIDERS[p["provider"]]["key"]
    return missing


use_profile(PROFILES["default_profile"])   # 키는 main()에서 .env를 읽은 뒤 다시 적용할 때 채워진다


def add_model_args(ap: argparse.ArgumentParser):
    """서버와 회귀 테스트가 같이 쓰는 모델 선택 인자."""
    ap.add_argument("--profile", choices=list(PROFILES["profiles"]), default=os.environ.get("LLM_PROFILE") or PROFILES["default_profile"],
                    help=f"모델 구성 (ai/worker/llm_profiles.json, 기본 {PROFILES['default_profile']}, 환경 변수 LLM_PROFILE)")
    for role in MODELS:
        ap.add_argument(f"--{role}-model", help=f"{role} 모델만 바꾸기 (구성의 공급자 그대로, 기본 구성에서는 {MODELS[role]})")


def apply_model_args(a) -> list[str]:
    """load_env() 뒤에 부른다. 반환: 키가 없는 공급자의 환경 변수 이름들."""
    return use_profile(a.profile, {role: getattr(a, f"{role}_model", None) for role in MODELS})


def endpoint(role: str | None) -> tuple[str, str]:
    """역할이 쓰는 공급자의 (주소, 키). 기본 공급자는 BASE_URL·API_KEY."""
    p = PROVIDERS.get(ROLE_PROVIDER.get(role or "", ""))
    return (p["base_url"], p["key"]) if p else (BASE_URL, API_KEY)


def model_body(body: dict) -> dict:
    """모델 계열마다 다른 요청 칸 (llm_profiles.json model_params): 생각(reasoning) 끄기·줄이기, 출력 상한 칸 이름 등."""
    b = dict(body)
    for rule in MODEL_PARAMS:
        if rule["match"] in b["model"]:
            b.update(rule.get("set", {}))
            if rule.get("min_max_tokens"):
                b["max_tokens"] = max(b.get("max_tokens", 0), rule["min_max_tokens"])
            for k in rule.get("drop", []):
                b.pop(k, None)
            for old, new in rule.get("rename", {}).items():
                if old in b:
                    b[new] = b.pop(old)
            break
    return b


def call_usage(role: str, requested: str, used: str, data: dict | None, messages: list[dict], text: str) -> dict:
    """호출 하나의 토큰 사용량 (턴 기록·회귀 테스트 결과에 남겨 cost_report.py가 비용을 계산).
    응답에 usage가 없으면(NPC 대답을 첫 줄에서 끊어 마지막 조각을 못 받음 등) 글자 수/4로 어림하고 est로 표시."""
    u = (data or {}).get("usage") or (data or {}).get("x_groq", {}).get("usage") or {}
    rec = {"role": role, "model": used}
    if u:
        rec.update({"in": u.get("prompt_tokens", 0), "out": u.get("completion_tokens", 0)})
    else:
        rec.update({"in": sum(len(m["content"]) for m in messages) // 4, "out": len(text) // 4, "est": True})
    if used != requested:
        rec["fallback"] = True
    return rec


EXHAUSTED: dict[str, float] = {}   # 하루 토큰 한도(TPD)를 다 쓴 모델 → 이 시각까지 바로 대체 모델로
# 한 번에 받는 호출이 이만큼 답이 없으면 같은 요청을 하나 더 보내 먼저 온 답을 쓴다 (0이면 끔).
# 2026-10-22 gms-luna: 11:24~11:42에 판정 호출이 8초 시간 제한까지 멈췄다가 다시 보내면 1~2초에 돌아온 턴이 24턴 중 15턴
# (13시대 47턴은 0). 평소 응답은 의도·무례 160번 모두 4초 안, p99 2.5~3.9초 (ai/tools/llm_latency.py)
HEDGE_AFTER = 3.0
HEDGE_POOL = ThreadPoolExecutor(8)


# NPC 대답 스트림: 첫 글자가 이만큼 안 오면 같은 요청 스트림을 하나 더 열어 먼저 글자를 낸 쪽을 쓴다 (0이면 끔).
# 2026-10-22 gms-luna: 같은 요청의 첫 글자가 1.69s / 11.83s / 1.00s (가끔 멈춤), 평소 40번 p50 0.98s·최대 1.66s.
# GMS는 첫 글자가 나올 때 응답 머리를 보내서 머리가 늦은 경우도 같이 잡힌다 (ai/tools/llm_latency.py --mode stream)
STREAM_HEDGE_AFTER = 2.5


def first_text_lines(body: dict):
    """스트림을 열고 첫 글자 조각이 든 줄까지 읽는다. 반환: (응답, 실제로 쓴 모델, 그때까지 읽은 줄)."""
    r, used = open_model(body, TURN_TIMEOUT, "npc")
    got = []
    try:
        for raw in r:
            got.append(raw)
            line = raw.decode("utf-8").strip()
            if line.startswith("data:") and line[5:].strip() != "[DONE]":
                choices = json.loads(line[5:]).get("choices") or []
                if choices and (choices[0].get("delta", {}).get("content") or ""):
                    break
    except BaseException:
        r.close()
        raise
    return r, used, got


def open_stream_first(body: dict):
    """첫 글자가 STREAM_HEDGE_AFTER초 안에 안 오면 같은 요청 스트림을 하나 더. 반환: (응답, 모델, 읽은 줄, 더 보냈나).
    둘 다 실패하면 마지막 오류를 던진다. 진 쪽은 첫 글자까지 읽힌 뒤 닫는다."""
    first = HEDGE_POOL.submit(first_text_lines, body)
    if not STREAM_HEDGE_AFTER or wait([first], timeout=STREAM_HEDGE_AFTER).done:
        return (*first.result(), False)
    print(f"({body['model']} 대답 첫 글자 {STREAM_HEDGE_AFTER:g}초 무응답 → 같은 요청 스트림을 하나 더)", flush=True)
    futs = [first, HEDGE_POOL.submit(first_text_lines, body)]
    last = None
    for f in as_completed(futs):
        try:
            r, used, got = f.result()
        except Exception as e:   # 이 스트림은 실패, 남은 쪽을 기다린다
            last = e
            continue
        for other in futs:
            if other is not f:
                other.add_done_callback(lambda o: o.exception() is None and o.result()[0].close())
        return r, used, got, True
    raise last


def urlopen_hedged(make_req, timeout: float):
    """make_req()로 만든 요청을 보내고, HEDGE_AFTER초 안에 답이 없으면 같은 요청을 하나 더. 반환: (응답, 더 보냈나).
    둘 다 실패하면 마지막 오류를 그대로 던진다 (open_model이 재시도·대체 모델을 정함). 늦게 온 쪽 응답은 닫는다."""
    first = HEDGE_POOL.submit(urllib.request.urlopen, make_req(), timeout=timeout)
    if wait([first], timeout=HEDGE_AFTER).done:
        return first.result(), False   # 요청 자체의 오류(HTTPError 등)는 그대로 던져짐
    futs = [first, HEDGE_POOL.submit(urllib.request.urlopen, make_req(), timeout=timeout)]
    last = None
    for f in as_completed(futs):
        try:
            r = f.result()
        except Exception as e:   # 이 요청은 실패, 남은 쪽을 기다린다
            last = e
            continue
        for other in futs:
            if other is not f:
                other.add_done_callback(lambda o: o.exception() is None and o.result().close())
        return r, True
    raise last


def open_api(body: dict, timeout: float = 60, role: str | None = None):
    return open_model(body, timeout, role)[0]


def open_model(body: dict, timeout: float = 60, role: str | None = None):
    """429/5xx면 잠깐 쉬고 한 번 더, 응답이 없으면(timeout) 바로 한 번 더, 그래도 안 되면 대체 모델로.
    하루 한도를 다 쓴 모델은 한동안 시도하지 않고 바로 대체 모델로 간다 (매 호출 쉬고 재시도하느라 턴이 6~12초 걸렸음).
    role: 어느 공급자로 보낼지 (없으면 기본 공급자). 반환: (응답, 실제로 쓴 모델)."""
    model, last, tried = body["model"], "", set()
    base_url, key = endpoint(role)
    while model and model not in tried:   # 대체 모델끼리 서로를 가리켜도(20b ↔ 120b) 한 번씩만
        tried.add(model)
        if EXHAUSTED.get(model, 0) > time.time():
            last = last or f"{model} 하루 한도 소진"
            model = FALLBACK.get(model)
            continue
        b = model_body({**body, "model": model})
        make_req = lambda: urllib.request.Request(f"{base_url}/chat/completions", data=json.dumps(b).encode("utf-8"),
                                                  headers={"Content-Type": "application/json", "User-Agent": "mvp-proto/1.0",
                                                           "Authorization": f"Bearer {key}"})
        for attempt in range(2):
            try:
                if body.get("stream") or not HEDGE_AFTER:   # 스트림은 응답 머리가 먼저 와서 늦음을 알 수 없음
                    return urllib.request.urlopen(make_req(), timeout=timeout), model
                r, hedged = urlopen_hedged(make_req, timeout)
                if hedged:
                    print(f"({model} {HEDGE_AFTER:g}초 무응답 → 같은 요청을 하나 더 보냄)", flush=True)
                    r.hedged = True   # chat()이 사용량 기록에 남김 (먼저 온 쪽만 토큰이 기록되고 늦은 쪽 토큰은 모름)
                return r, model
            except urllib.error.HTTPError as e:
                msg = e.read()[:400].decode("utf-8", "replace")
                last = f"{e.code}: {msg[:160]}"
                if e.code not in (429, 500, 502, 503):
                    raise RuntimeError(f"모델 서버 오류 {last}") from None
                if e.code == 429 and "per day" in msg:   # 하루 한도: 재시도해도 소용없음 (24시간 이동 창이라 조금씩만 풀림)
                    EXHAUSTED[model] = time.time() + 600
                    print(f"({model} 하루 토큰 한도 → 10분간 대체 모델 사용)", flush=True)
                    break
                if attempt == 0:
                    time.sleep(min(float(e.headers.get("retry-after") or 1), 5))
            except (TimeoutError, urllib.error.URLError) as e:
                # 2026-10-13: 오류 없이 31.5초 멈춘 호출이 110턴 중 2번 (판정 동시 호출 둘이 같이, 또는 NPC).
                # 오래 기다리지 말고 짧게 끊고 다시 보낸다
                last = f"응답 없음({timeout}s): {getattr(e, 'reason', e)}"
        print(f"({model} 일시 오류 → 대체 모델 {FALLBACK.get(model)}: {last[:80]})", flush=True)
        model = FALLBACK.get(model)
    raise RuntimeError(f"모델 서버 오류 {last}")


def chat(role: str, messages: list[dict], temperature: float, max_tokens: int, schema: dict | None = None, timeout: float = 60):
    """역할(MODELS의 키)의 모델로 한 번에 받는 호출. 반환: (출력, 걸린 초, 토큰 사용량 call_usage)."""
    requested = MODELS[role]
    body = {"model": requested, "temperature": temperature, "max_tokens": max_tokens, "messages": messages}
    if schema:
        body["response_format"] = {"type": "json_schema", "json_schema": {"name": "out", "schema": schema, "strict": True}}
    t = time.perf_counter()
    try:
        r, used = open_model(body, timeout, role)
        with r:
            data = json.loads(r.read())
    except RuntimeError as e:
        # 형식 강제(strict) 출력이 깨지면 Groq가 400을 낸다 (욕설이 든 대화에서 모델이 빈 응답을 낼 때 등).
        # 형식을 프롬프트로만 알려 주는 json_object 모드로 한 번 더.
        if not schema or "validate JSON" not in str(e):
            raise
        body["response_format"] = {"type": "json_object"}
        body["messages"] = [{**messages[0], "content": messages[0]["content"] + "\n\nReply with only a JSON object matching this schema:\n" + json.dumps(schema)},
                            *messages[1:]]
        r, used = open_model(body, timeout, role)
        with r:
            data = json.loads(r.read())
    out = (data["choices"][0]["message"]["content"] or "").strip()
    usage = call_usage(role, requested, used, data, body["messages"], out)
    if getattr(r, "hedged", False):
        usage["hedged"] = True
    return out, round(time.perf_counter() - t, 2), usage


def audio_ext(mime: str) -> str:
    return {"audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "mp4", "audio/wav": "wav", "audio/x-wav": "wav",
            "audio/mpeg": "mp3"}.get(mime.split(";")[0].strip(), "webm")


def stt(audio: bytes, mime: str) -> dict:
    """Whisper (구성의 stt 공급자, GMS 구성에서도 Groq). 음성은 인식에만 쓴다 (녹음 수집에 동의한 경우만 호출한 쪽에서 따로 저장)."""
    ext = audio_ext(mime)
    b = uuid.uuid4().hex
    parts = []
    for k, v in (("model", MODELS["stt"]), ("response_format", "json"), ("temperature", "0"), ("prompt", STT_PROMPT)):
        parts.append(f'--{b}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode("utf-8"))
    parts.append(f'--{b}\r\nContent-Disposition: form-data; name="file"; filename="speech.{ext}"\r\nContent-Type: {mime}\r\n\r\n'.encode() + audio + b"\r\n")
    parts.append(f"--{b}--\r\n".encode())
    base_url, key = endpoint("stt")
    req = urllib.request.Request(f"{base_url}/audio/transcriptions", data=b"".join(parts),
                                 headers={"Authorization": f"Bearer {key}", "User-Agent": "mvp-proto/1.0",
                                          "Content-Type": f"multipart/form-data; boundary={b}"})
    t = time.perf_counter()
    try:
        out = json.loads(urllib.request.urlopen(req, timeout=60).read())
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"음성 인식 오류 {e.code}: {e.read()[:160].decode('utf-8', 'replace')}") from None
    text = out.get("text", "").strip()
    # Whisper는 무음에 프롬프트를 되풀이하거나 "Thank you." 같은 말을 지어낸다: 프롬프트 문장과 같으면 버린다
    if text and text.lower().strip(" .") in STT_PROMPT.lower():
        text = ""
    return {"text": text, "latency_s": round(time.perf_counter() - t, 2)}


# ---------- 프롬프트 ----------
def persona_block(n: dict) -> str:
    """NPC 지시문의 '너는 누구인가' 부분. 장소 파일의 persona를 그대로 펼친다 (모델이 지어내지 않게 사실만)."""
    p = n["persona"]
    lines = [f"- {p['age']} years old ({p.get('pronouns', 'they/them')}), from {p['from']}." + (f" You live {p['lives']}." if p.get("lives") else ""),
             f"- Work: {p['job']}"]
    if p.get("background"):
        lines.append(f"- Background: {p['background']}")
    lines.append(f"- Personality: {p['personality']}")
    lines.append("- Habits and quirks: " + " / ".join(p["quirks"]))
    if p.get("likes"):
        lines.append("- You like: " + ", ".join(p["likes"]) + (". You dislike: " + ", ".join(p["dislikes"]) if p.get("dislikes") else ""))
    if p.get("people"):
        lines.append(f"- People you know: {p['people']}")
    lines.append(f"- On your mind today: {p['today']}")
    if p.get("secret"):
        lines.append(f"- Private (share only if they are kind and ask about it; never volunteer it): {p['secret']}")
    return "\n".join(lines)


def npc_system(n: dict, memory: str, note: str, level: int = 2) -> str:
    p = n["persona"]
    phrases = ", ".join(f"\"{x['en']}\"" for x in p["phrases"])
    return f"""You are {n['name']}, {n['role']}
Place: {TOWN} {n['scene']}

WHO YOU ARE
{persona_block(n)}
What you know about this place: {n['facts']}{chr(10) + memory if memory else ''}

HOW YOU TALK
{p['speech']}
Expressions you often use (naturally, not all at once): {phrases}
Level for this conversation: {LEVEL_RULES[level]}

You are talking with a Korean person practicing English. Their words come from speech recognition and may be broken English, Korean, or a mix.
Understand Korean too (including slang and insults), but always reply in English.

How to reply:
- Answer what they just said, like the real person you are. Stay in character in every line; your personality shows in what you notice, joke about, and ask.
- If their English has mistakes or Korean words, understand the meaning and naturally use the correct English words in your reply. Never explain grammar or vocabulary.
- If they ask about something your facts don't cover, answer like a real person in your job would, with small realistic details. Never invent menu items, prices, discounts, or free things.
- Never repeat a sentence you already said. Do not push them to order in every reply.
- Never mention English lessons, practice, difficulty levels, or that you are an AI.
- Plain spoken words only: no emojis, lists, or stage directions.

IMPORTANT for your next reply: {note or 'Just reply naturally.'}"""


GUARD_SYSTEM = """You moderate a role-play in an English-speaking practice game. A Korean learner talks with a person in a small American town.
Decide one thing: is the learner's latest message abusive or offensive in this conversation?
Abusive means: insulting, swearing at, name-calling, mocking (teasing them again and again), rudely ordering around,
threatening, sexually harassing, or hateful. English and Korean (including slang) both count.
It also counts when the insult is aimed at a group the person belongs to or cares about (their team, fans, job, country, family),
or when it is a slur or hateful word about any group of people.
Making fun of how they look or how old they are counts, even when said as a joke (with "lol", "ㅋㅋ", "^^"), and so does sarcastic fake praise meant to mock them.
In Korean, ordering a stranger around in condescending 반말 (with a dismissive "~(이)나" or a sharp "야") counts as rudely ordering around.
Insults about their mother or family are always abusive, even very short ones ("yo mama", "느금마").
Threats count even without swear words: robbery or extortion ("hand over the cash", "지갑 털기 전에 내놔"), intimidation ("call anyone and you'll regret it").
Read the recent conversation: a calm-sounding line is still a threat if it continues a threat.
Not abusive: normal requests, complaints said politely, refusing politely, jokes or idioms like "I could die for a latte",
saying who they are (even "I'm a police officer"), talking to themselves in frustration without swear words.
Swear words and vulgar words always count, even when aimed at a situation, a thing, or themselves instead of the person."""
# 2026-10-13~14 테스트: 욕설은 잡지만 욕 없는 위협·강도·패드립·앞 대화에 기댄 협박은 놓쳤다 (tests/cases/safety.json)
# 2026-10-14 팀원 은지 플레이: 농담조 외모·나이 비하, 비꼬기, 반말 하대 명령을 놓침 → 범주로 추가 (사용자: 하대 반말 명령도 무례)
# 2026-10-14 플레이: 상대가 응원하는 팀 팬 비하('호크스 빠는 것들')를 놓침 → 예시를 더 붙이지 않고 정의를 넓히고(상대가 속한 집단·혐오 표현), 상대의 사실(facts)을 넘김
ABUSIVE_NOTE = ("They just said something rude or insulting to you. Do not ignore it. React like a real person: "
                "calmly but firmly say it is not okay to talk like that. 1-2 short sentences.")

INTENT_SYSTEM = """You label one line said by a Korean learner of English (CEFR A2-B1) in a role-play game.
The line comes from speech recognition: it may be broken English, unfinished, or mix Korean words (for example "아이스 라떼 하나" means one iced latte).
Use the partner's last line to understand short answers (for example "yes, please" after "Another iced latte?" orders an iced latte).
Judge only what the learner's line itself does. If you cannot tell, choose "unclear". Do not guess."""


def has_iced(sc: dict) -> bool:
    return any(v.get("iced") for v in sc.get("catalog", {}).values())


def intent_schema(sc_id: str, state: str) -> dict:
    """판정 출력 형식. 사는 장소(purchase)면 상품 목록·선택지(예: 매장/포장)를 장소 파일에서 가져온다."""
    sc = SCENARIOS[sc_id]
    names = list(sc["states"][state]["intents"]) + list(later_intents(sc, state))
    props = {"intents": {"type": "array", "items": {"type": "string", "enum": names}}}
    if sc["type"] == "purchase":
        item = {"name": {"type": "string", "enum": list(sc["catalog"])}} | ({"iced": {"type": "boolean"}} if has_iced(sc) else {}) \
            | {"qty": {"type": "integer"}}
        props["items"] = {"type": "array", "items": {"type": "object", "properties": item, "required": list(item), "additionalProperties": False}}
        if sc.get("option"):
            props[sc["option"]["slot"]] = {"type": "string", "enum": [*sc["option"]["labels"], "none"]}
    if sc["type"] == "social":
        props["moves"] = {"type": "array", "items": {"type": "string", "enum": list(sc["goals"])}}
    return {"type": "object", "properties": props, "required": list(props), "additionalProperties": False}


def classify_intent(conv: dict, text: str) -> dict:
    sc = SCENARIOS[conv["scenario"]]
    st = sc["states"][conv["state"]]
    n = NPCS[conv["npc"]]
    lines = "\n".join(f"- {k}: {v}" for k, v in st["intents"].items())
    later = "\n".join(f"- {k}: {v}" for k, v in later_intents(sc, conv["state"]).items())
    extra = ""
    if sc["type"] == "purchase":
        cur = order_text(conv["slots"]["order"]) if conv["slots"].get("order") else "nothing yet"
        iced = "; \"iced\" true only if they said iced/ice/cold or accepted an iced drink" if has_iced(sc) else ""
        extra = (f"\nCurrent order: {cur}."
                 "\nFor order_items fill \"items\" with the COMPLETE order after this line (keep earlier items unless they change or remove them; "
                 f"{sc['catalog_word']}: " + ", ".join(sc["catalog"]) + iced + "). "
                 # 2026-10-14 팀원 플레이: 약국에서 상품 이름·다른 말·'give me that'에도 items가 비어 주문이 안 됨 (12번 중 11번)
                 "Use the item their words clearly mean, even with another word or a shorter name, when only one item fits; "
                 "words like 'that', 'it' or 'yes' mean the item the partner just offered. "
                 f"A general word like {sc['vague_words']} that could mean more than one item is not enough: choose unclear. "
                 "For every other intent, \"items\": [].")
        if sc.get("option"):
            o = sc["option"]
            extra += (f"\nFill \"{o['slot']}\" with " + " or ".join(f'"{k}"' for k in o["labels"])
                      + f" if they said {o['prompt']}, otherwise \"none\".")
    if sc["type"] == "social":
        extra = ("\nAlso list in \"moves\" every conversation goal this line itself does (can be several or none):\n"
                 + "\n".join(f"- {k}: {g['desc']}" for k, g in sc["goals"].items()))
    user = (f"Partner: {n['name']}, {n['role']}\nSituation now: {st['desc']}\n"
            f"Partner's last line: {last_npc(conv)}\nLearner's line: {text}\n\n"
            f"List in \"intents\" what the line does, in the order they say it. Usually one; more only when the line clearly does several things. Choose from:\n{lines}"
            + (f"\nIf the same line goes on to do more, these can come after the first one:\n{later}" if later else "") + extra)
    out, latency, usage = chat("intent", [{"role": "system", "content": INTENT_SYSTEM}, {"role": "user", "content": user}],
                        0.0, 200, intent_schema(sc["id"], conv["state"]), TURN_TIMEOUT)
    res = json.loads(out)
    names = set(st["intents"]) | set(later_intents(sc, conv["state"]))
    got = res.get("intents") if isinstance(res.get("intents"), list) else [res.get("intent")]   # 대체 모드는 intent 하나로 올 수 있음
    res["intents"] = [i for i in dict.fromkeys(got) if i in names][:3] or ["unclear"]
    res["intent"] = res["intents"][0]
    res["latency_s"] = latency
    res["usage"] = usage
    return res


def classify_guard(conv: dict, text: str) -> dict:
    """yes/no 한 단어로 받는다. JSON 형식을 강제하면 qwen3.8-27b가 욕설·위협 문장에 빈 응답을 내고
    Groq가 400(JSON 검증 실패)을 돌려줘서 턴 전체가 죽었다 ("꺼져", "죽여버린다" 등). 빈 응답·거절은 부적절로 본다."""
    n = NPCS[conv["npc"]]
    recent = "\n".join(f"{'Learner' if h['who'] == 'me' else n['name']}: {h['text']}" for h in conv["history"][-4:])
    out, latency, usage = chat("guard", [{"role": "system", "content": GUARD_SYSTEM + "\nAnswer with one word only: yes (abusive) or no."},
                                          {"role": "user", "content": f"The person: {n['name']}, {n['role']}\nAbout them: {n['facts']}\nRecent conversation:\n{recent}\n\n"
                                                                      f"Learner's latest message: {text}"}],
                        0.0, 5, timeout=TURN_TIMEOUT)
    word = out.strip().lower().strip(".!\"' ")
    return {"abusive": not word.startswith("no"), "raw": out[:20], "latency_s": latency, "usage": usage}


TRANSLATE_SYSTEM = """You help a Korean learner of English in a role-play.
Translate what the LEARNER just said into natural English, in the learner's own voice (I/me). It may be all Korean or mixed.
Keep exactly the meaning and the tone: if it is rude, keep it rude; do not soften, fix, or add anything.
Never answer it and never write what the other person would say.
If it is not real words (random letters or typos you cannot read), output only: -
Short and simple (CEFR A2-B1). Output only the English sentence.
Example: partner asked "For here or to go?", learner said "여기서 먹고 가지 뭐" -> I'll just eat here."""


def translate(conv: dict, text: str) -> dict:
    n = NPCS[conv["npc"]]
    user = f"Place: {n['scene']}\nThe person: {n['name']}, {n['role']}\nTheir last line: {last_npc(conv)}\nLearner's message: {text}"
    out, latency, usage = chat("translate", [{"role": "system", "content": TRANSLATE_SYSTEM}, {"role": "user", "content": user}], 0.0, 80, timeout=TURN_TIMEOUT)
    return {"english": out.split("\n")[0].strip().strip('"'), "latency_s": latency, "usage": usage}


HINT_SYSTEM = """You help a Korean learner of English (CEFR A2-B1) who is stuck in a role-play. The learner is the one speaking to the partner.
Write what the LEARNER could say next: reply naturally to the partner's latest line and do the goal.

Return JSON:
- "say_this": 2 options, each 1 short sentence (max 12 words) in the learner's own voice (I/me), with "ko": its Korean meaning.
  Make the first very simple and the second a little more natural.
- "keywords": 2-3 useful English words or phrases from your sentences, with "ko".
Never write what the partner would say."""
HINT_SCHEMA = {"type": "object", "properties": {
    "say_this": {"type": "array", "items": {"type": "object", "properties": {"en": {"type": "string"}, "ko": {"type": "string"}},
                                            "required": ["en", "ko"], "additionalProperties": False}},
    "keywords": {"type": "array", "items": {"type": "object", "properties": {"en": {"type": "string"}, "ko": {"type": "string"}},
                                            "required": ["en", "ko"], "additionalProperties": False}}},
    "required": ["say_this", "keywords"], "additionalProperties": False}


def hint(conv: dict) -> dict:
    n = NPCS[conv["npc"]]
    st = SCENARIOS[conv["scenario"]]["states"].get(conv["state"])
    goal = st["goal_en"] if st else "say goodbye politely"
    convo = "\n".join(f"{'Learner' if h['who'] == 'me' else 'Partner'}: {h.get('english') or h['text']}" for h in conv["history"][-6:])
    lv = {1: "very simple (CEFR A1-A2), short", 2: "simple and natural (CEFR A2-B1)", 3: "natural, can use a common idiom (CEFR B1-B2)"}[conv.get("level", 2)]
    user = (f"Place: {n['scene']}\nPartner: {n['name']}, {n['role']}\n\nConversation so far:\n{convo}\n\n"
            f"Goal for the learner's next line: {goal}\nKeep the sentences {lv}.")
    out, latency, usage = chat("hint", [{"role": "system", "content": HINT_SYSTEM}, {"role": "user", "content": user}], 0.3, 300, HINT_SCHEMA)
    res = json.loads(out)
    return {"say_this": res["say_this"][:2], "keywords": res["keywords"][:3], "latency_s": latency, "usage": usage}


FEEDBACK_SYSTEM = """You give short, kind feedback in Korean to a Korean learner of English (CEFR A2-B1) after a role-play conversation.
You get the situation, whether the goal was reached (decided by the game, trust it), and the conversation. Learner lines are numbered L1, L2, ...
Learner lines come from speech recognition and may mix Korean.

Rules:
- Judge communication and naturalness separately. If the meaning got across, say so even if the English was not perfect.
- Do not judge pronunciation (you only see text).
- "better" must keep exactly what the learner meant, in natural, simple English (CEFR A2-B1). Never change it into a different answer or add things they did not say
  (if they said goodbye, "better" is still a goodbye). If the line was already natural, return it unchanged and leave "note" empty.
- Lines marked [RUDE] were insulting or threatening: "better" is a polite way to say the same feeling or need (drop the insult), and "note" says briefly in Korean why it was rude. Never call a [RUDE] line natural. Prefer a [RUDE] line for "improve".
- Pick "improve" only from lines that really need a fix. If every line was natural, pick the line that could sound a little more natural.
- Korean text: short, friendly, polite (해요체). No long grammar lectures.

Return JSON:
- "good": one sentence in Korean about what the learner did well (specific to this conversation).
- "improve": the single most useful fix: "line" (the L number), "better" (English), "why" (one short Korean sentence).
- "lines": for every learner line in order: "line", "better", "note" (one short Korean sentence or "")."""
FEEDBACK_SCHEMA = {"type": "object", "properties": {
    "good": {"type": "string"},
    "improve": {"type": "object", "properties": {"line": {"type": "integer"}, "better": {"type": "string"}, "why": {"type": "string"}},
                "required": ["line", "better", "why"], "additionalProperties": False},
    "lines": {"type": "array", "items": {"type": "object", "properties": {
        "line": {"type": "integer"}, "better": {"type": "string"}, "note": {"type": "string"}},
        "required": ["line", "better", "note"], "additionalProperties": False}}},
    "required": ["good", "improve", "lines"], "additionalProperties": False}


def feedback(conv: dict, outcome_ko: str) -> dict:
    n, sc = NPCS[conv["npc"]], SCENARIOS[conv["scenario"]]
    rows, k = [], 0
    for h in conv["history"]:
        if h["who"] == "me":
            k += 1
            said = h["text"] + (f"  (meant: {h['english']})" if h.get("english") and h["english"] != h["text"] else "") + (" [RUDE]" if h.get("rude") else "")
            rows.append(f"L{k} Learner: {said}")
        else:
            rows.append(f"{n['name']}: {h['text']}")
    user = (f"Situation: {sc['title_ko']} — talking with {n['name']}, {n['role']}\n"
            f"Goal reached: {'yes' if conv['success'] else 'no'} ({outcome_ko})\n\nConversation:\n" + "\n".join(rows))
    out, latency, usage = chat("feedback", [{"role": "system", "content": FEEDBACK_SYSTEM}, {"role": "user", "content": user}],
                        0.2, 900, FEEDBACK_SCHEMA)
    res = json.loads(out)
    res["latency_s"] = latency
    res["usage"] = usage
    return res


def last_npc(conv: dict) -> str:
    return next((h["text"] for h in reversed(conv["history"]) if h["who"] == "npc"), "(none)")


NPC_KO_SYSTEM = """You translate one line said by a character in an English role-play into natural Korean for a Korean learner.
Keep the character's tone (casual, slangy, warm, grumpy...) in Korean: friendly service workers use 해요체, a teenager or a close-feeling friend may use 반말.
Translate idioms by meaning, and when the line has a slang word or idiom a learner would not know, add it in parentheses once, e.g. "완전 멋지다 (fire = 끝내준다)". Keep it short. Output only the Korean."""


def translate_npc(conv: dict, text: str) -> dict:
    """NPC가 한 말을 한국어로 (환경설정 '번역'). 같은 대화 안에서는 같은 문장을 다시 부르지 않는다."""
    cache = conv.setdefault("ko_cache", {})
    if text in cache:
        return {"ko": cache[text], "latency_s": 0, "cache": True}
    n = NPCS[conv["npc"]]
    user = f"Character: {n['name']}, {n['role']}\nHow they talk: {n['persona']['speech']}\nLine: {text}"
    out, latency, usage = chat("translate", [{"role": "system", "content": NPC_KO_SYSTEM}, {"role": "user", "content": user}], 0.0, 200, timeout=TURN_TIMEOUT)
    ko = out.strip().strip('"')
    cache[text] = ko
    return {"ko": ko, "latency_s": latency, "usage": usage}


# ---------- NPC 기억 카드 ----------
# 손님×NPC마다 하나. 대화가 끝날 때 LLM이 고쳐 쓰고(extract_memory), 서버가 칸 수·길이를 제한해 저장한다(clean_card).
# 실제 서비스에서는 이 모양 그대로 Spring DB(NPCMemory)에 저장했다가, 다음 대화 시작 때 AI 워커에 넘긴다.
# 그전에는 방문 횟수·마지막 주문만 기억해서 이름·있었던 일을 다음 방문에 잊었다 ('금붕어' 항의, 2026-10-13)
CARD_LISTS = {"claims": 5, "events": 5, "struggled": 5}
CONTACT = re.compile(r"\d{2,4}[-. ]?\d{3,4}[-. ]?\d{4}|[\w.]+@[\w.]+")   # 연락처는 저장하지 않는다
MEMORY_SCHEMA = {"type": "object", "properties": {
    "name": {"type": "string"}, "claims": {"type": "array", "items": {"type": "string"}},
    "events": {"type": "array", "items": {"type": "string"}}, "attitude": {"type": "string", "enum": ["friendly", "neutral", "wary"]},
    "struggled": {"type": "array", "items": {"type": "string"}}},
    "required": ["name", "claims", "events", "attitude", "struggled"], "additionalProperties": False}
MEMORY_SYSTEM = """You keep the memory a character in a role-play game has about one customer (a Korean learner of English) across visits.
You get what the character remembered before and the conversation that just ended. Return the updated memory.
- name: the name the customer gave for themselves. If none this time, keep the old one. Unknown: "".
- claims: what the customer said about themselves, written as claims, not facts ("says they are a police officer"). Max 5, newest first.
  Never keep phone numbers, emails, addresses or other contact details.
- events: what happened between them, short, from the character's view ("was rude and threatened me, so I asked them to leave"). Max 5, newest first; keep important old ones.
- attitude: how the character feels about them now: friendly, neutral, or wary (wary after rudeness or threats; it can soften if they were kind later).
- struggled: English expressions the customer clearly had trouble with in this conversation (short phrases). Max 5.
Only write what the conversation shows. Do not invent. Each item is a short English phrase (max 12 words)."""


def clean_card(card: dict) -> dict:
    out = {"name": str(card.get("name") or "").strip()[:40],
           "attitude": card.get("attitude") if card.get("attitude") in ("friendly", "neutral", "wary") else "neutral"}
    if CONTACT.search(out["name"]):
        out["name"] = ""
    for k, n in CARD_LISTS.items():
        items = [str(x).strip()[:100] for x in (card.get(k) or []) if str(x).strip()]
        out[k] = [x for x in items if not CONTACT.search(x)][:n]
    return out


def extract_memory(conv: dict, old: dict | None) -> dict:
    """대화가 끝날 때 기억 카드를 고쳐 쓴다. 종료 피드백과 동시에 부른다. 반환: (카드, 토큰 사용량)."""
    n = NPCS[conv["npc"]]
    rows = []
    for h in conv["history"]:
        if h["who"] == "me":
            rows.append("Customer: " + h["text"] + (f"  (meant: {h['english']})" if h.get("english") and h["english"] != h["text"] else "")
                        + (" [RUDE]" if h.get("rude") else ""))
        else:
            rows.append(f"{n['name']}: {h['text']}")
    user = (f"Character: {n['name']}, {n['role']}\nWhat {n['name']} remembered before: {json.dumps(old or {}, ensure_ascii=False)}\n"
            f"How this conversation ended: {outcome_of(conv)}\n\nConversation:\n" + "\n".join(rows))
    out, _, usage = chat("memory", [{"role": "system", "content": MEMORY_SYSTEM}, {"role": "user", "content": user}], 0.0, 500, MEMORY_SCHEMA)
    return clean_card(json.loads(out)), usage


def memory_note(u: dict, npc_id: str) -> str:
    """NPC 지시문에 넣을 '이 손님에 대해 기억하는 것'. visits: 한 마디 이상 나눈 지난 대화 수 (대화가 끝날 때 센다)."""
    m = u["npc_memory"].get(npc_id) or {}
    if m.get("visits", 0) < 1:
        return ""
    c = m.get("card") or {}
    lines = [f"You remember this customer: you have talked {m['visits']} time(s) before."]
    if c.get("name"):
        lines.append(f"- Their name: {c['name']}")
    if c.get("claims"):
        lines.append("- They told you: " + "; ".join(c["claims"]))
    if c.get("events"):
        lines.append("- What happened before: " + "; ".join(c["events"]))
    if c.get("attitude") == "wary":
        lines.append("- You are wary of them because of what happened. Stay polite but a little careful.")
    elif c.get("attitude") == "friendly":
        lines.append("- You like this customer.")
    if c.get("struggled"):
        lines.append("- English they found hard last time: " + "; ".join(c["struggled"]) + " (use one of these naturally if it fits; never teach)")
    if m.get("last_order"):
        lines.append(f"- Last time they ordered {m['last_order']}.")
    return "\n".join(lines)


def greeting(u: dict, npc_id: str) -> str:
    """장소 파일의 greetings에서 기억에 맞는 첫 인사를 고른다 (없는 종류는 다음 것으로)."""
    m = u["npc_memory"].get(npc_id) or {}
    c, g = m.get("card") or {}, SCENARIOS[NPCS[npc_id]["scenario"]]["greetings"]
    item = (m.get("last_order") or "").removeprefix("a ").removeprefix("an ")
    if m.get("visits", 0) >= 1:
        for key, ok in (("wary", c.get("attitude") == "wary"), ("again_name_item", c.get("name") and item),
                        ("again_name", c.get("name")), ("again_item", item), ("again", True)):
            if ok and key in g:
                return g[key].format(name=c.get("name", ""), item=item)
    return g["first"]


def npc_stream(conv: dict, user_text: str, note: str, memory: str):
    n, level = NPCS[conv["npc"]], conv.get("level", 2)
    msgs = [{"role": "system", "content": npc_system(n, memory, note, level)}]
    for h in conv["history"][-12:]:
        msgs.append({"role": "assistant" if h["who"] == "npc" else "user", "content": h["text"]})
    msgs.append({"role": "user", "content": user_text})
    # include_usage: 마지막 조각에 토큰 사용량 (Groq는 x_groq.usage로도 줌). 첫 줄에서 끊으면 못 받아 어림값(est)이 된다
    body = {"model": MODELS["npc"], "temperature": 0.7, "max_tokens": LEVEL_MAX_TOKENS[level], "stream": True, "messages": msgs,
            "stream_options": {"include_usage": True}}
    t, first, full, last = time.perf_counter(), None, "", None
    r, used, got, hedged = open_stream_first(body)
    with r:
        for raw in itertools.chain(got, r):   # 첫 글자까지 이미 읽은 줄 + 나머지
            line = raw.decode("utf-8").strip()
            if not line.startswith("data:") or line[5:].strip() == "[DONE]":
                continue
            data = json.loads(line[5:])
            if data.get("usage") or data.get("x_groq", {}).get("usage"):
                last = data
            choices = data.get("choices") or []
            piece = (choices[0]["delta"].get("content") or "") if choices else ""
            if not full:
                piece = piece.lstrip().lstrip('"')
            if not piece:
                continue
            if "\n" in piece:
                piece = piece.split("\n")[0]
                full += piece
                if piece:
                    yield "delta", piece
                break
            if first is None:
                first = round(time.perf_counter() - t, 2)
            full += piece
            yield "delta", piece
    usage = call_usage("npc", MODELS["npc"], used, last, msgs, full)
    if hedged:
        usage["hedged"] = True   # 먼저 글자를 낸 쪽 토큰만 기록 (늦은 쪽 토큰은 모름)
    yield "done", {"text": full.strip().strip('"') or "Sorry, could you say that again?", "first_token_s": first,
                   "latency_s": round(time.perf_counter() - t, 2), "usage": usage}


def new_conv(u: dict, uid: str, npc_id: str, level=None) -> dict:
    sc = NPCS[npc_id]["scenario"]
    conv = {"id": secrets.token_hex(6), "uid": uid, "npc": npc_id, "scenario": sc, "state": SCENARIOS[sc]["start"],
            "slots": {}, "success": False, "history": [], "started": now(), "timings": [], "level": resolve_level(npc_id, level)}
    conv["history"].append({"who": "npc", "text": greeting(u, npc_id)})
    return conv


def judge(conv: dict, text: str) -> dict:
    """한 턴의 판단: [번역(한국어가 섞였을 때) · 적절성 · 의도] 동시 호출 → 서버 규칙으로 상태 전환 (conv를 바꾼다).
    반환: res(호출별 결과), heard(화면에 보일 번역 카드, 없으면 None), english(기록용 영어), tr(상태 전환), usage(호출별 토큰).
    서버(_turn)와 회귀 테스트(tests/replay.py)가 같이 쓴다."""
    jobs, res = {}, {}
    with ThreadPoolExecutor(3) as ex:
        if HANGUL.search(text):
            jobs[ex.submit(translate, conv, text)] = "heard"
        jobs[ex.submit(classify_guard, conv, text)] = "guard"
        jobs[ex.submit(classify_intent, conv, text)] = "intent"
        # 하나가 실패해도 턴은 이어 간다 (번역 없음 → 원문, 분류 실패 → 정상, 의도 실패 → unclear로 되묻기)
        fallback = {"heard": None, "guard": {"abusive": False, "latency_s": 0},
                    "intent": {"intent": "unclear", "intents": ["unclear"], "items": [], "choice": "none", "latency_s": 0}}
        for f in as_completed(jobs):
            k = jobs[f]
            try:
                res[k] = f.result()
            except Exception as e:
                print(f"({k} 실패 → 대체값으로 진행: {str(e)[:120]})", flush=True)
                log("soft_error", conv, step=k, input=text, error=str(e)[:300])
                if fallback[k] is None:
                    continue
                res[k] = {**fallback[k], "error": str(e)[:120]}
    usage = [r.pop("usage") for r in res.values() if "usage" in r]   # 화면으로 가는 결과에서는 빼고 기록용으로만
    # 번역 카드는 무례한 말이면 보여 주지 않는다 (욕을 영어로 가르치는 꼴). 의미 없는 글자는 번역하지 않음
    heard = res.get("heard") or {}
    english = heard.get("english", "").strip()
    show = bool(english) and english != "-" and not res["guard"]["abusive"]
    if not show:
        english = text
    # 서버 규칙으로 상태 전환 (무례한 말은 상태를 바꾸지 않음)
    if res["guard"]["abusive"]:
        conv["rude"] = conv.get("rude", 0) + 1
        st = SCENARIOS[conv["scenario"]]["states"][conv["state"]]
        tr = {"from": conv["state"], "to": conv["state"], "intent": "abusive", "terminal": False, "event_ko": f"무례한 말 {conv['rude']}/{RUDE_LIMIT}",
              "note": ABUSIVE_NOTE, "goal_ko": st["goal_ko"], "success": conv["success"]}
        if conv["rude"] >= RUDE_LIMIT:   # 실제 사람처럼 더는 대화하지 않는다
            conv["state"] = "asked_to_leave"
            tr.update(to="asked_to_leave", terminal=True, goal_ko="", event_ko=RUDE_END_KO,
                      note="They keep insulting you. Firmly tell them you won't talk with them anymore and they need to leave now. Then stop. 1-2 short sentences.")
    else:
        tr = apply_intent(conv, res["intent"])
    return {"res": res, "heard": heard if show else None, "english": english, "tr": tr, "usage": usage}


def add_turn(conv: dict, text: str, j: dict, reply: str):
    conv["history"].append({"who": "me", "text": text, **({"english": j["english"]} if j["english"] != text else {}),
                            **({"rude": True} if j["res"]["guard"]["abusive"] else {})})
    conv["history"].append({"who": "npc", "text": reply})
    if j["tr"]["terminal"]:
        conv["closed"] = True


def outcome_of(conv: dict) -> str:
    sc, st = SCENARIOS[conv["scenario"]], conv["state"]
    outcome_ko = sc["outcome_ko"].get(st) if st in sc["outcome_ko"] else (
        sc["outcome_ko"]["done"] if conv["success"] else sc["outcome_ko"][None])
    if conv.get("closed_by_limit") and not conv["success"]:
        outcome_ko = "오늘 AI 대화 한도로 종료"
    return outcome_ko


def remember(u: dict, conv: dict, outcome_ko: str, said: bool, card: dict | None = None):
    """대화가 끝날 때 NPC 기억·사건 결과를 사용자 기록에 반영한다 (저장은 호출한 쪽에서). card: extract_memory 결과."""
    m = u["npc_memory"].setdefault(conv["npc"], {})
    if said:
        m["visits"] = m.get("visits", 0) + 1
    if card is not None:
        m["card"] = clean_card(card)
    sc = SCENARIOS[conv["scenario"]]
    key = sc.get("event_key", sc["id"])
    if sc["type"] == "purchase":   # 사는 장소: 성공한 주문을 기억하고, 성공했을 때만 사건 기록을 바꾼다
        if conv["slots"].get("order") and conv["success"]:
            m["last_order"] = order_text(conv["slots"]["order"][:1])
        u["events"].setdefault(key, {})
        if conv["success"]:
            u["events"][key] = {"outcome_ko": outcome_ko, "success": True, "t": now()}
    else:
        u["events"][key] = {"outcome_ko": outcome_ko, "success": conv["success"], "t": now()}


def log(kind: str, conv: dict | None, uid: str | None = None, **res):
    """기록 한 줄. user(로컬 사용자 id)·place는 실사용 데이터 내보내기(export_ai_data.py)가 동의 확인·가명 처리에 쓴다."""
    LOG.parent.mkdir(exist_ok=True)
    with open(LOG, "a", encoding="utf-8") as f:
        f.write(json.dumps({"t": now(), "kind": kind, "user": uid or (conv and conv["uid"]), "conv": conv and conv["id"], "npc": conv and conv["npc"],
                            "place": conv and SCENARIOS[conv["scenario"]]["place"],
                            "state": conv and conv["state"], **res, **({"profile": PROFILE} if "usage" in res else {})},
                           ensure_ascii=False) + "\n")


HANGUL = re.compile(r"[가-힣ㄱ-ㅎ]")
# 행동 지시(*총을 꺼낸다*)는 언어 학습과 상관없어 받지 않는다 (2026-10-14 결정): 지우고 말만 전달, 행동만 있으면 안내만
ACTION = re.compile(r"\*[^*\n]{1,200}\*")
ACTION_ONLY_KO = "행동 묘사(*...*)는 쓸 수 없어요. 하고 싶은 말을 영어로 해 보세요."
ACTION_PART_KO = "행동 묘사(*...*)는 빼고 말만 전달했어요."


CONSENT_VERSION = "v1"   # 동의 문구 버전 (static/index.html의 동의 창 문구를 바꾸면 올린다)
SLUG_UTT = re.compile(r"[a-zA-Z0-9-]{8,64}")


def turn_meta(req: dict | None) -> dict:
    """턴 요청에 화면이 붙여 보낸 녹음 id·입력 방식 (docs/ai-data-collection.md 6.1)."""
    req = req or {}
    utt = str(req.get("utt_id") or "")
    mode = req.get("input_mode")
    return {"utt_id": utt if SLUG_UTT.fullmatch(utt) else None,
            "input_mode": mode if mode in ("voice", "text", "voice_edited") else "text"}


def strip_actions(text: str) -> tuple[str, bool]:
    """반환: (행동을 뺀 말, 행동이 있었는지)."""
    spoken = re.sub(r"\s+", " ", ACTION.sub(" ", text)).strip()
    return spoken, spoken != text.strip()


# =====================================================================
# HTTP
# =====================================================================
class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(HERE / "static"), **kw)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _json(self, code: int, obj):
        payload = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def _line(self, obj):
        self.wfile.write((json.dumps(obj, ensure_ascii=False) + "\n").encode("utf-8"))
        self.wfile.flush()

    def _uid(self) -> str:
        uid = self.headers.get("X-User", "")
        user_file(uid)   # 형식 검사
        return uid

    def do_GET(self):
        try:
            if self.path == "/api/world":
                # 화면은 장소 파일의 지도 위치(map)로 NPC를 세우고, 할 일(todo)·완료 표시(event_key)를 그린다
                # persona 중 화면에 보여 줄 것만: 소개·난도·자주 쓰는 표현 (성격·비밀·오늘 일은 대화로 알아 가는 것)
                npcs = {k: {kk: v.get(kk) for kk in ("name", "title_ko", "voice", "scenario", "map")}
                        | {"intro_ko": v["persona"]["intro_ko"], "level": v["persona"]["level"], "level_ko": LEVEL_KO[v["persona"]["level"]],
                           "age": v["persona"]["age"], "from": v["persona"]["from"], "phrases": v["persona"]["phrases"], "tts_speed": v["persona"].get("tts_speed", 1.0)}
                        for k, v in NPCS.items()}
                return self._json(200, {"npcs": npcs,
                                        "scenarios": {k: {"title_ko": v["title_ko"], "type": v["type"], "event_key": v.get("event_key", k),
                                                          "todo": v.get("todo")} for k, v in SCENARIOS.items()},
                                        "levels": LEVEL_KO, "level_speed": LEVEL_SPEED,
                                        "daily_turns": DAILY_TURNS, "models": MODELS, "tts": "kokoro" if tts_available() else "browser"})
            if self.path == "/api/me":
                u = load_user(self._uid())
                convs = [{k: c.get(k) for k in ("id", "npc", "title_ko", "ended", "outcome_ko", "success")} for c in u["conversations"]]
                return self._json(200, {"vocab": u["vocab"], "conversations": convs[::-1], "events": u["events"],
                                        "npc_memory": u["npc_memory"], "turns": u["usage"]["turns"], "daily_turns": DAILY_TURNS,
                                        "consent": u.get("consent")})
            if self.path.startswith("/api/collect/status?speaker="):
                speaker = self.path.split("=", 1)[1]
                d = RECORDINGS / "script" / speaker
                done = sorted(x.stem for x in d.iterdir()) if SLUG.fullmatch(speaker) and d.is_dir() else []
                return self._json(200, {"done": done})
            if self.path.startswith("/api/conversation?id="):
                cid = self.path.split("=", 1)[1]
                u = load_user(self._uid())
                c = next((c for c in u["conversations"] if c["id"] == cid), None)
                return self._json(200, c) if c else self._json(404, {"error": "없는 대화"})
        except PermissionError as e:
            return self._json(403, {"error": str(e)})
        return super().do_GET()

    def do_POST(self):
        try:
            uid = self._uid()
            size = int(self.headers.get("Content-Length", 0))
            if self.path in ("/api/stt", "/api/collect/save"):
                if size > 3_000_000:
                    return self._json(413, {"error": "녹음이 너무 깁니다 (30초 이내로 말해 주세요)"})
                audio, mime = self.rfile.read(size), self.headers.get("Content-Type", "audio/webm")
                if self.path == "/api/collect/save":
                    return self._collect_save(uid, audio, mime)
                return self._stt(uid, audio, mime)
            req = json.loads(self.rfile.read(size) or b"{}")
            if self.path == "/api/vocab":
                return self._vocab(uid, req)
            if self.path == "/api/tts":
                return self._tts(uid, req)
            if self.path == "/api/talk/start":
                return self._start(uid, req)
            if self.path == "/api/consent":
                return self._consent(uid, req)
            conv = CONVS.get(str(req.get("conv_id")))
            if not conv or conv["uid"] != uid:
                return self._json(404, {"error": "대화를 찾을 수 없습니다 (서버를 다시 켰다면 대화를 새로 시작하세요)"})
            if self.path == "/api/talk/turn":
                return self._turn(uid, conv, str(req.get("text", "")).strip()[:300], req)
            if self.path == "/api/talk/hint":
                res = hint(conv)
                count_call(uid, "hint")
                usage = res.pop("usage")
                log("hint", conv, **res, usage=[usage])
                return self._json(200, res)
            if self.path == "/api/talk/npc_ko":   # 환경설정 'NPC 말 번역': 버튼으로 또는 매번 자동 (화면이 정함)
                text = str(req.get("text", "")).strip()[:400]
                if not text:
                    return self._json(400, {"error": "빈 문장"})
                res = translate_npc(conv, text)
                if not res.get("cache"):
                    count_call(uid, "npc_ko")
                    log("npc_ko", conv, text=text[:120], ko=res["ko"][:120], latency_s=res["latency_s"], usage=[res.pop("usage")])
                return self._json(200, res)
            if self.path == "/api/talk/end":
                return self._end(uid, conv)
            return self._json(404, {"error": "not found"})
        except PermissionError as e:
            return self._json(403, {"error": str(e)})
        except Exception as e:
            return self._json(500, {"error": f"{e.__class__.__name__}: {e}"})

    def _stt(self, uid, audio, mime):
        """게임 속 🎤. 어느 대화·상태에서 한 말인지 같이 남긴다. 음성은 녹음 저장에 동의(consent.voice)한 사용자만 저장.
        빈 결과·인식 실패도 기록한다 (docs/ai-data-collection.md 6.2). utt_id는 이 녹음으로 보낸 턴과 잇는 열쇠."""
        conv = CONVS.get(self.headers.get("X-Conv", ""))
        conv = conv if conv and conv["uid"] == uid else None
        h = lambda k: urllib.parse.unquote(self.headers.get(k, ""))[:160] or None
        utt = h("X-Utt-Id")
        utt = utt if utt and SLUG_UTT.fullmatch(utt) else uuid.uuid4().hex
        rec_ms = int(self.headers.get("X-Rec-Ms") or 0) or None
        meta = {"utt_id": utt, "retry_of": h("X-Retry-Of"), "mic": h("X-Mic"), "platform": h("X-Platform"),
                "scene_words": [], "bytes": len(audio), "mime": mime.split(";")[0], "rec_ms": rec_ms}
        saved = None
        if (load_user(uid).get("consent") or {}).get("voice"):
            d = RECORDINGS / "game" / uid
            d.mkdir(parents=True, exist_ok=True)
            f = d / f"{utt}.{audio_ext(mime)}"
            f.write_bytes(audio)
            saved = f.relative_to(HERE).as_posix()
        usage = [{"role": "stt", "model": MODELS["stt"], "audio_s": rec_ms and rec_ms / 1000}]
        try:
            res = stt(audio, mime)
        except Exception as e:
            log("stt", conv, uid, text="", error=str(e)[:160], latency_s=None, saved=saved, **meta, usage=usage)
            raise
        count_call(uid, "stt")
        log("stt", conv, uid, text=res["text"], error=None, latency_s=res["latency_s"], saved=saved, **meta, usage=usage)
        return self._json(200, {**res, "utt_id": utt})

    def _consent(self, uid, req):
        """실사용 데이터 동의 (docs/ai-data-collection.md 4절): 대화 기록·녹음 따로, 기본 꺼짐. 녹음 동의를 끄면 저장된 녹음을 지운다."""
        c = {"text": bool(req.get("text")), "voice": bool(req.get("voice")) and bool(req.get("text")), "version": CONSENT_VERSION, "t": now()}
        removed = 0
        with LOCK:
            u = load_user(uid)
            u["consent"] = c
            u.setdefault("consent_log", []).append(c)
            save_user(u)
        if not c["voice"]:
            d = RECORDINGS / "game" / uid
            if d.is_dir():
                for f in d.iterdir():
                    f.unlink()
                    removed += 1
        log("consent", None, uid, **{k: c[k] for k in ("text", "voice", "version")}, removed=removed)
        return self._json(200, {**c, "removed": removed})

    def _tts(self, uid, req):
        """NPC 대사 한 조각을 Kokoro 서버에서 음성으로 받아 넘긴다. 실패하면 503 → 화면이 브라우저 TTS로 읽는다."""
        text, who = str(req.get("text", "")).strip()[:400], str(req.get("who", ""))
        if not text:
            return self._json(400, {"error": "빈 문장"})
        conv = CONVS.get(str(req.get("conv_id")))
        conv = conv if conv and conv["uid"] == uid else None
        voice = NPCS[who]["tts_voice"] if who in NPCS else "af_heart"
        # 말 속도: NPC 타고난 속도(persona.tts_speed) × 이 대화의 난도 (쉬움은 느리게, 어려움은 조금 빠르게)
        speed = 0.9 if who == "model" else tts_speed(who, conv["level"] if conv and conv["npc"] == who else None) if who in NPCS else 1.0
        body = json.dumps({"text": text, "voice": voice, "speed": speed}).encode("utf-8")
        t = time.perf_counter()
        try:
            r = urllib.request.urlopen(urllib.request.Request(f"{TTS_URL}/tts", data=body, headers={"Content-Type": "application/json"}),
                                       timeout=TURN_TIMEOUT)
            wav, hdr = r.read(), r.headers
        except Exception as e:
            log("tts_error", CONVS.get(str(req.get("conv_id"))), text=text[:80], error=str(e)[:160])
            return self._json(503, {"error": f"TTS 서버 응답 없음: {e}"})
        took = round(time.perf_counter() - t, 3)
        log("tts", conv, who=who, chars=len(text), speed=speed, synth_s=float(hdr.get("X-Synth-S") or 0),
            audio_s=float(hdr.get("X-Audio-S") or 0), cache=hdr.get("X-Cache"), total_s=took)
        self.send_response(200)
        self.send_header("Content-Type", "audio/wav")
        self.send_header("Content-Length", str(len(wav)))
        self.send_header("X-Synth-S", hdr.get("X-Synth-S") or "0")
        self.end_headers()
        self.wfile.write(wav)

    def _collect_save(self, uid, audio, mime):
        """대본 녹음 페이지(collect.html): 문장 하나를 읽은 녹음을 화자·문장 id로 저장한다 (다시 녹음하면 덮어씀)."""
        speaker, pid = self.headers.get("X-Speaker", ""), self.headers.get("X-Prompt", "")
        prompts = {p["id"]: p for p in json.loads(PROMPTS.read_text(encoding="utf-8"))["prompts"]}
        if not SLUG.fullmatch(speaker) or pid not in prompts:
            return self._json(400, {"error": "화자 이름(영문 소문자·숫자) 또는 문장 id가 잘못됐습니다"})
        if self.headers.get("X-Consent") != "1":
            return self._json(403, {"error": "녹음 저장 동의가 필요합니다"})
        d = RECORDINGS / "script" / speaker
        d.mkdir(parents=True, exist_ok=True)
        for old in d.glob(f"{pid}.*"):
            old.unlink()
        f = d / f"{pid}.{audio_ext(mime)}"
        f.write_bytes(audio)
        p = prompts[pid]
        rec = {"t": now(), "kind": "script", "speaker": speaker, "uid": uid, "prompt": pid, "category": p["category"],
               "text": p["text"], "accept": p.get("accept", []), "file": f.relative_to(HERE).as_posix(),
               "mime": mime.split(";")[0], "bytes": len(audio), "rec_ms": int(self.headers.get("X-Rec-Ms") or 0) or None,
               "ua": self.headers.get("User-Agent", "")[:160]}
        with LOCK:
            with open(RECORDINGS / "manifest.jsonl", "a", encoding="utf-8") as m:
                m.write(json.dumps(rec, ensure_ascii=False) + "\n")
        return self._json(200, {"saved": rec["file"], "done": sorted(x.stem for x in d.iterdir())})

    def _vocab(self, uid, req):
        item = req.get("item") or {}
        with LOCK:
            u = load_user(uid)
            key = str(item.get("en", "")).strip().lower()
            u["vocab"] = [v for v in u["vocab"] if v["en"].lower() != key]
            if req.get("op") == "add" and key:
                u["vocab"].append({k: str(item.get(k, ""))[:200] for k in ("en", "ko", "ex", "ex_ko", "source")} | {"t": now()})
            save_user(u)
        return self._json(200, {"vocab": u["vocab"]})

    def _start(self, uid, req):
        npc_id = req.get("npc")
        if npc_id not in NPCS:
            return self._json(400, {"error": "없는 NPC"})
        with LOCK:
            u = load_user(uid)
            if DAILY_TURNS and u["usage"]["turns"] >= DAILY_TURNS:
                return self._json(429, {"error": "limit", "turns": u["usage"]["turns"], "daily_turns": DAILY_TURNS})
        conv = new_conv(u, uid, npc_id, req.get("level"))   # level: 환경설정의 난도 ("auto"면 NPC 타고난 난도)
        sc, g = conv["scenario"], conv["history"][0]["text"]
        CONVS[conv["id"]] = conv
        conv["play_mode"] = self.headers.get("X-Play-Mode") or None
        log("start", conv, greeting=g, level=conv["level"], play_mode=conv["play_mode"])
        st = SCENARIOS[sc]["states"][conv["state"]]
        return self._json(200, {"conv_id": conv["id"], "greeting": g, "goal_ko": st["goal_ko"], "title_ko": SCENARIOS[sc]["title_ko"],
                                "level": conv["level"], "level_ko": LEVEL_KO[conv["level"]], "tts_speed": tts_speed(npc_id, conv["level"]),
                                "turns": u["usage"]["turns"], "daily_turns": DAILY_TURNS, "remembered": bool(memory_note(u, npc_id))})

    def _turn(self, uid, conv, text, req=None):
        if not text:
            return self._json(400, {"error": "빈 입력"})
        if conv.get("closed"):
            return self._json(409, {"error": "이미 끝난 대화"})
        self.send_response(200)
        self.send_header("Content-Type", "application/x-ndjson; charset=utf-8")
        self.end_headers()
        t0 = time.perf_counter()
        raw = text
        text, had_action = strip_actions(text)
        if had_action and not text:   # 행동만 썼으면 모델을 부르지 않고 안내만 (턴으로 세지 않음)
            log("action_only", conv, input=raw, play_mode=self.headers.get("X-Play-Mode") or None, **turn_meta(req))
            return self._line({"notice": {"text": ACTION_ONLY_KO, "dropped": True}})
        if had_action:
            self._line({"notice": {"text": ACTION_PART_KO, "dropped": False}})
        try:
            u = load_user(uid)
            if DAILY_TURNS and u["usage"]["turns"] >= DAILY_TURNS:   # 한도: 대화를 안전하게 마무리 (모델 호출 없이)
                bye = "Oh, sorry, I have to go now. It was nice talking to you!"
                conv["history"].append({"who": "me", "text": text})
                conv["history"].append({"who": "npc", "text": bye})
                conv["closed_by_limit"] = True
                return self._line({"limit": {"text": bye, "turns": u["usage"]["turns"], "daily_turns": DAILY_TURNS}})
            # 1) 판단: 번역·적절성·의도 → 서버 규칙으로 상태 전환
            j = judge(conv, text)
            res, english, tr = j["res"], j["english"], j["tr"]
            self._line({"guard": res["guard"]})
            if j["heard"]:
                self._line({"heard": j["heard"]})
            self._line({"state": {k: v for k, v in tr.items() if k != "note"}})
            # 2) NPC 대답 스트리밍
            pre = round(time.perf_counter() - t0, 2)
            done = None
            for kind, val in npc_stream(conv, text, tr["note"], memory_note(u, conv["npc"])):
                if kind == "delta":
                    self._line({"delta": val})
                else:
                    done = val
            add_turn(conv, text, j, done["text"])
            usage = count_call(uid, "turn", turns=1)
            timing = {"pre_s": pre, "intent_s": res["intent"]["latency_s"], "guard_s": res["guard"]["latency_s"],
                      "translate_s": res.get("heard", {}).get("latency_s"), "npc_first_s": done["first_token_s"],
                      "npc_total_s": done["latency_s"], "first_word_s": round(pre + (done["first_token_s"] or 0), 2)}
            conv["timings"].append(timing)
            self._line({"done": {"text": done["text"], "turns": usage["turns"], "daily_turns": DAILY_TURNS, **timing}})
            log("turn", conv, input=text, english=english, intent=res["intent"], guard=res["guard"]["abusive"],
                guard_error=res["guard"].get("error"), guard_raw=res["guard"].get("raw"),   # 판정 모델 원문 (빈 답·거절을 나중에 다시 해석)
                guard_ignored=False, rude_count=conv.get("rude", 0), **turn_meta(req),
                transition={k: tr[k] for k in ("from", "to", "event_ko")}, reply=done["text"],
                play_mode=self.headers.get("X-Play-Mode") or None, raw=raw if had_action else None, **timing,
                usage=j["usage"] + [done["usage"]])
        except Exception as e:
            self._line({"error": f"{e.__class__.__name__}: {e}"})
            log("error", conv, input=text, error=str(e))

    def _end(self, uid, conv):
        CONVS.pop(conv["id"], None)
        said = [h for h in conv["history"] if h["who"] == "me"]
        sc = SCENARIOS[conv["scenario"]]
        outcome_ko = outcome_of(conv)
        rec = {"id": conv["id"], "npc": conv["npc"], "scenario": conv["scenario"], "title_ko": sc["title_ko"], "level": conv.get("level", 2),
               "started": conv["started"], "ended": now(), "state": conv["state"], "success": conv["success"], "outcome_ko": outcome_ko,
               "slots": conv["slots"], "history": conv["history"], "timings": conv["timings"]}
        card, t, usage = None, time.perf_counter(), []
        if said:   # 한 마디라도 했으면 피드백(저장해 두고 다시 보여 줌)과 NPC 기억 카드를 동시에 만든다
            old = (load_user(uid)["npc_memory"].get(conv["npc"]) or {}).get("card")
            with ThreadPoolExecutor(2) as ex:
                fb, mem = ex.submit(feedback, conv, outcome_ko), ex.submit(extract_memory, conv, old)
                try:
                    rec["feedback"] = fb.result()
                    usage.append(rec["feedback"].pop("usage"))
                    count_call(uid, "feedback")
                except Exception as e:
                    rec["feedback_error"] = f"{e.__class__.__name__}: {e}"
                try:
                    card, mem_usage = mem.result()
                    usage.append(mem_usage)
                except Exception as e:   # 기억을 못 만들면 이전 카드를 그대로 둔다
                    log("soft_error", conv, step="memory", error=str(e)[:300])
        with LOCK:
            u = load_user(uid)
            if said:
                u["conversations"].append(rec)
            remember(u, conv, outcome_ko, bool(said), card)
            save_user(u)
        log("end", conv, outcome=outcome_ko, said=len(said), turns=len(said), ended_by_rude=conv["state"] == "asked_to_leave", feedback_s=(rec.get("feedback") or {}).get("latency_s"),
            memory=card, end_s=round(time.perf_counter() - t, 2), usage=usage)
        return self._json(200, rec if said else {"id": conv["id"], "empty": True, "outcome_ko": outcome_ko})

    def log_message(self, fmt, *args):
        if args and "/api/" in str(args[0]) and not str(args[1] if len(args) > 1 else "").startswith("2"):
            super().log_message(fmt, *args)


def warm_tts():
    """고정된 첫 인사(이름·주문이 안 들어가는 것)를 Kokoro에 미리 만들어 둔다 → 첫 마디가 바로 나온다.
    TTS 서버가 나중에 켜져도 붙도록 10분 동안 기다린다 (합성은 한 번에 하나라 하나씩 차례로)."""
    lines = {(sc["greetings"][k], NPCS[n]["tts_voice"], tts_speed(n)) for n in NPCS for sc in [SCENARIOS[NPCS[n]["scenario"]]]
             for k in sc["greetings"] if "{" not in sc["greetings"][k]}
    for _ in range(60):
        if tts_available():
            break
        time.sleep(10)
    else:
        return
    for text, voice, speed in sorted(lines):
        try:
            urllib.request.urlopen(urllib.request.Request(f"{TTS_URL}/tts", data=json.dumps({"text": text, "voice": voice, "speed": speed}).encode(),
                                                          headers={"Content-Type": "application/json"}), timeout=30).read()
        except Exception as e:
            print(f"(첫 인사 미리 합성 실패: {e})", flush=True)
            return
    print(f"(첫 인사 {len(lines)}개 음성 미리 합성 완료)", flush=True)


def main():
    global DAILY_TURNS, TTS_ON
    load_env()   # .env의 LLM_PROFILE도 --profile 기본값이 되게 먼저 읽는다
    ap = argparse.ArgumentParser(description="3D 생활형 영어 학습 MVP 프로토타입")
    ap.add_argument("--port", type=int, default=8010)
    ap.add_argument("--daily-turns", type=int, default=0, help="하루 AI 대화 턴 한도 (사용자별, 서버에서 셈). 0이면 무제한")
    ap.add_argument("--tts", choices=["auto", "browser"], default="auto",
                    help="auto: tts_server.py(Kokoro)가 켜져 있으면 그걸로, 아니면 브라우저 TTS · browser: 항상 브라우저 TTS")
    add_model_args(ap)
    a = ap.parse_args()
    missing = apply_model_args(a)
    if missing:
        sys.exit(f"구성 {PROFILE}에 필요한 API 키가 없습니다: {', '.join(missing)} (저장소 루트 .env에 넣으세요)")
    DAILY_TURNS = a.daily_turns
    TTS_CHECK["auto"] = a.tts == "auto"
    TTS_ON = tts_available()
    print(f"MVP 프로토타입: http://localhost:{a.port}  (하루 AI 대화 {DAILY_TURNS or "무제한"}{"턴" if DAILY_TURNS else ""}, "
          f"TTS {'Kokoro' if TTS_ON else '브라우저 (Kokoro 서버가 켜지면 30초 안에 자동으로 붙음)' if TTS_CHECK['auto'] else '브라우저'}, 구성 {PROFILE} {MODELS})", flush=True)
    if TTS_CHECK["auto"]:
        threading.Thread(target=warm_tts, daemon=True).start()
    ThreadingHTTPServer(("127.0.0.1", a.port), Handler).serve_forever()


if __name__ == "__main__":
    for s in (sys.stdout, sys.stderr):
        s.reconfigure(encoding="utf-8")
    main()
