"""영어 스피킹 학습용 AI 튜터 프로토타입 (텍스트 입력, STT/TTS 연결 전 단계)

한 턴의 흐름:
  1) 학습자 발화 입력 (나중에 STT 결과로 교체)
  2) 튜터 응답을 스트리밍으로 생성 (--feedback turn이면 학습자 발화 피드백도 동시에 생성)
     - 문장이 하나 완성될 때마다 on_sentence()가 호출됨 -> 나중에 여기서 TTS 호출
  3) 튜터 응답이 끝나면 다음에 할 말 추천 3개(쉬움/보통/도전)를 생성
     - 실서비스에서는 TTS가 재생되는 동안 만들어지므로 사용자는 기다리지 않음
  4) /end 입력 시 sessions/에 저장
     - end(기본): 전체 대화를 한 번에 보내 발화별 교정 + 리포트를 받음
     - turn: 매 턴 피드백을 모아 세션 리포트(반복 실수, 복습 표현) 생성

실행: python tutor.py --lesson cafe [--level B1] [--feedback end|turn]
      python tutor.py --replay sessions/<파일>.json   # 저장된 대화로 종료 리뷰만 다시 실행
"""
import argparse, asyncio, json, os, re, sys, time
from datetime import datetime
from pathlib import Path

import httpx

from lessons import LESSONS
from prompts import (FEEDBACK_SCHEMA, FEEDBACK_SYSTEM, REPORT_SCHEMA, REPORT_SYSTEM, REVIEW_SCHEMA,
                     REVIEW_SYSTEM, SUGGEST_SCHEMA, SUGGEST_SYSTEM, tutor_system)

# 로컬 Ollama(OpenAI 호환 API)를 쓴다. vLLM, LM Studio 등은 OPENAI_BASE_URL로 바꾼다.
# 역할별 모델. 실시간 경로(tutor, suggest)는 빠른 모델, 종료 후 경로(review, report)는 품질 우선으로 바꿀 수 있다.
MODELS = {"tutor": "qwen2.5:3b-instruct", "feedback": "qwen2.5:3b-instruct",
          "suggest": "qwen2.5:3b-instruct", "report": "qwen2.5:3b-instruct", "review": "qwen2.5:3b-instruct"}
TEMPERATURE = {"tutor": 0.7, "feedback": 0.2, "suggest": 0.5, "report": 0.3, "review": 0.2}
MAX_TOKENS = {"tutor": 150, "feedback": 800, "suggest": 800, "report": 1500, "review": 3000}

HERE = Path(__file__).resolve().parent
ENV_FILE = HERE.parent.parent / ".env"
SENTENCE_END = re.compile(r"(?<=[.!?])\s+")
LEVEL_KO = {"easy": "쉬움", "medium": "보통", "challenge": "도전"}
TYPE_KO = {"grammar": "문법", "vocabulary": "어휘", "word_order": "어순", "naturalness": "자연스러움"}


def load_env():
    """저장소 루트의 .env를 읽는다 (이미 설정된 환경 변수가 우선)."""
    if not ENV_FILE.exists():
        return
    for line in ENV_FILE.read_text(encoding="utf-8-sig").splitlines():
        if "=" in line and not line.lstrip().startswith("#"):
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


def base_url() -> str:
    return (os.environ.get("OPENAI_BASE_URL") or "http://localhost:11434/v1").rstrip("/")


def normalize(text: str) -> str:
    """음성 인식 결과 비교용: 소문자, 영문과 공백만 남김 ("I'd like" -> "id like")."""
    return " ".join(re.sub(r"[^a-z ]", "", text.lower()).split())


def make_client() -> httpx.AsyncClient:
    return httpx.AsyncClient(base_url=base_url(), timeout=300, headers={
        "Authorization": f"Bearer {os.environ.get('OPENAI_API_KEY', 'ollama')}"})


