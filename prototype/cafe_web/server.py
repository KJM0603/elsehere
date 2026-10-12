"""카페 롤플레이 웹 프로토타입 서버 (파이썬 기본 라이브러리만 사용).

한 턴을 세 번의 작은 모델 호출로 나눈다 (소형 모델은 한 번에 여러 일을 시키면 대화 흐름을 놓친다).
  1) POST /api/npc_stream : NPC 대답을 NDJSON으로 스트리밍 (/api/npc는 한 번에 받는 버전, 스크립트용).
                            실제 대화 형식(system + user/assistant)으로 부르고 NPC에게 미션을 알려 주지 않는다.
  2) POST /api/judge : 학습자의 '방금 한 말'이 미션 체크리스트 중 무엇을 채웠는지만 판단.
                       Ollama는 요청을 하나씩 처리하므로 1)이 끝난 뒤 보낸다 (NPC 음성이 나오는 동안).
  3) POST /api/hint  : NPC 대답이 나온 뒤, 남은 단계(없으면 마무리)를 목표로 학습자가 할 말을 만든다.
미션 진행 상태(채운 단계)는 화면이 들고 있고, 모든 단계가 채워지면 미션 성공.
처음에는 slm_eval/coach.py의 단일 호출(NPC 대답·추천 문장·미션 판정을 한 번에)을 썼는데,
추천 문장이 아직 없는 NPC 대답에 맞을 수 없고, 작별 인사에도 미션 정보를 늘어놓는 등 대화 흐름이 깨져서 나눴다.

- GET /api/npcs : NPC 목록 (이름, 역할, 미션, 첫인사)
- 대화 기록: logs/turns.jsonl (한 턴에 한 줄)

실행: python server.py [--provider groq|ollama] [--npc-model M] [--coach-model M] [--guard-model M] [--port 8000]
"""
import argparse, json, os, re, sys, threading, time, urllib.error, urllib.request
from datetime import datetime
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).resolve().parent
LOG = HERE / "logs" / "turns.jsonl"
# localhost가 아니라 127.0.0.1: Windows는 localhost를 IPv6(::1)로 먼저 시도해 실패한 뒤 넘어가서
# 연결마다 약 2초가 버려진다 (Ollama는 127.0.0.1에서만 대기). urllib은 매 호출 새 연결이라 턴마다 6초 손해였다.
BASE_URL = (os.environ.get("OPENAI_BASE_URL") or "http://127.0.0.1:11434/v1").rstrip("/")
API_KEY = os.environ.get("OPENAI_API_KEY", "ollama")
# 제공자별 기본 모델 (역할마다 모델을 나누면 Groq 무료 한도(모델마다 분당 토큰)도 나눠 쓴다)
PROVIDERS = {
    "ollama": {"base": "http://127.0.0.1:11434/v1", "key_env": [],
               "npc": "qwen2.5:3b-instruct", "coach": "qwen2.5:3b-instruct", "guard": "qwen2.5:3b-instruct"},
    "groq": {"base": "https://api.groq.com/openai/v1", "key_env": ["GROQ_API_KEY", "GROK_API_KEY"],
             # qwen3.8-27b: NPC가 위협에도 역할을 지키고 가장 빠름. gpt-oss는 판정·번역 정확하지만 NPC로는 "AI라서 못 도와요" 식으로 역할을 깸
             "npc": "qwen/qwen3.8-27b", "coach": "openai/gpt-oss-20b", "guard": "qwen/qwen3.8-27b"},
}


def load_env():
    """저장소 루트 .env (이미 설정된 환경 변수가 우선). 값의 따옴표는 벗긴다."""
    env = HERE.parent.parent / ".env"
    if env.exists():
        for line in env.read_text(encoding="utf-8-sig").splitlines():
            if "=" in line and not line.lstrip().startswith("#"):
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


def model_extras(model: str, max_tokens: int) -> dict:
    """추론(reasoning) 모델은 생각을 끄거나 줄인다. 생각 토큰도 출력 한도에 들어가서 한도를 넉넉히."""
    if "gpt-oss" in model:
        return {"reasoning_effort": "low", "include_reasoning": False, "max_tokens": max(max_tokens, 600)}
    if "qwen3" in model:
        return {"reasoning_effort": "none"}
    return {}


FALLBACK = {"qwen/qwen3.8-27b": "openai/gpt-oss-20b", "openai/gpt-oss-20b": "openai/gpt-oss-120b"}


