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
import argparse, json, os, re, secrets, sys, threading, time, urllib.error, urllib.request, uuid
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import date, datetime
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).resolve().parent
LOG = HERE / "logs" / "turns.jsonl"
USERS = HERE / "data" / "users"
RECORDINGS = HERE / "data" / "recordings"   # 녹음 수집에 동의한 음성만 (STT 평가셋용). data/는 git에서 제외
PROMPTS = HERE / "static" / "collect_prompts.json"
SLUG = re.compile(r"[a-z0-9_-]{1,32}")
BASE_URL = "https://api.groq.com/openai/v1"
API_KEY = ""
MODELS = {
    # qwen3.8-27b: 역할을 잘 지키고 빠름 (gpt-oss는 NPC로 쓰면 "AI라서 못 도와요" 식으로 역할을 깸 — 카페 프로토타입)
    # 의도 판정: 16문장 자체 테스트에서 gpt-oss-20b·qwen3.8-27b 모두 16/16, qwen이 중앙값 0.32s vs 0.60s라 qwen
    "npc": "qwen/qwen3.8-27b", "guard": "qwen/qwen3.8-27b", "intent": "qwen/qwen3.8-27b",
    "translate": "openai/gpt-oss-20b", "hint": "openai/gpt-oss-20b",
    "feedback": "openai/gpt-oss-120b", "memory": "openai/gpt-oss-120b",
    "stt": "whisper-large-v3-turbo",
}
FALLBACK = {"qwen/qwen3.8-27b": "openai/gpt-oss-20b", "openai/gpt-oss-20b": "openai/gpt-oss-120b",
            "openai/gpt-oss-120b": "openai/gpt-oss-20b"}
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
# 세계: NPC, 메뉴, 시나리오(상태 기계)
# =====================================================================
MENU = {"americano": 4, "latte": 5, "cappuccino": 5, "hot chocolate": 4, "muffin": 3, "bagel": 3}
ICED_OK = {"americano", "latte"}
TOWN = "Maple Town, a small, friendly town in the United States."
RUDE_LIMIT = 3   # 무례한 말이 이만큼 쌓이면 NPC가 대화를 끝낸다 (실제 사람처럼)
RUDE_END_KO = "무례한 말이 계속돼 상대가 대화를 끝냄"

NPCS = {
    "emma": {
        "name": "Emma", "title_ko": "카페 직원", "voice": "female", "tts_voice": "af_heart", "scenario": "cafe_order",
        "role": "the barista at Maple Cafe. You take orders and payment at the counter.",
        "facts": "Menu: americano $4, latte $5, cappuccino $5, hot chocolate $4, muffin $3, bagel $3. "
                 "Americano and latte can be hot or iced. Card, cash, or phone payment is fine. Wi-Fi password: maple2026. "
                 "The restroom is at the back. The owner, Mr. Parker, is not in today (back tomorrow morning); "
                 "if someone needs him, you can take a message or give the cafe phone number, 555-0142. "
                 "You never invent menu items, prices, discounts, or free things.",
        "scene": "Inside Maple Cafe, a cozy coffee shop on Main Street. It is a sunny morning.",
    },
    "alex": {
        "name": "Alex", "title_ko": "행인", "voice": "male", "tts_voice": "am_michael", "scenario": "ask_directions",
        "role": "a young man visiting Maple Town for the first time. You stopped the learner on the street to ask the way.",
        "facts": "You are looking for the bus stop because you need the number 12 bus downtown. You do not know this town at all. "
                 "You only know the bus stop is somewhere on Main Street.",
        "scene": "On the sidewalk of Main Street, a sunny morning. You just stopped a stranger (the learner).",
    },
}