class TutorSession:
    def __init__(self, client: httpx.AsyncClient, lesson_id: str, level: str | None,
                 feedback_mode: str = "end"):
        self.client = client
        self.lesson = LESSONS[lesson_id]
        self.lesson_id = lesson_id
        self.level = level or self.lesson["level"]
        self.feedback_mode = feedback_mode   # "end": 종료 후 한 번에 교정, "turn": 매 턴 피드백
        self.system = tutor_system(self.lesson, self.level)
        self.history: list[dict] = []        # 튜터 모델에 보내는 대화 (append-only)
        self.transcript: list[tuple] = []    # ("Tutor"|"Learner", 텍스트)
        self.feedback_log: list[dict] = []
        self.used_targets: set[str] = set()
        self.suggestions: list[dict] = []
        self.metrics: list[dict] = []
        self._turn_timing: dict = {}

    # ---------- 공통 ----------
    def _transcript_text(self) -> str:
        return "\n".join(f"{who}: {text}" for who, text in self.transcript)

    def _lesson_text(self) -> str:
        return (f"Lesson: {self.lesson['setting']} Partner role: {self.lesson['role']}.\n"
                f"Learner level: CEFR {self.level}\n"
                f"Target expressions: {', '.join(self.lesson['targets'])}\n"
                f"Target expressions already used: {', '.join(sorted(self.used_targets)) or 'none'}")

    def _body(self, role: str, messages: list[dict]) -> dict:
        return {"model": MODELS[role], "temperature": TEMPERATURE[role], "max_tokens": MAX_TOKENS[role],
                "messages": messages}

    async def _ask_json(self, role: str, system: str, user_text: str, schema: dict):
        """구조화 출력(JSON schema)을 강제해 호출한다. 파싱에 실패하면 (None, 시간)."""
        body = self._body(role, [{"role": "system", "content": system}, {"role": "user", "content": user_text}])
        body["response_format"] = {"type": "json_schema",
                                   "json_schema": {"name": role, "schema": schema, "strict": True}}
        t = time.perf_counter()
        r = await self.client.post("/chat/completions", json=body)
        r.raise_for_status()
        elapsed = time.perf_counter() - t
        choice = r.json()["choices"][0]
        try:
            return json.loads(choice["message"]["content"]), elapsed
        except (json.JSONDecodeError, TypeError):
            why = "출력 길이 제한(MAX_TOKENS)에 걸림" if choice.get("finish_reason") == "length" else "JSON이 아님"
            print(f"\n  ({role} 응답을 읽지 못했습니다: {why})")
            return None, elapsed

    # ---------- 1. 튜터 응답 (스트리밍) ----------
    def on_sentence(self, sentence: str, t_since_start: float):
        """문장 하나가 완성될 때마다 호출. 실서비스에서는 여기서 TTS를 시작한다."""
        if "first_sentence" not in self._turn_timing:
            self._turn_timing["first_sentence"] = t_since_start

    async def tutor_reply(self) -> str | None:
        print("\nTutor: ", end="", flush=True)
        t0 = time.perf_counter()
        buf, full = "", ""
        body = {**self._body("tutor", [{"role": "system", "content": self.system}, *self.history]), "stream": True}
        async with self.client.stream("POST", "/chat/completions", json=body) as r:
            r.raise_for_status()
            async for line in r.aiter_lines():  # SSE: "data: {...}" 줄 단위, 마지막은 "data: [DONE]"
                if not line.startswith("data:") or line[5:].strip() == "[DONE]":
                    continue
                choices = json.loads(line[5:])["choices"]
                text = (choices[0]["delta"].get("content") or "") if choices else ""
                if not text:
                    continue
                if "first_token" not in self._turn_timing:
                    self._turn_timing["first_token"] = time.perf_counter() - t0
                print(text, end="", flush=True)
                full += text
                buf += text
                parts = SENTENCE_END.split(buf)
                for sentence in parts[:-1]:
                    self.on_sentence(sentence, time.perf_counter() - t0)
                buf = parts[-1]
        if buf.strip():
            self.on_sentence(buf, time.perf_counter() - t0)
        self._turn_timing["tutor_total"] = time.perf_counter() - t0
        print()
        reply = full.strip()
        if not reply:
            print("(튜터 응답이 비어 있습니다. 다시 말해 보세요.)")
            return None
        self.history.append({"role": "assistant", "content": reply})
        self.transcript.append(("Tutor", reply))
        return reply

    # ---------- 2. 학습자 발화 피드백 ----------
    async def feedback(self, utterance: str, context: str):
        user_text = (f"{self._lesson_text()}\n\nConversation before this utterance:\n{context or '(start)'}\n\n"
                     f"Learner's utterance (from speech recognition): \"{utterance}\"")
        data, elapsed = await self._ask_json("feedback", FEEDBACK_SYSTEM, user_text, FEEDBACK_SCHEMA)
        self._turn_timing["feedback"] = elapsed
        if data:
            data["target_expressions_used"] = self._known_targets(data["target_expressions_used"], [utterance])
            self.used_targets.update(data["target_expressions_used"])
            self.feedback_log.append({"utterance": utterance, **data})
        return data

    # ---------- 3. 다음 발화 추천 ----------
    async def suggest(self):
        user_text = f"{self._lesson_text()}\n\nConversation so far:\n{self._transcript_text()}"
        data, elapsed = await self._ask_json("suggest", SUGGEST_SYSTEM, user_text, SUGGEST_SCHEMA)
        self._turn_timing["suggest"] = elapsed
        self.suggestions = data["suggestions"] if data else []
        return data

    # ---------- 한 턴 ----------
    async def learner_turn(self, utterance: str):
        self._turn_timing = {}
        context = self._transcript_text()
        targets_before, log_len = set(self.used_targets), len(self.feedback_log)
        self.history.append({"role": "user", "content": utterance})
        self.transcript.append(("Learner", utterance))
        fb_task = None
        if self.feedback_mode == "turn":  # 튜터 응답과 동시에 진행
            fb_task = asyncio.create_task(self.feedback(utterance, context))
        reply = None
        try:
            reply = await self.tutor_reply()
        finally:
            if reply is None:  # 빈 응답 또는 서버 오류: 이번 발화를 없던 일로 되돌린다 (피드백이 먼저 끝났어도)
                if fb_task:
                    fb_task.cancel()
                self.history.pop(); self.transcript.pop()
                self.used_targets = targets_before
                del self.feedback_log[log_len:]
        if reply is None:
            return
        sg_task = asyncio.create_task(self.suggest())
        if fb_task:
            print_feedback(await fb_task)
        print_suggestions(await sg_task)
        self._print_metrics()

    async def start(self):
        self._turn_timing = {}
        self.history.append({"role": "user", "content":
                             "[Lesson start] Begin the role-play with a short greeting and a first question."})
        await self.tutor_reply()
        sg = await self.suggest()
        print_suggestions(sg)
        self._print_metrics()

    def _print_metrics(self):
        t = self._turn_timing
        parts = []
        if "first_token" in t:
            parts.append(f"튜터 첫 글자 {t['first_token']:.2f}s")
        if "first_sentence" in t:
            parts.append(f"첫 문장(TTS 시작 가능) {t['first_sentence']:.2f}s")
        parts.append(f"튜터 전체 {t.get('tutor_total', 0):.2f}s")
        if "feedback" in t:
            parts.append(f"피드백 {t['feedback']:.2f}s")
        if "suggest" in t:
            parts.append(f"추천 {t['suggest']:.2f}s")
        print(f"  [측정] {' · '.join(parts)}")
        self.metrics.append(dict(t))

    # ---------- 4. 세션 리포트 ----------
    async def report(self):
        payload = {"lesson": self._lesson_text(), "conversation": self._transcript_text(),
                   "feedback": self.feedback_log,
                   "targets": {t: (t in self.used_targets) for t in self.lesson["targets"]}}
        data, _ = await self._ask_json("report", REPORT_SYSTEM,
                                       json.dumps(payload, ensure_ascii=False, indent=1), REPORT_SCHEMA)
        print_report(data, self.lesson["targets"], self.used_targets)
        self._save(report=data)

    # ---------- 4'. 종료 후 리뷰 (교정 + 리포트를 한 번에) ----------
    async def review(self):
        """대화가 끝난 뒤 전체 대화를 한 번에 보내 발화별 교정과 리포트를 받는다.
        실시간 대화 경로(튜터 응답, 추천)와 분리되어 있어 대화 중 지연에 영향이 없다."""
        learner_lines = [text for who, text in self.transcript if who == "Learner"]
        if not learner_lines:
            print("\n학습자 발화가 없어 리뷰를 건너뜁니다.")
            return
        numbered, n = [], 0
        for who, text in self.transcript:
            if who == "Learner":
                n += 1
                who = f"[L{n}] Learner"
            numbered.append(f"{who}: {text}")
        user_text = (f"Lesson: {self.lesson['setting']} Partner role: {self.lesson['role']}.\n"
                     f"Learner level: CEFR {self.level}\n"
                     f"Target expressions: {', '.join(self.lesson['targets'])}\n\n"
                     "Conversation:\n" + "\n".join(numbered))
        print("\n리뷰 생성 중...")
        data, elapsed = await self._ask_json("review", REVIEW_SYSTEM, user_text, REVIEW_SCHEMA)
        if data:
            data["target_expressions_used"] = self._known_targets(data["target_expressions_used"], learner_lines)
            self.used_targets.update(data["target_expressions_used"])
            data["utterance_reviews"] = [  # 범위 밖 번호는 버리고, 원래 발화를 붙여 둔다
                {**r, "utterance": learner_lines[r["turn"] - 1]}
                for r in data["utterance_reviews"] if 1 <= r["turn"] <= len(learner_lines)]
        print_review(data)
        print_report(data, self.lesson["targets"], self.used_targets)
        print(f"\n  [측정] 리뷰 {elapsed:.2f}s")
        self._save(review=data, review_latency_s=elapsed)

    def _known_targets(self, used: list[str], lines: list[str]) -> list[str]:
        """모델이 돌려준 목표 표현을 레슨에 정의된 원래 표기로 맞추고, 학습자 발화에 실제로 그 문구가
        들어 있는 것만 남긴다. 작은 모델은 쓰지 않은 표현도 썼다고 답하는 경우가 많다."""
        targets = {t.lower(): t for t in self.lesson["targets"]}
        said = [f" {normalize(line)} " for line in lines]  # 앞뒤 공백: 단어 단위로만 일치 ("said like" ≠ "id like")
        out = []
        for t in used:
            t = targets.get(t.lower())
            parts = [f" {normalize(p)} " for p in t.split("...")] if t else []
            if t and any(all(p in line for p in parts if p.strip()) for line in said):
                out.append(t)
        return out

    def _save(self, **extra):
        out_dir = HERE / "sessions"
        out_dir.mkdir(parents=True, exist_ok=True)
        path = out_dir / f"{datetime.now():%Y%m%d_%H%M%S}_{self.lesson_id}.json"
        path.write_text(json.dumps({"lesson": self.lesson_id, "level": self.level,
                                    "feedback_mode": self.feedback_mode, "models": MODELS,
                                    "transcript": self.transcript, "feedback": self.feedback_log,
                                    **extra, "metrics": self.metrics}, ensure_ascii=False, indent=1),
                        encoding="utf-8")
        print(f"\n세션 기록 저장: {path}")