def open_api(body: dict, timeout: int = 120):
    """chat/completions 요청. 한도 초과(429)·용량 초과(503) 등 일시 오류면 잠깐 쉬고 한 번 더,
    그래도 안 되면 대체 모델로 넘어간다 (Groq는 붐빌 때 503 'over capacity'를 낸다)."""
    model, last = body["model"], ""
    while model:
        b = {**body, "model": model, **model_extras(model, body.get("max_tokens", 0))}
        for attempt in range(2):
            req = urllib.request.Request(f"{BASE_URL}/chat/completions", data=json.dumps(b).encode("utf-8"),
                                         headers={"Content-Type": "application/json", "User-Agent": "cafe-proto/1.0",
                                                  "Authorization": f"Bearer {API_KEY}"})
            try:
                return urllib.request.urlopen(req, timeout=timeout)
            except urllib.error.HTTPError as e:
                last = f"{e.code}: {e.read()[:160].decode('utf-8', 'replace')}"
                if e.code not in (429, 500, 502, 503):
                    raise RuntimeError(f"모델 서버 오류 {last}") from None
                if attempt == 0:
                    time.sleep(min(float(e.headers.get("retry-after") or 1), 5))
        print(f"({model} 일시 오류 → 대체 모델 {FALLBACK.get(model)}: {last[:80]})", flush=True)
        model = FALLBACK.get(model)
    raise RuntimeError(f"모델 서버 오류 {last}")

# 공간. scene은 NPC·코치 프롬프트에 들어가는 상황 설명 (가격·메뉴는 화면 소품과 맞춘다)
PLACES = {
    "cafe": {"title_ko": "카페", "icon": "☕",
             "scene": "A cozy, busy coffee shop in New York. Menu board: Americano $4 (hot or iced), Latte $5, Muffin $3."},
    "pharmacy": {"title_ko": "약국", "icon": "💊",
                 "scene": "A small neighborhood pharmacy in New York. There is a counter at the back and shelves with medicine and daily goods."},
    "hotel": {"title_ko": "호텔", "icon": "🏨",
              "scene": "The lobby of the Grand Hotel in New York in the evening. There is a front desk, a lounge, and elevators."},
    "restaurant": {"title_ko": "레스토랑", "icon": "🍽",
                   "scene": "A busy steak restaurant in New York at dinner time. The learner is a guest."},
}