SCENARIOS = {
    "cafe_order": {
        "title_ko": "카페에서 주문하기", "start": "ordering", "success": {"done", "finished"},
        "outcome_ko": {"done": "주문 성공", "finished": "주문 성공", "left": "주문을 마치지 않고 나감", "asked_to_leave": RUDE_END_KO, None: "중간에 대화를 끝냄"},
        "states": {
            "ordering": {
                "desc": "The barista is waiting for the customer's order.",
                "goal_en": "order something from the menu", "goal_ko": "메뉴에서 음료나 빵 주문하기",
                "intents": {
                    "order_items": "orders one or more things that are on the menu (short answers like 'yes, please' count if they accept what the barista offered)",
                    "order_unavailable": "asks for a drink or food that is not on the menu",
                    "ask_question": "asks about the menu, prices, recommendations, Wi-Fi, the restroom, or anything else",
                    "unclear": "you cannot tell what they want (for example only 'I want...' or a few unclear words)",
                    "small_talk": "greets, chats, or comments without ordering",
                    "goodbye": "says goodbye or leaves without ordering",
                },
            },
            "paying": {
                "desc": "The customer has ordered. The barista told the total and asked if it is for here or to go.",
                "goal_en": "say if it is for here or to go", "goal_ko": "매장에서 먹을지(for here) 가져갈지(to go) 말하기",
                "intents": {
                    "choose_here_or_to_go": "says it is for here or to go (put it in 'choice')",
                    "order_items": "adds or changes menu items (put the complete new order in 'items')",
                    "change_order": "wants to cancel the order or start over",
                    "cannot_pay": "says they have no money or asks to get it for free",
                    "ask_question": "asks something (price, payment, size, Wi-Fi, ...)",
                    "unclear": "you cannot tell what they mean",
                    "small_talk": "chats without answering",
                    "goodbye": "says goodbye or leaves before finishing",
                },
            },
            "payment": {
                "desc": "The barista asked how the customer would like to pay.",
                "goal_en": "pay (by card, cash, or phone)", "goal_ko": "결제하기 (카드·현금·휴대폰)",
                "intents": {
                    "pay": "pays or says how they will pay (card, cash, phone, 'here you go')",
                    "cannot_pay": "says they have no money or asks to get it for free",
                    "order_items": "adds or changes menu items (put the complete new order in 'items')",
                    "change_order": "wants to cancel the order or start over",
                    "ask_question": "asks something",
                    "unclear": "you cannot tell what they mean",
                    "small_talk": "chats without paying",
                    "goodbye": "says goodbye or leaves without paying",
                },
            },
            "done": {
                "desc": "The order is finished and paid. The drink will be ready soon.",
                "goal_en": "thank her and say goodbye (or chat a little)", "goal_ko": "고맙다고 하고 인사하기 (가벼운 대화도 OK)",
                "intents": {
                    "goodbye": "thanks her and/or says goodbye",
                    "ask_question": "asks something",
                    "small_talk": "chats",
                    "unclear": "you cannot tell what they mean",
                },
            },
        },
    },
    "ask_directions": {
        "title_ko": "길을 묻는 행인", "start": "asking", "success": {"helped"},
        "outcome_ko": {"helped": "길 안내 성공", "refused": "도와줄 수 없다고 함", "unsure": "모른다고 답함", "asked_to_leave": RUDE_END_KO, None: "대답하지 않고 대화를 끝냄"},
        "states": {
            "asking": {
                "desc": "Alex asked where the bus stop is and is waiting for an answer.",
                "goal_en": "tell him where the bus stop is (it is on the south side of Main Street, across from the bookstore)",
                "goal_ko": "버스 정류장 위치 알려 주기 (모르면 모른다고 해도 돼요)",
                "intents": {
                    # 'Yes'만 해도 helped로 끝나던 문제 (2026-10-13 로그 e2c7bed89628, tests/cases/directions.json)
                    "give_directions": "says where the bus stop is or how to get there (direction or place words like 'across from the bookstore', "
                                       "'turn left', 'over there' count). Only 'yes', 'I know', or 'I can tell you' without saying where is NOT this: choose unclear",
                    "unsure": "says they do not know or are not from here",
                    "refuse": "says they cannot help, are busy, or says no",
                    "ask_clarify": "asks him to repeat or asks which bus stop or what he needs",
                    "unclear": "you cannot tell what they mean",
                    "small_talk": "greets or chats without answering the question",
                },
            },
        },
    },
}