# ---------- 출력 ----------
def print_feedback(fb):
    if not fb:
        return
    print("\n  [피드백]")
    if fb["is_natural"] and not fb["corrections"]:
        print(f"    잘했어요! {fb['praise_ko']}")
    else:
        for c in fb["corrections"]:
            print(f"    - \"{c['original']}\" -> \"{c['corrected']}\" ({TYPE_KO.get(c['type'], c['type'])}) "
                  f"{c['explanation_ko']}")
        print(f"    더 자연스럽게: {fb['natural_version']}")
        if fb["praise_ko"]:
            print(f"    좋았던 점: {fb['praise_ko']}")
    if fb["target_expressions_used"]:
        print(f"    목표 표현 사용: {', '.join(fb['target_expressions_used'])}")


def print_review(rv):
    if not rv:
        return
    print("\n" + "=" * 60 + "\n발화별 교정\n" + "=" * 60)
    if not rv["utterance_reviews"]:
        print("고칠 곳 없이 잘 말했어요!")
    for r in rv["utterance_reviews"]:
        print(f"\n  L{r['turn']} \"{r['utterance']}\"")
        for c in r["corrections"]:
            print(f"    - \"{c['original']}\" -> \"{c['corrected']}\" ({TYPE_KO.get(c['type'], c['type'])}) "
                  f"{c['explanation_ko']}")
        print(f"    더 자연스럽게: {r['natural_version']}")