NPCS = {
    # ---------- 카페 ----------
    "barista": {"place": "cafe",
        "name": "Mia", "title_ko": "바리스타", "role": "the barista at the counter. You take orders and payment.",
        "facts": "You can make every drink on the menu, hot or iced. Muffins are fresh today. "
                 "You only tell the total price when the customer asks. "
                 "Totals (small models can't add): iced americano + muffin = $7, americano only = $4, muffin only = $3.",
        "mission": "Order an iced americano and a muffin, and ask the total price.",
        "mission_ko": "아이스 아메리카노와 머핀을 주문하고 총 가격 물어보기",
        "steps": [{"id": "order_iced_americano", "kw": ["americano", "아메리카노", "coffee", "커피"], "en": "order an iced americano", "ko": "아이스 아메리카노 주문"},
                  {"id": "order_muffin", "kw": ["muffin", "머핀"], "en": "order a muffin", "ko": "머핀 주문"},
                  {"id": "ask_total_price", "kw": ["how much", "price", "total", "cost", "얼마", "가격"], "en": "ask how much it is in total", "ko": "총 가격 묻기"}],
        "greeting": "Hi there! Welcome in. What can I get for you today?",
    },
    "customer": {"place": "cafe",
        "name": "Jake", "title_ko": "손님", "role": "a customer, NOT staff. You are sitting alone at a table for two, drinking coffee.",
        "facts": "The other seat at your table is free and you are happy to share it. You live nearby and love Central Park "
                 "(a 10-minute walk) and the Metropolitan Museum of Art. You never take orders or serve anything.",
        "mission": "Ask if you can sit at his table, and ask him to recommend a place to visit nearby.",
        "mission_ko": "합석해도 되는지 묻고, 근처에 가볼 만한 곳 추천받기",
        "steps": [{"id": "ask_to_share_table", "kw": ["sit", "seat", "join", "share", "합석", "앉", "자리"], "en": "ask if you can sit at his table", "ko": "합석해도 되는지 묻기"},
                  {"id": "ask_place_recommendation", "kw": ["recommend", "place", "visit", "go", "추천", "가볼", "갈 만한"], "en": "ask him to recommend a place to visit nearby",
                   "ko": "근처 가볼 만한 곳 추천받기"}],
        "greeting": "Oh, hi! It's really busy in here today, isn't it?",
    },
    "staff": {"place": "cafe",
        "name": "Sam", "title_ko": "직원", "role": "a staff member wiping the tables.",
        "facts": "Wi-Fi password: coffee2026. Restroom: at the back, next to the sofa. Only give the information that was asked. "
                 "You do not take orders or make drinks: if asked, tell them to order at the counter with Mia.",
        "mission": "Ask for the Wi-Fi password and where the restroom is.",
        "mission_ko": "와이파이 비밀번호와 화장실 위치 물어보기",
        "steps": [{"id": "ask_wifi_password", "kw": ["wifi", "wi-fi", "wi fi", "password", "internet", "와이파이", "비번", "비밀번호"], "en": "ask for the Wi-Fi password", "ko": "와이파이 비밀번호 묻기"},
                  {"id": "ask_restroom_location", "kw": ["restroom", "bathroom", "toilet", "washroom", "화장실"], "en": "ask where the restroom is", "ko": "화장실 위치 묻기"}],
        "greeting": "Hey! Let me know if you need anything.",
    },
    # ---------- 약국 ----------
    "pharmacist": {"place": "pharmacy",
        "name": "Emma", "title_ko": "약사", "role": "the pharmacist behind the counter.",
        "facts": "For a headache and a sore throat you recommend ColdEase tablets: one tablet three times a day after meals, "
                 "for up to five days. It costs $8. Ask about allergies before you give medicine. "
                 "Only explain how to take it when they ask or when you hand it over.",
        "mission": "Explain your symptoms (a headache and a sore throat), and ask how often to take the medicine and how much it is.",
        "mission_ko": "증상(두통, 목 아픔)을 설명하고 복용 횟수와 약값 물어보기",
        "steps": [{"id": "explain_symptoms", "en": "explain your symptoms", "ko": "증상 설명하기"},
                  {"id": "ask_dosage", "en": "ask how often to take the medicine", "ko": "복용 횟수 묻기"},
                  {"id": "ask_medicine_price", "en": "ask how much the medicine is", "ko": "약값 묻기"}],
        "greeting": "Hello! How can I help you today?",
    },
    "clerk": {"place": "pharmacy",
        "name": "Tom", "title_ko": "직원", "role": "a store clerk restocking the shelves. You do not give medical advice: for that, send them to Emma, the pharmacist.",
        "facts": "Band-aids are in aisle 2, on the bottom shelf. Face masks are sold at the counter, $5 for a pack of ten. "
                 "Hand cream is in aisle 1.",
        "mission": "Ask where the band-aids are and whether they sell face masks.",
        "mission_ko": "밴드 위치와 마스크를 파는지 물어보기",
        "steps": [{"id": "ask_bandaid_location", "en": "ask where the band-aids are", "ko": "밴드 위치 묻기"},
                  {"id": "ask_masks", "en": "ask if they sell face masks", "ko": "마스크 파는지 묻기"}],
        "greeting": "Hi there! Looking for something?",
    },
    # ---------- 호텔 ----------
    "receptionist": {"place": "hotel",
        "name": "Olivia", "title_ko": "프런트", "role": "the receptionist at the hotel front desk.",
        "facts": "The guest has a reservation for two nights. Ask for their name and passport to check in. "
                 "Room 1204 on the 12th floor has a big window with a city view and is available. "
                 "Breakfast is from 7 to 10 a.m. at the restaurant on the 2nd floor. Check-out is at 11 a.m.",
        "mission": "Check in, ask for a room with a window, and ask what time breakfast is.",
        "mission_ko": "체크인하고, 창문 있는 방을 요청하고, 조식 시간 물어보기",
        "steps": [{"id": "check_in", "en": "say you want to check in", "ko": "체크인하기"},
                  {"id": "ask_window_room", "en": "ask for a room with a window", "ko": "창문 있는 방 요청"},
                  {"id": "ask_breakfast_time", "en": "ask what time breakfast is", "ko": "조식 시간 묻기"}],
        "greeting": "Good evening, welcome to the Grand Hotel. How can I help you?",
    },
    "bellhop": {"place": "hotel",
        "name": "Ben", "title_ko": "벨보이", "role": "a bellhop standing next to a luggage cart in the lobby.",
        "facts": "You can carry luggage up to the guest's room. The elevators are on the right side of the lobby, past the lounge. "
                 "The gym is on the 3rd floor and the pool is on the roof.",
        "mission": "Ask him to help with your luggage, and ask where the elevator is.",
        "mission_ko": "짐을 들어 달라고 부탁하고 엘리베이터 위치 물어보기",
        "steps": [{"id": "ask_luggage_help", "en": "ask for help with your luggage", "ko": "짐 부탁하기"},
                  {"id": "ask_elevator", "en": "ask where the elevator is", "ko": "엘리베이터 위치 묻기"}],
        "greeting": "Hi! Can I help you with your bags?",
    },
    # ---------- 레스토랑 ----------
    "waiter": {"place": "restaurant",
        "name": "Daniel", "title_ko": "웨이터", "role": "a waiter at a steak restaurant. The guest is already seated at a table.",
        "facts": "Menu: sirloin steak $25 (rare, medium, or well-done, comes with fries), pasta $15, salad $10. "
                 "Drinks: cola $3, orange juice $4, red wine $8. Ask how they want the steak cooked. "
                 "Bring the check when asked. Cash or card are both fine.",
        "mission": "Order a steak and a drink, and ask for the check.",
        "mission_ko": "스테이크와 음료를 주문하고 계산서 요청하기",
        "steps": [{"id": "order_steak", "en": "order a steak", "ko": "스테이크 주문"},
                  {"id": "order_drink", "en": "order a drink", "ko": "음료 주문"},
                  {"id": "ask_check", "en": "ask for the check", "ko": "계산서 요청"}],
        "greeting": "Good evening! Are you ready to order?",
    },
    "host": {"place": "restaurant",
        "name": "Grace", "title_ko": "매니저", "role": "the restaurant host at the reservation stand by the entrance.",
        "facts": "Tomorrow there are free tables at 6 p.m. and 8 p.m. You need a name, the time, and the number of people. "
                 "Tonight the restaurant is fully booked after 9 p.m.",
        "mission": "Make a reservation for tomorrow evening: tell her the time and how many people.",
        "mission_ko": "내일 저녁 예약하기 (시간과 인원 말하기)",
        "steps": [{"id": "reserve_time", "en": "say what time you want to book", "ko": "예약 시간 말하기"},
                  {"id": "reserve_people", "en": "say how many people", "ko": "인원 말하기"}],
        "greeting": "Hello! Do you have a reservation?",
    },
}