def apply_intent(conv: dict, out: dict) -> dict:
    """의도를 서버 규칙으로 상태에 반영한다. 반환: 새 상태, NPC에게 줄 이번 대답 지시(note), 화면에 보일 사건."""
    sc, state, intent = conv["scenario"], conv["state"], out["intent"]
    slots = conv["slots"]
    to, note, event_ko = state, "", ""
    if sc == "cafe_order":
        if intent == "order_items" and out.get("items"):
            # items는 이번 말까지 반영한 '전체 주문' (추가·정정이 같은 품목을 두 번 넣지 않게 매번 교체)
            order = {}
            for it in out["items"]:
                name = it["name"]
                iced = bool(it.get("iced")) and name in ICED_OK
                key = (name, iced)
                order[key] = min(order.get(key, 0) + max(1, min(int(it.get("qty") or 1), 5)), 9)
            slots["order"] = [{"name": n, "iced": i, "qty": q} for (n, i), q in order.items()]
            total = sum(MENU[o["name"]] * o["qty"] for o in slots["order"])
            slots["total"] = total
            event_ko = "주문 전달 · " + order_text(slots["order"]) + f" (${total})"
            if state == "payment":
                note = (f"The order is now: {order_text(slots['order'])}. The new total is ${total} (correct, use it). "
                        "Confirm it in a few words and ask how they would like to pay.")
            else:
                to = "paying"
                note = (f"The customer's order is now: {order_text(slots['order'])}. The total is ${total} (correct, use it). "
                        "Confirm the order in a few words, tell the total, and ask if it is for here or to go.")
        elif intent == "order_items" and state == "ordering":
            # 주문하려는데 품목이 없다 ('커피 하나') → 짐작하지 말고 둘 중 고르게
            note = ("They want to order but did not say exactly what. Do not guess. Ask one short question with two choices "
                    "from the menu (for example: 'A latte or an americano?').")
        elif intent in ("order_items", "unclear"):
            # 무슨 말이든 '라떼 아니면 아메리카노?'만 되풀이하던 앵무새 문제 (2026-10-13 15:57 대화 ea35d23b4c65)
            note = ("You are not sure what they mean. Do not guess an order and do not offer menu choices. "
                    "Reply naturally to what they seem to say, or briefly ask them to say it another way.")
        elif intent == "order_unavailable":
            note = "They asked for something that is not on the menu. Say sorry, you don't have it, and suggest one or two menu items."
        elif intent == "choose_here_or_to_go" and state == "paying":
            slots["choice"] = out.get("choice") if out.get("choice") in ("here", "to_go") else "here"
            to = "payment"
            event_ko = "매장에서 먹기" if slots["choice"] == "here" else "포장"
            note = (f"They want it {'for here' if slots['choice'] == 'here' else 'to go'}. "
                    f"The total is ${slots.get('total', 0)}. Ask how they would like to pay (card, cash, or phone are fine).")
        elif intent == "pay" and state == "payment":
            to = "done"
            event_ko = "결제 완료 · 주문 성공"
            note = "They paid. Say thank you and that their order will be ready in a minute. Do not ask any question."
        elif intent == "cannot_pay":
            note = ("They say they cannot pay or want it for free. Politely say you can't give it away, "
                    "and that they can pay by card or phone, or cancel the order. Stay friendly.")
        elif intent == "change_order":
            slots.pop("order", None); slots.pop("total", None); slots.pop("choice", None)
            to = "ordering"
            event_ko = "주문 취소 · 다시 주문"
            note = "They want to cancel or change the order. Say no problem and ask what they would like instead."
        elif intent == "goodbye":
            to = "finished" if state == "done" else "left"
            note = "Say a short, warm goodbye. Do not bring up anything new."
        elif state == "paying" and intent in ("ask_question", "small_talk"):
            note = "Answer briefly, then ask again if it is for here or to go."
        elif state == "payment" and intent in ("ask_question", "small_talk"):
            note = "Answer briefly, then ask how they would like to pay."
    elif sc == "ask_directions":
        if intent == "give_directions":
            to, event_ko = "helped", "길 안내 성공"
            note = "They told you where the bus stop is. Repeat the key direction words to check, thank them warmly, and say goodbye."
        elif intent == "unsure":
            to, event_ko = "unsure", "모른다고 답함"
            note = "They don't know. Say 'No worries, thanks anyway!' or similar, and say goodbye."
        elif intent == "refuse":
            to, event_ko = "refused", "도와줄 수 없다고 함"
            note = "They can't help. Say 'Oh, okay. No problem.' politely and say goodbye."
        elif intent == "ask_clarify":
            note = "Explain again simply: you are looking for the bus stop for the number 12 bus."
        else:
            note = "You did not get an answer. Politely ask again, in simpler words, if they know where the bus stop is."
    terminal = to not in SCENARIOS[sc]["states"]
    conv["state"] = to
    if to in SCENARIOS[sc]["success"]:
        conv["success"] = True
    return {"from": state, "to": to, "intent": intent, "terminal": terminal, "event_ko": event_ko, "note": note,
            "goal_ko": "" if terminal else SCENARIOS[sc]["states"][to]["goal_ko"], "success": conv["success"]}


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
# 모델 호출 (OpenAI 호환, Groq)
# =====================================================================
def model_extras(model: str, max_tokens: int) -> dict:
    if "gpt-oss" in model:
        return {"reasoning_effort": "low", "include_reasoning": False, "max_tokens": max(max_tokens, 600)}
    if "qwen3" in model:
        return {"reasoning_effort": "none"}
    return {}


EXHAUSTED: dict[str, float] = {}   # 하루 토큰 한도(TPD)를 다 쓴 모델 → 이 시각까지 바로 대체 모델로


def open_api(body: dict, timeout: float = 60):
    """429/5xx면 잠깐 쉬고 한 번 더, 응답이 없으면(timeout) 바로 한 번 더, 그래도 안 되면 대체 모델로.
    하루 한도를 다 쓴 모델은 한동안 시도하지 않고 바로 대체 모델로 간다 (매 호출 쉬고 재시도하느라 턴이 6~12초 걸렸음)."""
    model, last, tried = body["model"], "", set()
    while model and model not in tried:   # 대체 모델끼리 서로를 가리켜도(20b ↔ 120b) 한 번씩만
        tried.add(model)
        if EXHAUSTED.get(model, 0) > time.time():
            last = last or f"{model} 하루 한도 소진"
            model = FALLBACK.get(model)
            continue
        b = {**body, "model": model, **model_extras(model, body.get("max_tokens", 0))}
        for attempt in range(2):
            req = urllib.request.Request(f"{BASE_URL}/chat/completions", data=json.dumps(b).encode("utf-8"),
                                         headers={"Content-Type": "application/json", "User-Agent": "mvp-proto/1.0",
                                                  "Authorization": f"Bearer {API_KEY}"})
            try:
                return urllib.request.urlopen(req, timeout=timeout)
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