def print_suggestions(sg):
    if not sg:
        return
    print(f"\n  [이렇게 말해 보세요] {sg['hint_ko']}")
    for i, s in enumerate(sg["suggestions"], 1):
        tag = f"  <목표 표현: {s['uses_target']}>" if s["uses_target"] else ""
        print(f"    {i}) {LEVEL_KO.get(s['level'], s['level'])}  {s['text']}  ({s['ko']}){tag}")


def print_report(rep, targets, used):
    print("\n" + "=" * 60 + "\n세션 리포트\n" + "=" * 60)
    if not rep:
        print("리포트를 만들지 못했습니다.")
        return
    print(rep["summary_ko"])
    print("\n목표 표현:")
    for t in targets:
        print(f"  [{'O' if t in used else ' '}] {t}")
    if rep["recurring_mistakes"]:
        print("\n반복된 실수:")
        for m in rep["recurring_mistakes"]:
            print(f"  - {m['pattern_ko']}  예: {', '.join(m['examples'])}\n    팁: {m['tip_ko']}")
    print("\n복습할 표현:")
    for e in rep["review_expressions"]:
        print(f"  - {e['text']}  ({e['ko']})")
    print(f"\n다음 단계: {rep['next_step_ko']}")


async def main():
    ap = argparse.ArgumentParser(description="영어 스피킹 AI 튜터 프로토타입")
    ap.add_argument("--lesson", choices=LESSONS, default="cafe")
    ap.add_argument("--level", help="CEFR 수준 (A1~C1). 생략하면 레슨 기본값")
    ap.add_argument("--feedback", choices=["end", "turn"], default="end",
                    help="end: 대화 중엔 교정 없이 종료 후 한 번에 리뷰 (기본), turn: 매 턴 피드백 + 종료 리포트")
    ap.add_argument("--replay", metavar="SESSION_JSON",
                    help="저장된 세션 파일의 대화로 종료 리뷰만 다시 실행 (대화 없이 리뷰 품질 확인용)")
    args = ap.parse_args()

    load_env()
    client = make_client()
    try:  # 모델 서버가 떠 있고 필요한 모델이 받아져 있는지 먼저 확인
        r = await client.get("/models")
        r.raise_for_status()
        installed = {m["id"] for m in r.json()["data"]}
    except httpx.HTTPError as e:
        sys.exit(f"모델 서버({base_url()})에 연결할 수 없습니다. Ollama가 실행 중인지 확인하세요. ({e})")
    missing = sorted(set(MODELS.values()) - installed)
    if missing:
        sys.exit("필요한 모델이 없습니다. 다음 명령으로 받으세요:\n"
                 + "\n".join(f"  ollama pull {m}" for m in missing))

    if args.replay:
        saved = json.loads(Path(args.replay).read_text(encoding="utf-8"))
        session = TutorSession(client, saved["lesson"], saved.get("level"), "end")
        session.transcript = [tuple(t) for t in saved["transcript"]]
        print(f"[{session.lesson['title_ko']}] {args.replay}의 대화로 리뷰만 실행합니다.")
        first_call = session.review()
    else:
        session = TutorSession(client, args.lesson, args.level, args.feedback)
        print(f"[{session.lesson['title_ko']}] 수준 {session.level} | 목표 표현: {', '.join(session.lesson['targets'])}")
        print(f"모델: {', '.join(f'{k}={v}' for k, v in MODELS.items())}")
        end_help = "/end: 교정 리뷰 후 종료" if args.feedback == "end" else "/end: 리포트 후 종료"
        print(f"영어로 답하세요 (한국어를 섞어도 됩니다). 1~3: 추천 문장 말하기, {end_help}, /quit: 바로 종료")
        first_call = session.start()
    try:
        await first_call
    except httpx.HTTPError as e:
        sys.exit(f"\n모델 서버 오류: {e.__class__.__name__}: {e}")
    if args.replay:
        return
    while True:
        try:
            line = (await asyncio.to_thread(input, "\nYou: ")).strip()
        except (EOFError, KeyboardInterrupt):
            break
        if not line:
            continue
        if line == "/quit":
            break
        if line in {"1", "2", "3"} and len(session.suggestions) >= int(line):
            line = session.suggestions[int(line) - 1]["text"]
            print(f"You (추천 선택): {line}")
        try:
            if line == "/end":
                await (session.review() if session.feedback_mode == "end" else session.report())
                break
            await session.learner_turn(line)
        except httpx.HTTPError as e:
            print(f"\n(모델 서버 오류: {e.__class__.__name__}: {e})")


if __name__ == "__main__":
    for stream in (sys.stdout, sys.stderr):  # 오류 메시지(sys.exit)는 stderr로 나간다
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")
    asyncio.run(main())