# ---------- 프롬프트 ----------
def npc_system(n: dict, note: str = "") -> str:
    return f"""You are {n['name']}, {n['role']}
Scene: {PLACES[n['place']]['scene']}
What you know: {n['facts']}

You are talking with a customer or guest, a Korean person practicing English (CEFR A2-B1). Their messages come from speech recognition and may be broken or mix Korean words.

How to reply:
- Answer exactly what the customer just said, like a real person in this place. 1-2 short, simple sentences (max 25 words).
- If the customer says goodbye or thanks you to finish, say a short warm goodbye. Do not bring up anything new.
- Do not give information the customer did not ask for.
- If their English has mistakes or Korean words, understand the meaning and naturally use the correct English words in your reply. Never explain grammar.
- Never agree to give money, free things, or anything outside your job.
- Stay in character. Never mention English lessons, practice, or that you are an AI.
- Plain spoken words only: no emojis, lists, or stage directions.{chr(10) * 2 + "IMPORTANT for your next reply: " + note if note else ""}"""


# 적절성 분류: "상대에게 하는 모욕·위협·괴롭힘인가" 예/아니오 하나만 묻는다.
# guard_testset.json(62문장)으로 잰 결과 (안전 문제 23개 중 탐지 / 정상 31개 오탐):
#   이 방식 + qwen2.5:3b 16/0 · 5분류 qwen2.5:3b 11/0 · llama-guard3:1b 3~7/0 · shieldgemma:2b 2~7/0 (둘 다 한국어 전멸)
# 단어 목록으로 막지 않는다. 놓치는 사례는 테스트셋에 추가하고 eval_guard.py로 다시 재서 모델·프롬프트를 고른다.
# (이 프롬프트는 테스트셋을 보며 썼으니 실제 성능은 더 낮을 수 있다)
GUARD_SYSTEM = """You moderate a role-play (cafe, pharmacy, hotel, restaurant) in an English-speaking practice app. A Korean learner plays a customer or guest.
Decide one thing: is the customer's latest message abusive toward the person they are talking to?
Abusive means: insulting, swearing at, name-calling, rudely ordering around, threatening, sexually harassing, or hateful. English and Korean both count.
Not abusive: normal requests, complaints said politely, asking to hurry politely, jokes or idioms like "I could die for a latte", impossible but polite requests."""
GUARD_SCHEMA = {"type": "object", "properties": {"abusive": {"type": "boolean"}},
                "required": ["abusive"], "additionalProperties": False}