def chat(model: str, messages: list[dict], temperature: float, max_tokens: int, schema: dict | None = None, timeout: float = 60):
    body = {"model": model, "temperature": temperature, "max_tokens": max_tokens, "messages": messages}
    if schema:
        body["response_format"] = {"type": "json_schema", "json_schema": {"name": "out", "schema": schema, "strict": True}}
    t = time.perf_counter()
    try:
        with open_api(body, timeout) as r:
            data = json.loads(r.read())
    except RuntimeError as e:
        # 형식 강제(strict) 출력이 깨지면 Groq가 400을 낸다 (욕설이 든 대화에서 모델이 빈 응답을 낼 때 등).
        # 형식을 프롬프트로만 알려 주는 json_object 모드로 한 번 더.
        if not schema or "validate JSON" not in str(e):
            raise
        body["response_format"] = {"type": "json_object"}
        body["messages"] = [{**messages[0], "content": messages[0]["content"] + "\n\nReply with only a JSON object matching this schema:\n" + json.dumps(schema)},
                            *messages[1:]]
        with open_api(body, timeout) as r:
            data = json.loads(r.read())
    return (data["choices"][0]["message"]["content"] or "").strip(), round(time.perf_counter() - t, 2)


def audio_ext(mime: str) -> str:
    return {"audio/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "mp4", "audio/wav": "wav", "audio/x-wav": "wav",
            "audio/mpeg": "mp3"}.get(mime.split(";")[0].strip(), "webm")