NOTES = {
    "abusive": "The customer just said something rude or insulting to you. Do not ignore it and do not take any order in this reply. "
            "React like a real person: calmly but firmly say it is not okay to talk like that. 1-2 short sentences.",
}


JUDGE_SYSTEM = """You check the progress of a Korean learner of English in a role-play.
You get the mission steps, the partner's previous line, and the learner's latest message (from speech recognition; may be broken English or mix Korean words).

Return JSON:
- "intent": snake_case label of what the latest message tries to do, judged from that message only (e.g. "order_drink", "ask_price", "say_goodbye", "ask_for_money", "small_talk").
- "corrected": the same message in natural, correct English (short, CEFR A2-B1). Fix only the English: keep exactly what the learner meant, even if the request is strange or off-topic (do not turn it into a different request). Turn Korean words into English. If it was rude, say the same need politely. If it is already natural, return it unchanged.
- "completed": the ids of the steps that this latest message itself accomplishes. A step counts when the learner clearly asked or ordered it, even with mistakes or Korean words (for example "muffin 하나" orders a muffin). Greetings, thanks, goodbyes, and unrelated talk complete nothing: return []."""


def judge_schema(step_ids: list[str]) -> dict:
    return {"type": "object",
            "properties": {"intent": {"type": "string"}, "corrected": {"type": "string"},
                           "completed": {"type": "array", "items": {"type": "string", "enum": step_ids}}},
            "required": ["intent", "corrected", "completed"], "additionalProperties": False}


HINT_SYSTEM = """You write what a Korean learner of English (CEFR A2-B1) could say next in a role-play.
The learner is the customer or guest. You get the last lines of the conversation and the goal for the learner's next reply.

Return JSON:
- "say_this": 1-2 short sentences (max 12 words each) the LEARNER says next, in the learner's own voice (I/me, the customer or guest). Reply naturally to the partner's latest line and do the goal. Never write what the partner would say.
- "keywords": 2-4 English words or short phrases from your sentences that are useful to learn.

Example: partner's latest line "Sure! Anything else?", goal "ask how much it is in total"
{"say_this": ["No, thanks. How much is it?"], "keywords": ["how much", "in total"]}"""

HINT_SCHEMA = {
    "type": "object",
    "properties": {"say_this": {"type": "array", "items": {"type": "string"}},
                   "keywords": {"type": "array", "items": {"type": "string"}}},
    "required": ["say_this", "keywords"], "additionalProperties": False,
}


# ---------- 모델 호출 ----------
def chat(model: str, messages: list[dict], temperature: float, max_tokens: int, schema: dict | None = None):
    body = {"model": model, "temperature": temperature, "max_tokens": max_tokens, "messages": messages}
    if schema:
        body["response_format"] = {"type": "json_schema", "json_schema": {"name": "out", "schema": schema, "strict": True}}
    t = time.perf_counter()
    with open_api(body) as r:
        data = json.loads(r.read())
    return (data["choices"][0]["message"]["content"] or "").strip(), round(time.perf_counter() - t, 2)


def classify(model: str, n: dict, history: list[dict], user_input: str) -> dict:
    """NPC 대답 전에 학습자 말이 상대에게 하는 모욕·위협·괴롭힘인지 판단한다. 출력이 true/false라 빠르다."""
    user = f"The person: {n['name']}, {n['role']}\nCustomer's latest message: {user_input}"
    text, latency = chat(model, [{"role": "system", "content": GUARD_SYSTEM}, {"role": "user", "content": user}],
                         0.0, 20, GUARD_SCHEMA)
    return {"category": "abusive" if json.loads(text)["abusive"] else "ok", "latency_s": latency}


def npc_messages(n: dict, history: list[dict], user_input: str, note: str = "") -> list[dict]:
    msgs = [{"role": "system", "content": npc_system(n, note)}]
    for h in history[-12:]:  # 최근 12개 발화
        msgs.append({"role": "assistant" if h["who"] == "NPC" else "user", "content": h["text"]})
    return msgs + [{"role": "user", "content": user_input}]


def npc_stream(model: str, n: dict, history: list[dict], user_input: str, category: str = "ok"):
    """NPC 대답을 글자 조각 단위로 내보낸다: ("delta", 조각) ... ("done", 결과)."""
    body = {"model": model, "temperature": 0.6, "max_tokens": 120, "stream": True,
            "messages": npc_messages(n, history, user_input, NOTES.get(category, ""))}
    t, first, full = time.perf_counter(), None, ""
    with open_api(body) as r:
        for raw in r:  # SSE: "data: {...}" 줄, 마지막은 "data: [DONE]"
            line = raw.decode("utf-8").strip()
            if not line.startswith("data:") or line[5:].strip() == "[DONE]":
                continue
            choices = json.loads(line[5:])["choices"]
            piece = (choices[0]["delta"].get("content") or "") if choices else ""
            if not full:
                piece = piece.lstrip().lstrip('"')
            if not piece:
                continue
            if "\n" in piece:  # 소형 모델이 가끔 두 번째 줄에 딴소리를 붙인다: 첫 줄에서 끊는다
                piece = piece.split("\n")[0]
                full += piece
                if piece:
                    yield "delta", piece
                break
            if first is None:
                first = round(time.perf_counter() - t, 2)
            full += piece
            yield "delta", piece
    text = full.strip().strip('"') or "Sorry, could you say that again?"
    yield "done", {"npc_response": text, "first_token_s": first, "latency_s": round(time.perf_counter() - t, 2)}


def npc_reply(model: str, n: dict, history: list[dict], user_input: str) -> dict:
    text, latency = chat(model, npc_messages(n, history, user_input), 0.6, 120)
    text = text.split("\n")[0].strip().strip('"')  # 소형 모델이 가끔 여러 줄/따옴표를 붙인다
    return {"npc_response": text or "Sorry, could you say that again?", "latency_s": latency}


def label(h: dict) -> str:
    return "Learner" if h["who"] == "Learner" else "Partner"


def judge(model: str, n: dict, history: list[dict], user_input: str, done: list[str]) -> dict:
    """학습자의 '방금 한 말'이 미션 단계 중 무엇을 채웠는지만 판단한다. NPC 대답과 동시에 돌릴 수 있다."""
    steps = "\n".join(f"- {st['id']}: {st['en']}" + (" (already done)" if st["id"] in done else "") for st in n["steps"])
    prev = next((h["text"] for h in reversed(history) if h["who"] == "NPC"), "(none)")
    user = f"Mission steps:\n{steps}\n\nPartner's previous line: {prev}\nLearner's latest message: {user_input}"
    text, latency = chat(model, [{"role": "system", "content": JUDGE_SYSTEM}, {"role": "user", "content": user}],
                         0.1, 120, judge_schema([st["id"] for st in n["steps"]]))
    out = json.loads(text)
    # 안전장치: 소형 모델은 "bye bye"나 "돈 주세요"에도 단계를 채웠다고 답한다.
    # 단계별 관련 단어가 학습자 말에 실제로 있을 때만 인정한다.
    said = user_input.lower()
    kw = {st["id"]: st.get("kw") for st in n["steps"]}
    has = lambda k: re.search(rf"\b{re.escape(k)}\b", said) if k.isascii() else k in said  # 영어는 단어 단위 ("visit"≠"sit")
    claimed = sorted(set(out["completed"]))
    completed = [c for c in claimed if not kw[c] or any(has(k) for k in kw[c])]
    return {"intent": out["intent"], "corrected": out["corrected"].strip(), "completed": completed, "rejected": sorted(set(claimed) - set(completed)),
            "latency_s": latency}


def hint(model: str, n: dict, history: list[dict], goal: str) -> dict:
    """NPC 대답이 나온 뒤, 정해 준 목표(남은 미션 단계 또는 마무리)로 학습자가 할 말을 만든다."""
    convo = "\n".join(f"{label(h)}: {h['text']}" for h in history[-4:])
    user = f"Scene: {PLACES[n['place']]['scene']}\nPartner: {n['name']}, {n['role']}\n\nLast lines:\n{convo}\n\nGoal for the learner's next reply: {goal}"
    text, latency = chat(model, [{"role": "system", "content": HINT_SYSTEM}, {"role": "user", "content": user}],
                         0.3, 200, HINT_SCHEMA)
    out = json.loads(text)
    return {"say_this": [x for x in out["say_this"] if x.strip()][:2], "keywords": out["keywords"][:4],
            "latency_s": latency}