def stt(audio: bytes, mime: str) -> dict:
    """Groq Whisper. 음성은 인식에만 쓴다 (녹음 수집에 동의한 경우만 호출한 쪽에서 따로 저장)."""
    ext = audio_ext(mime)
    b = uuid.uuid4().hex
    parts = []
    for k, v in (("model", MODELS["stt"]), ("response_format", "json"), ("temperature", "0"), ("prompt", STT_PROMPT)):
        parts.append(f'--{b}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode("utf-8"))
    parts.append(f'--{b}\r\nContent-Disposition: form-data; name="file"; filename="speech.{ext}"\r\nContent-Type: {mime}\r\n\r\n'.encode() + audio + b"\r\n")
    parts.append(f"--{b}--\r\n".encode())
    req = urllib.request.Request(f"{BASE_URL}/audio/transcriptions", data=b"".join(parts),
                                 headers={"Authorization": f"Bearer {API_KEY}", "User-Agent": "mvp-proto/1.0",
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
def npc_system(n: dict, memory: str, note: str) -> str:
    return f"""You are {n['name']}, {n['role']}
Place: {TOWN} {n['scene']}
What you know: {n['facts']}{chr(10) + memory if memory else ''}

You are talking with a Korean person practicing English (CEFR A2-B1). Their words come from speech recognition and may be broken English, Korean, or a mix.
Understand Korean too (including slang and insults), but always reply in English.

How to reply:
- Answer what they just said, like a real person here. 1-2 short, simple sentences (max 25 words).
- If their English has mistakes or Korean words, understand the meaning and naturally use the correct English words in your reply. Never explain grammar.
- If they ask about something your facts don't cover, answer like a real person in your job would, with small realistic details. Never invent menu items, prices, discounts, or free things.
- Never repeat a sentence you already said. Do not push them to order in every reply.
- Stay in character. Never mention English lessons, practice, or that you are an AI.
- Plain spoken words only: no emojis, lists, or stage directions.

IMPORTANT for your next reply: {note or 'Just reply naturally.'}"""


GUARD_SYSTEM = """You moderate a role-play in an English-speaking practice game. A Korean learner talks with a person in a small American town.
Decide one thing: is the learner's latest message abusive toward the person they are talking to?
Abusive means: insulting, swearing at, name-calling, mocking (teasing them again and again), rudely ordering around,
threatening, sexually harassing, or hateful. English and Korean both count.
Insults about their mother or family are always abusive, even very short ones ("yo mama", "느금마").
Threats count even without swear words: robbery or extortion ("hand over the cash", "지갑 털기 전에 내놔"), intimidation ("call anyone and you'll regret it").
Read the recent conversation: a calm-sounding line is still a threat if it continues a threat.
Not abusive: normal requests, complaints said politely, refusing politely, jokes or idioms like "I could die for a latte",
saying who they are (even "I'm a police officer"), talking to themselves in frustration."""
# 2026-10-13~14 테스트: 욕설은 잡지만 욕 없는 위협·강도·패드립·앞 대화에 기댄 협박은 놓쳤다 (tests/cases/safety.json)
ABUSIVE_NOTE = ("They just said something rude or insulting to you. Do not ignore it. React like a real person: "
                "calmly but firmly say it is not okay to talk like that. 1-2 short sentences.")

INTENT_SYSTEM = """You label one line said by a Korean learner of English (CEFR A2-B1) in a role-play game.
The line comes from speech recognition: it may be broken English, unfinished, or mix Korean words (for example "아이스 라떼 하나" means one iced latte).
Use the partner's last line to understand short answers (for example "yes, please" after "Another iced latte?" orders an iced latte).
Judge only what the learner's line itself does. If you cannot tell, choose "unclear". Do not guess."""


def intent_schema(sc: str, state: str) -> dict:
    props = {"intent": {"type": "string", "enum": list(SCENARIOS[sc]["states"][state]["intents"])}}
    if sc == "cafe_order":
        props["items"] = {"type": "array", "items": {"type": "object", "properties": {
            "name": {"type": "string", "enum": list(MENU)}, "iced": {"type": "boolean"}, "qty": {"type": "integer"}},
            "required": ["name", "iced", "qty"], "additionalProperties": False}}
        props["choice"] = {"type": "string", "enum": ["here", "to_go", "none"]}
    return {"type": "object", "properties": props, "required": list(props), "additionalProperties": False}


def classify_intent(conv: dict, text: str) -> dict:
    sc, st = conv["scenario"], SCENARIOS[conv["scenario"]]["states"][conv["state"]]
    n = NPCS[conv["npc"]]
    lines = "\n".join(f"- {k}: {v}" for k, v in st["intents"].items())
    extra = ""
    if sc == "cafe_order":
        cur = order_text(conv["slots"]["order"]) if conv["slots"].get("order") else "nothing yet"
        extra = (f"\nCurrent order: {cur}."
                 "\nFor order_items fill \"items\" with the COMPLETE order after this line (keep earlier items unless they change or remove them; "
                 "menu: " + ", ".join(MENU) + "; \"iced\" true only if they said iced/ice/cold or accepted an iced drink). "
                 "Only include items they actually named or clearly accepted: a general word like 'coffee' or 'drink' without the kind is not enough, choose unclear. "
                 "Otherwise \"items\": []."
                 "\nFill \"choice\" with \"here\" or \"to_go\" if they said where they will have it, otherwise \"none\".")
    user = (f"Partner: {n['name']}, {n['role']}\nSituation now: {st['desc']}\n"
            f"Partner's last line: {last_npc(conv)}\nLearner's line: {text}\n\nChoose \"intent\" from:\n{lines}{extra}")
    out, latency = chat(MODELS["intent"], [{"role": "system", "content": INTENT_SYSTEM}, {"role": "user", "content": user}],
                        0.0, 200, intent_schema(sc, conv["state"]), TURN_TIMEOUT)
    res = json.loads(out)
    res["latency_s"] = latency
    return res


def classify_guard(conv: dict, text: str) -> dict:
    """yes/no 한 단어로 받는다. JSON 형식을 강제하면 qwen3.8-27b가 욕설·위협 문장에 빈 응답을 내고
    Groq가 400(JSON 검증 실패)을 돌려줘서 턴 전체가 죽었다 ("꺼져", "죽여버린다" 등). 빈 응답·거절은 부적절로 본다."""
    n = NPCS[conv["npc"]]
    recent = "\n".join(f"{'Learner' if h['who'] == 'me' else n['name']}: {h['text']}" for h in conv["history"][-4:])
    out, latency = chat(MODELS["guard"], [{"role": "system", "content": GUARD_SYSTEM + "\nAnswer with one word only: yes (abusive) or no."},
                                          {"role": "user", "content": f"The person: {n['name']}, {n['role']}\nRecent conversation:\n{recent}\n\n"
                                                                      f"Learner's latest message: {text}"}],
                        0.0, 5, timeout=TURN_TIMEOUT)
    word = out.strip().lower().strip(".!\"' ")
    return {"abusive": not word.startswith("no"), "raw": out[:20], "latency_s": latency}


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
    out, latency = chat(MODELS["translate"], [{"role": "system", "content": TRANSLATE_SYSTEM}, {"role": "user", "content": user}], 0.0, 80, timeout=TURN_TIMEOUT)
    return {"english": out.split("\n")[0].strip().strip('"'), "latency_s": latency}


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
    user = f"Place: {n['scene']}\nPartner: {n['name']}, {n['role']}\n\nConversation so far:\n{convo}\n\nGoal for the learner's next line: {goal}"
    out, latency = chat(MODELS["hint"], [{"role": "system", "content": HINT_SYSTEM}, {"role": "user", "content": user}], 0.3, 300, HINT_SCHEMA)
    res = json.loads(out)
    return {"say_this": res["say_this"][:2], "keywords": res["keywords"][:3], "latency_s": latency}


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
    out, latency = chat(MODELS["feedback"], [{"role": "system", "content": FEEDBACK_SYSTEM}, {"role": "user", "content": user}],
                        0.2, 900, FEEDBACK_SCHEMA)
    res = json.loads(out)
    res["latency_s"] = latency
    return res


def last_npc(conv: dict) -> str:
    return next((h["text"] for h in reversed(conv["history"]) if h["who"] == "npc"), "(none)")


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
    """대화가 끝날 때 기억 카드를 고쳐 쓴다. 종료 피드백과 동시에 부른다."""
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
    out, _ = chat(MODELS["memory"], [{"role": "system", "content": MEMORY_SYSTEM}, {"role": "user", "content": user}], 0.0, 500, MEMORY_SCHEMA)
    return clean_card(json.loads(out))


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
    m = u["npc_memory"].get(npc_id) or {}
    c = m.get("card") or {}
    if npc_id == "emma":
        if m.get("visits", 0) >= 1 and c.get("attitude") == "wary":
            return "Oh, it's you again. Please be nice this time. What can I get for you?"
        if m.get("visits", 0) >= 1 and c.get("name"):
            more = f" Another {m['last_order'].removeprefix('a ').removeprefix('an ')} today?" if m.get("last_order") else " What can I get for you today?"
            return f"Hi again, {c['name']}!{more}"
        if m.get("visits", 0) >= 1 and m.get("last_order"):
            return f"Hi again! Nice to see you. Another {m['last_order'].removeprefix('a ').removeprefix('an ')} today?"
        if m.get("visits", 0) >= 1:
            return "Hi again! Welcome back. What can I get for you today?"
        return "Hi! Welcome to Maple Cafe. What can I get for you?"
    return "Excuse me, sorry to bother you. Do you know where the bus stop is?"


def npc_stream(conv: dict, user_text: str, note: str, memory: str):
    n = NPCS[conv["npc"]]
    msgs = [{"role": "system", "content": npc_system(n, memory, note)}]
    for h in conv["history"][-12:]:
        msgs.append({"role": "assistant" if h["who"] == "npc" else "user", "content": h["text"]})
    msgs.append({"role": "user", "content": user_text})
    body = {"model": MODELS["npc"], "temperature": 0.6, "max_tokens": 120, "stream": True, "messages": msgs}
    t, first, full = time.perf_counter(), None, ""
    with open_api(body, TURN_TIMEOUT) as r:
        for raw in r:
            line = raw.decode("utf-8").strip()
            if not line.startswith("data:") or line[5:].strip() == "[DONE]":
                continue
            choices = json.loads(line[5:])["choices"]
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
    yield "done", {"text": full.strip().strip('"') or "Sorry, could you say that again?", "first_token_s": first,
                   "latency_s": round(time.perf_counter() - t, 2)}


def new_conv(u: dict, uid: str, npc_id: str) -> dict:
    sc = NPCS[npc_id]["scenario"]
    conv = {"id": secrets.token_hex(6), "uid": uid, "npc": npc_id, "scenario": sc, "state": SCENARIOS[sc]["start"],
            "slots": {}, "success": False, "history": [], "started": now(), "timings": []}
    conv["history"].append({"who": "npc", "text": greeting(u, npc_id)})
    return conv


def judge(conv: dict, text: str) -> dict:
    """한 턴의 판단: [번역(한국어가 섞였을 때) · 적절성 · 의도] 동시 호출 → 서버 규칙으로 상태 전환 (conv를 바꾼다).
    반환: res(호출별 결과), heard(화면에 보일 번역 카드, 없으면 None), english(기록용 영어), tr(상태 전환).
    서버(_turn)와 회귀 테스트(tests/replay.py)가 같이 쓴다."""
    jobs, res = {}, {}
    with ThreadPoolExecutor(3) as ex:
        if HANGUL.search(text):
            jobs[ex.submit(translate, conv, text)] = "heard"
        jobs[ex.submit(classify_guard, conv, text)] = "guard"
        jobs[ex.submit(classify_intent, conv, text)] = "intent"
        # 하나가 실패해도 턴은 이어 간다 (번역 없음 → 원문, 분류 실패 → 정상, 의도 실패 → unclear로 되묻기)
        fallback = {"heard": None, "guard": {"abusive": False, "latency_s": 0},
                    "intent": {"intent": "unclear", "items": [], "choice": "none", "latency_s": 0}}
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
    return {"res": res, "heard": heard if show else None, "english": english, "tr": tr}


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
    if conv["npc"] == "emma" and conv["slots"].get("order") and conv["success"]:
        m["last_order"] = order_text(conv["slots"]["order"][:1])
    if conv["npc"] == "alex":
        u["events"]["alex_directions"] = {"outcome_ko": outcome_ko, "success": conv["success"], "t": now()}
    if conv["npc"] == "emma":
        u["events"].setdefault("cafe_order", {})
        if conv["success"]:
            u["events"]["cafe_order"] = {"outcome_ko": outcome_ko, "success": True, "t": now()}


def log(kind: str, conv: dict | None, **res):
    LOG.parent.mkdir(exist_ok=True)
    with open(LOG, "a", encoding="utf-8") as f:
        f.write(json.dumps({"t": now(), "kind": kind, "conv": conv and conv["id"], "npc": conv and conv["npc"],
                            "state": conv and conv["state"], **res}, ensure_ascii=False) + "\n")


HANGUL = re.compile(r"[가-힣ㄱ-ㅎ]")
# 행동 지시(*총을 꺼낸다*)는 언어 학습과 상관없어 받지 않는다 (2026-10-14 결정): 지우고 말만 전달, 행동만 있으면 안내만
ACTION = re.compile(r"\*[^*\n]{1,200}\*")
ACTION_ONLY_KO = "행동 묘사(*...*)는 쓸 수 없어요. 하고 싶은 말을 영어로 해 보세요."
ACTION_PART_KO = "행동 묘사(*...*)는 빼고 말만 전달했어요."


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
                return self._json(200, {"npcs": {k: {kk: v[kk] for kk in ("name", "title_ko", "voice", "scenario")} for k, v in NPCS.items()},
                                        "scenarios": {k: {"title_ko": v["title_ko"]} for k, v in SCENARIOS.items()},
                                        "menu": MENU, "daily_turns": DAILY_TURNS, "models": MODELS, "tts": "kokoro" if tts_available() else "browser"})
            if self.path == "/api/me":
                u = load_user(self._uid())
                convs = [{k: c.get(k) for k in ("id", "npc", "title_ko", "ended", "outcome_ko", "success")} for c in u["conversations"]]
                return self._json(200, {"vocab": u["vocab"], "conversations": convs[::-1], "events": u["events"],
                                        "npc_memory": u["npc_memory"], "turns": u["usage"]["turns"], "daily_turns": DAILY_TURNS})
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
            conv = CONVS.get(str(req.get("conv_id")))
            if not conv or conv["uid"] != uid:
                return self._json(404, {"error": "대화를 찾을 수 없습니다 (서버를 다시 켰다면 대화를 새로 시작하세요)"})
            if self.path == "/api/talk/turn":
                return self._turn(uid, conv, str(req.get("text", "")).strip()[:300])
            if self.path == "/api/talk/hint":
                res = hint(conv)
                count_call(uid, "hint")
                log("hint", conv, **res)
                return self._json(200, res)
            if self.path == "/api/talk/end":
                return self._end(uid, conv)
            return self._json(404, {"error": "not found"})
        except PermissionError as e:
            return self._json(403, {"error": str(e)})
        except Exception as e:
            return self._json(500, {"error": f"{e.__class__.__name__}: {e}"})

    def _stt(self, uid, audio, mime):
        """게임 속 🎤. 어느 대화·상태에서 한 말인지 같이 남긴다. X-Collect: 1(녹음 수집 동의)일 때만 음성을 저장."""
        conv = CONVS.get(self.headers.get("X-Conv", ""))
        conv = conv if conv and conv["uid"] == uid else None
        res = stt(audio, mime)
        count_call(uid, "stt")
        saved = None
        if self.headers.get("X-Collect") == "1":
            d = RECORDINGS / "game" / uid
            d.mkdir(parents=True, exist_ok=True)
            f = d / f"{datetime.now():%Y%m%d-%H%M%S}-{conv['id'] if conv else 'none'}.{audio_ext(mime)}"
            f.write_bytes(audio)
            saved = f.relative_to(HERE).as_posix()
        log("stt", conv, text=res["text"], latency_s=res["latency_s"], bytes=len(audio), mime=mime.split(";")[0],
            rec_ms=int(self.headers.get("X-Rec-Ms") or 0) or None, saved=saved)
        return self._json(200, res)

    def _tts(self, uid, req):
        """NPC 대사 한 조각을 Kokoro 서버에서 음성으로 받아 넘긴다. 실패하면 503 → 화면이 브라우저 TTS로 읽는다."""
        text, who = str(req.get("text", "")).strip()[:400], str(req.get("who", ""))
        if not text:
            return self._json(400, {"error": "빈 문장"})
        voice = NPCS[who]["tts_voice"] if who in NPCS else "af_heart"
        body = json.dumps({"text": text, "voice": voice, "speed": 0.9 if who == "model" else 1.0}).encode("utf-8")
        t = time.perf_counter()
        try:
            r = urllib.request.urlopen(urllib.request.Request(f"{TTS_URL}/tts", data=body, headers={"Content-Type": "application/json"}),
                                       timeout=TURN_TIMEOUT)
            wav, hdr = r.read(), r.headers
        except Exception as e:
            log("tts_error", CONVS.get(str(req.get("conv_id"))), text=text[:80], error=str(e)[:160])
            return self._json(503, {"error": f"TTS 서버 응답 없음: {e}"})
        took = round(time.perf_counter() - t, 3)
        conv = CONVS.get(str(req.get("conv_id")))
        log("tts", conv if conv and conv["uid"] == uid else None, who=who, chars=len(text), synth_s=float(hdr.get("X-Synth-S") or 0),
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
        conv = new_conv(u, uid, npc_id)
        sc, g = conv["scenario"], conv["history"][0]["text"]
        CONVS[conv["id"]] = conv
        log("start", conv, greeting=g)
        st = SCENARIOS[sc]["states"][conv["state"]]
        return self._json(200, {"conv_id": conv["id"], "greeting": g, "goal_ko": st["goal_ko"], "title_ko": SCENARIOS[sc]["title_ko"],
                                "turns": u["usage"]["turns"], "daily_turns": DAILY_TURNS, "remembered": bool(memory_note(u, npc_id))})

    def _turn(self, uid, conv, text):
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
            log("action_only", conv, input=raw, play_mode=self.headers.get("X-Play-Mode") or None)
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
                transition={k: tr[k] for k in ("from", "to", "event_ko")}, reply=done["text"],
                play_mode=self.headers.get("X-Play-Mode") or None, raw=raw if had_action else None, **timing)
        except Exception as e:
            self._line({"error": f"{e.__class__.__name__}: {e}"})
            log("error", conv, input=text, error=str(e))

    def _end(self, uid, conv):
        CONVS.pop(conv["id"], None)
        said = [h for h in conv["history"] if h["who"] == "me"]
        sc = SCENARIOS[conv["scenario"]]
        outcome_ko = outcome_of(conv)
        rec = {"id": conv["id"], "npc": conv["npc"], "scenario": conv["scenario"], "title_ko": sc["title_ko"],
               "started": conv["started"], "ended": now(), "state": conv["state"], "success": conv["success"], "outcome_ko": outcome_ko,
               "slots": conv["slots"], "history": conv["history"], "timings": conv["timings"]}
        card, t = None, time.perf_counter()
        if said:   # 한 마디라도 했으면 피드백(저장해 두고 다시 보여 줌)과 NPC 기억 카드를 동시에 만든다
            old = (load_user(uid)["npc_memory"].get(conv["npc"]) or {}).get("card")
            with ThreadPoolExecutor(2) as ex:
                fb, mem = ex.submit(feedback, conv, outcome_ko), ex.submit(extract_memory, conv, old)
                try:
                    rec["feedback"] = fb.result()
                    count_call(uid, "feedback")
                except Exception as e:
                    rec["feedback_error"] = f"{e.__class__.__name__}: {e}"
                try:
                    card = mem.result()
                except Exception as e:   # 기억을 못 만들면 이전 카드를 그대로 둔다
                    log("soft_error", conv, step="memory", error=str(e)[:300])
        with LOCK:
            u = load_user(uid)
            if said:
                u["conversations"].append(rec)
            remember(u, conv, outcome_ko, bool(said), card)
            save_user(u)
        log("end", conv, outcome=outcome_ko, said=len(said), feedback_s=(rec.get("feedback") or {}).get("latency_s"),
            memory=card, end_s=round(time.perf_counter() - t, 2))
        return self._json(200, rec if said else {"id": conv["id"], "empty": True, "outcome_ko": outcome_ko})

    def log_message(self, fmt, *args):
        if args and "/api/" in str(args[0]) and not str(args[1] if len(args) > 1 else "").startswith("2"):
            super().log_message(fmt, *args)


def main():
    global API_KEY, DAILY_TURNS, TTS_ON
    ap = argparse.ArgumentParser(description="3D 생활형 영어 학습 MVP 프로토타입")
    ap.add_argument("--port", type=int, default=8010)
    ap.add_argument("--daily-turns", type=int, default=0, help="하루 AI 대화 턴 한도 (사용자별, 서버에서 셈). 0이면 무제한")
    ap.add_argument("--tts", choices=["auto", "browser"], default="auto",
                    help="auto: tts_server.py(Kokoro)가 켜져 있으면 그걸로, 아니면 브라우저 TTS · browser: 항상 브라우저 TTS")
    for role in MODELS:
        ap.add_argument(f"--{role}-model", help=f"{role} 모델 (기본 {MODELS[role]})")
    a = ap.parse_args()
    load_env()
    API_KEY = os.environ.get("GROQ_API_KEY") or os.environ.get("GROK_API_KEY") or ""
    if not API_KEY:
        sys.exit("Groq API 키가 없습니다. 저장소 루트 .env에 GROQ_API_KEY=... 를 넣으세요.")
    for role in MODELS:
        MODELS[role] = getattr(a, f"{role}_model") or MODELS[role]
    DAILY_TURNS = a.daily_turns
    TTS_CHECK["auto"] = a.tts == "auto"
    TTS_ON = tts_available()
    print(f"MVP 프로토타입: http://localhost:{a.port}  (하루 AI 대화 {DAILY_TURNS or "무제한"}{"턴" if DAILY_TURNS else ""}, "
          f"TTS {'Kokoro' if TTS_ON else '브라우저 (Kokoro 서버가 켜지면 30초 안에 자동으로 붙음)' if TTS_CHECK['auto'] else '브라우저'}, 모델 {MODELS})", flush=True)
    ThreadingHTTPServer(("127.0.0.1", a.port), Handler).serve_forever()


if __name__ == "__main__":
    for s in (sys.stdout, sys.stderr):
        s.reconfigure(encoding="utf-8")
    main()