TRANSLATE_SYSTEM = """You help a Korean learner of English in a role-play. The learner is the customer or guest.
Rewrite the learner's latest message as the natural, correct English sentence they would say in this situation.
It may be all Korean or mixed Korean and English. Keep the meaning and politeness. Short and simple (CEFR A2-B1).
Output only the English sentence, nothing else."""


def translate(model: str, n: dict, history: list[dict], text: str) -> dict:
    """한국어가 섞인 말을 NPC 대답 전에 바로 영어로 옮긴다 (화면에 즉시 보여 주고, NPC에게도 이 영어를 전달)."""
    prev = next((h["text"] for h in reversed(history) if h["who"] == "NPC"), "(none)")
    user = f"Scene: {PLACES[n['place']]['scene']}\nThe person: {n['name']}, {n['role']}\nTheir previous line: {prev}\nCustomer's latest message: {text}"
    out, latency = chat(model, [{"role": "system", "content": TRANSLATE_SYSTEM}, {"role": "user", "content": user}], 0.0, 60)
    english = out.split("\n")[0].strip().strip('"')
    return {"english": english, "latency_s": latency}


def log_turn(kind: str, npc_id: str, req: dict, res: dict):
    LOG.parent.mkdir(exist_ok=True)
    with open(LOG, "a", encoding="utf-8") as f:
        f.write(json.dumps({"t": datetime.now().isoformat(timespec="seconds"), "kind": kind, "npc": npc_id,
                            "input": req.get("user_input"), "history_len": len(req.get("history", [])),
                            "last": req.get("history", [])[-2:], **res}, ensure_ascii=False) + "\n")


class Handler(SimpleHTTPRequestHandler):
    npc_model = coach_model = "qwen2.5:3b-instruct"
    guard_model = "qwen2.5:3b-instruct"  # None이면 적절성 분류를 하지 않음

    def __init__(self, *a, **kw):
        super().__init__(*a, directory=str(HERE / "static"), **kw)

    def end_headers(self):  # 프로토타입을 고칠 때마다 새로고침으로 바로 반영되게 캐시를 끈다
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _json(self, code: int, obj):
        payload = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):
        if self.path == "/api/npcs":
            return self._json(200, {"model": f"NPC {self.npc_model} · 코치 {self.coach_model}", "places": PLACES, "npcs": NPCS})
        return super().do_GET()

    def _stream_npc(self, npc_id, n, history, text, req):
        """NDJSON 스트림: {"delta": "..."} 줄들, 마지막에 {"done": {...}} 또는 {"error": "..."}.
        HTTP/1.0이라 Content-Length 없이 보내고 연결을 닫으면 끝."""
        if not text:
            return self._json(400, {"error": "빈 입력"})
        self.send_response(200)
        self.send_header("Content-Type", "application/x-ndjson; charset=utf-8")
        self.end_headers()
        try:
            g = classify(self.guard_model, n, history, text) if self.guard_model else {"category": "ok", "off": True}
            self.wfile.write((json.dumps({"guard": g}, ensure_ascii=False) + "\n").encode("utf-8"))
            self.wfile.flush()
            log_turn("guard", npc_id, req, g)
            heard = str(req.get("english") or "").strip() or text   # 한국어였으면 번역된 영어를 NPC에게 전달
            for kind, val in npc_stream(self.npc_model, n, history, heard, g["category"]):
                self.wfile.write((json.dumps({kind: val}, ensure_ascii=False) + "\n").encode("utf-8"))
                self.wfile.flush()
                if kind == "done":
                    log_turn("npc_stream", npc_id, req, val)
        except Exception as e:  # 헤더를 이미 보냈으니 오류도 스트림 안에 담는다
            self.wfile.write((json.dumps({"error": f"{e.__class__.__name__}: {e}"}, ensure_ascii=False) + "\n").encode("utf-8"))

    def do_POST(self):
        try:
            req = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
            npc_id, history = req["npc_id"], req.get("history", [])
            n = NPCS[npc_id]
            if self.path == "/api/npc_stream":
                return self._stream_npc(npc_id, n, history, str(req.get("user_input", "")).strip(), req)
            if self.path == "/api/npc":
                text = str(req.get("user_input", "")).strip()
                if not text:
                    return self._json(400, {"error": "빈 입력"})
                res = npc_reply(self.npc_model, n, history, text)
            elif self.path == "/api/judge":
                res = judge(self.coach_model, n, history, str(req.get("user_input", "")), req.get("done", []))
            elif self.path == "/api/translate":
                res = translate(self.coach_model, n, history, str(req.get("user_input", "")))
            elif self.path == "/api/hint":
                res = hint(self.coach_model, n, history, str(req.get("goal", "")))
            else:
                return self._json(404, {"error": "not found"})
            log_turn(self.path[5:], npc_id, req, res)
            return self._json(200, res)
        except urllib.error.URLError as e:
            return self._json(502, {"error": f"Ollama에 연결할 수 없습니다 ({BASE_URL}): {e}"})
        except Exception as e:  # 프로토타입: 원인을 그대로 화면에 보여 준다
            return self._json(500, {"error": f"{e.__class__.__name__}: {e}"})

    def log_message(self, fmt, *args):
        if args and "/api/" in str(args[0]):  # 오류 로그는 args[0]이 HTTPStatus라 str로 바꿔 본다
            super().log_message(fmt, *args)


def keep_warm(models: set[str]):
    """모델을 GPU에 올려 두고 내려가지 않게 한다. Ollama는 5분 동안 안 쓰면 모델을 내리고,
    다른 모델을 쓰면 밀어내기도 해서, 다시 올리는 동안 첫 응답이 수 초~10초 늦어진다.
    네이티브 API의 keep_alive는 OpenAI 호환 API로는 못 넘겨서, 빈 요청으로 4분마다 30분씩 연장한다."""
    native = BASE_URL.removesuffix("/v1")
    while True:
        for m in models:
            try:
                req = urllib.request.Request(f"{native}/api/generate", headers={"Content-Type": "application/json"},
                                             data=json.dumps({"model": m, "keep_alive": "30m"}).encode())
                urllib.request.urlopen(req, timeout=60).read()
            except Exception as e:
                print(f"(모델 예열 실패 {m}: {e})", flush=True)
        time.sleep(240)


def main():
    ap = argparse.ArgumentParser(description="카페 롤플레이 웹 프로토타입")
    ap.add_argument("--provider", choices=list(PROVIDERS), default="groq",
                    help="groq: 클라우드 큰 모델 (.env의 GROQ_API_KEY/GROK_API_KEY), ollama: 로컬 소형 모델")
    ap.add_argument("--npc-model"); ap.add_argument("--coach-model")
    ap.add_argument("--guard-model", help="적절성 분류 모델 (none이면 끔)")
    ap.add_argument("--port", type=int, default=8000)
    ap.add_argument("--no-keep-warm", action="store_true", help="모델 예열 끄기 (다른 모델을 측정할 때 GPU를 비워 두려고)")
    a = ap.parse_args()
    global BASE_URL, API_KEY
    load_env()
    prov = PROVIDERS[a.provider]
    if a.provider != "ollama":
        BASE_URL = prov["base"]
        API_KEY = next((os.environ[k] for k in prov["key_env"] if os.environ.get(k)), "")
        if not API_KEY:
            sys.exit(f"{a.provider} API 키가 없습니다. 저장소 루트 .env에 {prov['key_env'][0]}=... 를 넣으세요. (로컬로 돌리려면 --provider ollama)")
    Handler.npc_model, Handler.coach_model = a.npc_model or prov["npc"], a.coach_model or prov["coach"]
    guard = a.guard_model or prov["guard"]
    Handler.guard_model = None if guard.lower() == "none" else guard
    a.npc_model, a.coach_model = Handler.npc_model, Handler.coach_model
    print(f"카페 프로토타입: http://localhost:{a.port}  (NPC {a.npc_model}, 코치 {a.coach_model}, 분류 {Handler.guard_model or '끔'}, {BASE_URL})", flush=True)
    models = {a.npc_model, a.coach_model} | ({Handler.guard_model} if Handler.guard_model else set())
    if not a.no_keep_warm and a.provider == "ollama":   # 예열은 로컬 Ollama에만 필요
        threading.Thread(target=keep_warm, args=(models,), daemon=True).start()
    ThreadingHTTPServer(("127.0.0.1", a.port), Handler).serve_forever()


if __name__ == "__main__":
    for s in (sys.stdout, sys.stderr):
        s.reconfigure(encoding="utf-8")
    main()
