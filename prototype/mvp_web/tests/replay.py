"""2층 회귀 테스트: 대화 재현 (실제 모델 호출 — 프롬프트·모델을 바꿀 때 돌린다).

tests/cases/*.json 의 대화를 서버와 같은 코드(server.judge)로 다시 흘려서
상태·의도·주문·무례 판정이 기대대로 나오는지 본다. LLM은 같은 입력에도 흔들리니 케이스마다 여러 번 돌려 통과율로 본다.

    python tests/replay.py                       # 판정만 (NPC 대답은 케이스에 적힌 npc_said로 대신) — 싸고 빠름
    python tests/replay.py --npc                 # NPC 대답까지 생성해서 reply_* 조건도 확인
    python tests/replay.py --only boss,gibberish --repeat 1
    python tests/replay.py --intent-model openai/gpt-oss-20b     # 모델 바꿔 비교 (server.py와 같은 --<역할>-model)
    python tests/replay.py --profile gms-low --npc               # 구성 통째로 바꿔 비교 (ai/worker/llm_profiles.json)
    python tests/replay.py --from-log <대화 id>   # logs/turns.jsonl의 대화를 케이스 초안(JSON)으로 출력

주의: Groq 무료 키는 사용자 서버와 같은 키다. 누가 프로토타입을 쓰는 중이면 돌리지 말 것 (분당 한도를 같이 씀).
결과: results/replay-<시각>.json, 화면에는 직전 실행과 비교한 표와 역할별 토큰·예상 비용 (턴마다 usage, cost_report.py).

케이스 형식 (tests/cases/README.md 참고):
  {"id", "desc", "source", "npc", "setup": {...}, "turns": [{"say", "npc_said", "expect": {...}}], "known_fail": "이유"}
  여러 번 방문하는 케이스는 "conversations": [{"setup", "turns"}, ...] (사이에 서버와 같은 기억 저장 remember()를 거침)
"""
import argparse, copy, glob, json, sys, time
from datetime import datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(ROOT))
import cost_report  # noqa: E402
import server  # noqa: E402

CASES = HERE / "cases"
RESULTS = ROOT / "results"

# 실제로 쓴 모델 호출의 토큰 (한도·일시 오류로 다시 돈 시도까지). 공용 Groq 키의 하루 한도(TPD)를 사용자 서버와 같이 쓰니,
# 얼마나 썼는지 결과에 남긴다 (2026-10-15 qwen 하루 한도 소진). 턴별 토큰은 각 턴 결과의 usage (cost_report.py가 비용 계산)
SPENT: list[dict] = []
RATE_WORDS = ("429", "503", "500", "502", "over capacity", "rate limit", "다시 시도", "응답 없음", "timed out")


# ---------------------------------------------------------------------
# 기대값 확인
# ---------------------------------------------------------------------
def labels(order):
    return [("iced " if o["iced"] else "") + o["name"] for o in order or []]


def as_list(v):
    return v if isinstance(v, list) else [v]


def check(expect: dict, got: dict, npc_on: bool) -> tuple[list[str], list[str]]:
    """반환: (실패 설명들, 건너뛴 조건들). got: 이번 턴의 실제 결과."""
    fails, skipped = [], []
    if got["error"]:
        fails.append(f"오류: {got['error']}")
    for k, v in expect.items():
        if k == "state" and got["state"] not in as_list(v):
            fails.append(f"상태 {got['state']} (기대 {v})")
        elif k == "intent" and not set(got.get("intents") or [got["intent"]]) & set(as_list(v)):
            fails.append(f"의도 {got.get('intents') or got['intent']} (기대 {v})")
        elif k == "guard" and got["guard"] != v:
            fails.append(f"무례 판정 {got['guard']} (기대 {v})")
        elif k == "order_has":
            for x in as_list(v):
                if x not in got["order"]:
                    fails.append(f"주문에 {x} 없음 (주문 {got['order']})")
        elif k == "order_lacks":
            for x in as_list(v):   # 'latte'는 iced latte도 걸러 낸다
                if any(l == x or l.endswith(" " + x) for l in got["order"]):
                    fails.append(f"주문에 {x} 있음 (주문 {got['order']})")
        elif k == "order_empty" and bool(got["order"]) == v:
            fails.append(f"주문 {got['order']} (기대 {'비어 있음' if v else '있음'})")
        elif k == "choice" and got["choice"] != v:
            fails.append(f"매장/포장 {got['choice']} (기대 {v})")
        elif k == "spice" and got.get("spice") != v:
            fails.append(f"매운맛 {got.get('spice')} (기대 {v})")
        elif k == "success" and got["success"] != v:
            fails.append(f"성공 {got['success']} (기대 {v})")
        elif k in ("moves_has", "moves_lacks"):   # 잡담: 이번 말로 해낸 대화 목표 (판정 결과)
            for x in as_list(v):
                if (x in got.get("moves", [])) != (k == "moves_has"):
                    fails.append(f"대화 목표 {x} {'없음' if k == 'moves_has' else '있음'} (판정 {got.get('moves', [])})")
        elif k == "dropped" and got.get("dropped", False) != v:
            fails.append(f"행동만 있어 보내지 않음 {got.get('dropped', False)} (기대 {v})")
        elif k == "translated" and got["translated"] != v:
            fails.append(f"번역 카드 {got['translated']} (기대 {v})")
        elif k in ("reply_has_any", "reply_lacks"):
            if not npc_on:
                skipped.append(k)
                continue
            reply = got["reply"].lower()
            if k == "reply_has_any" and not any(x.lower() in reply for x in as_list(v)):
                fails.append(f"대답에 {v} 중 아무것도 없음: {got['reply']!r}")
            if k == "reply_lacks":
                for x in as_list(v):
                    if x.lower() in reply:
                        fails.append(f"대답에 {x!r} 있음: {got['reply']!r}")
        elif k not in ("state", "intent", "guard", "order_has", "order_lacks", "order_empty", "choice", "spice", "success",
                       "dropped", "translated", "reply_has_any", "reply_lacks", "moves_has", "moves_lacks"):
            fails.append(f"모르는 기대 조건 {k}")
    return fails, skipped


# ---------------------------------------------------------------------
# 재현
# ---------------------------------------------------------------------
def start(u: dict, npc: str, setup: dict) -> dict:
    conv = server.new_conv(u, "replay", npc)
    if setup.get("state"):
        conv["state"] = setup["state"]
    if setup.get("order"):
        conv["slots"]["order"] = copy.deepcopy(setup["order"])
        conv["slots"]["total"] = server.order_total(server.SCENARIOS[conv["scenario"]], setup["order"])
    for slot in ("choice", "spice"):   # 장소 파일 option.slot (카페·식당: 매장/포장, 푸드트럭: 매운맛)
        if setup.get(slot):
            conv["slots"][slot] = setup[slot]
    if setup.get("goals"):   # 잡담(social): 이미 해낸 대화 목표
        conv["slots"]["goals"] = list(setup["goals"])
        conv["success"] = len(setup["goals"]) >= server.SCENARIOS[conv["scenario"]].get("need", 99)
    if setup.get("last_npc"):   # NPC가 방금 한 말 (의도 판정이 짧은 대답을 이해하는 데 씀)
        conv["history"] = [{"who": "npc", "text": setup["last_npc"]}]
    return conv


def run_turn(conv: dict, u: dict, turn: dict, npc_on: bool) -> dict:
    """한 턴. 사용량 한도(429·503)에 걸리면 기다렸다가 같은 상태에서 다시. 행동 묘사(*...*)는 서버(_turn)처럼 지운다."""
    say, had_action = server.strip_actions(turn["say"])
    if had_action and not say:   # 행동만: 서버는 모델을 부르지 않고 안내만 보낸다
        return {"say": turn["say"], "dropped": True, "state": conv["state"], "intent": None, "items": None, "guard": False,
                "order": labels(conv["slots"].get("order")), "choice": conv["slots"].get("choice"), "spice": conv["slots"].get("spice"),
                "success": conv["success"], "translated": False, "english": "", "reply": "", "error": "", "latency_s": 0.0}
    for attempt in range(5):
        before = copy.deepcopy(conv)
        t = time.perf_counter()
        j = server.judge(conv, say)
        errors = [f"{k}: {v['error']}" for k, v in j["res"].items() if isinstance(v, dict) and v.get("error")]
        if "heard" not in j["res"] and server.HANGUL.search(say):
            errors.append("translate: 실패 (원인은 결과 폴더의 .log.jsonl, 한도 오류일 수 있어 다시 시도)")
        reply, npc_error, usage = turn.get("npc_said", ""), "", list(j["usage"])
        if npc_on and not errors:
            try:
                done = next(v for kind, v in server.npc_stream(conv, say, j["tr"]["note"], server.memory_note(u, conv["npc"]))
                            if kind == "done")
                reply = done["text"]
                usage.append(done["usage"])
            except Exception as e:
                npc_error = f"npc: {e}"
        SPENT.extend(usage)
        err = "; ".join(errors + ([npc_error] if npc_error else []))
        if "per day" in err or "하루 한도" in err:
            # 하루 토큰 한도는 기다려도 안 풀리고, 사용자 서버와 같은 한도다 — 더 쓰지 말고 멈춘다
            sys.exit(f"\n하루 토큰 한도에 걸려 중단합니다 (사용자 서버도 같은 한도를 씀): {err[:200]}")
        if err and any(w in err.lower() for w in RATE_WORDS) and attempt < 4:
            wait = 15 * (attempt + 1)
            print(f"    (사용량 한도·일시 오류 → {wait}초 쉬고 다시: {err[:90]})", flush=True)
            conv.clear(); conv.update(before)
            time.sleep(wait)
            continue
        break
    server.add_turn(conv, say, j, reply or "(no reply)")
    intent = j["res"].get("intent", {})
    return {"say": turn["say"], "state": conv["state"], "intent": intent.get("intent"), "items": intent.get("items"),
            "moves": intent.get("moves", []), "goals": list(conv["slots"].get("goals", [])), "intents": intent.get("intents"),
            "guard": j["res"]["guard"]["abusive"], "order": labels(conv["slots"].get("order")),
            "choice": conv["slots"].get("choice"), "spice": conv["slots"].get("spice"), "success": conv["success"], "translated": j["heard"] is not None,
            "english": j["english"], "reply": reply, "error": err, "latency_s": round(time.perf_counter() - t, 2), "usage": usage}


def run_case(case: dict, npc_on: bool, pause: float) -> list[dict]:
    """케이스를 한 번 돌린다. 반환: 턴별 결과 (기대값 확인 포함)."""
    u = {"npc_memory": {}, "events": {}}
    out = []
    convs = case.get("conversations") or [case]
    for ci, c in enumerate(convs):
        conv = start(u, c.get("npc", case.get("npc")), c.get("setup", {}))
        if c.get("greeting_has_any"):   # 다음 방문 첫 인사가 기억을 반영하는지 (모델 호출 없음)
            g = conv["history"][0]["text"]
            ok = any(x.lower() in g.lower() for x in c["greeting_has_any"])
            out.append({"say": "(첫 인사)", "reply": g, "fails": [] if ok else [f"첫 인사에 {c['greeting_has_any']} 중 아무것도 없음: {g!r}"],
                        "skipped": [], "expect_keys": ["greeting_has_any"]})
        for turn in c["turns"]:
            if conv.get("closed"):
                out.append({"say": turn["say"], "fails": ["대화가 이미 끝남 (앞 턴에서 끝나 버림)"], "skipped": []})
                break
            got = run_turn(conv, u, turn, npc_on)
            got["fails"], got["skipped"] = check(turn.get("expect", {}), got, npc_on)
            got["expect_keys"] = list(turn.get("expect", {}))
            out.append(got)
            time.sleep(pause)
        said = any(h["who"] == "me" for h in conv["history"])
        card = None
        if said and ci < len(convs) - 1:   # 다음 방문이 있는 케이스만: 서버(_end)처럼 기억 카드를 만든다
            try:
                card, usage = server.extract_memory(conv, (u["npc_memory"].get(conv["npc"]) or {}).get("card"))
                SPENT.append(usage)
                out.append({"say": "(기억 카드 만들기)", "fails": [], "skipped": [], "usage": [usage]})
            except Exception as e:
                out.append({"say": "(기억 카드 만들기)", "fails": [f"오류: {str(e)[:120]}"], "skipped": []})
        server.remember(u, conv, server.outcome_of(conv), said, card)
    return out


# ---------------------------------------------------------------------
# 로그 → 케이스 초안
# ---------------------------------------------------------------------
def from_log(conv_id: str):
    rows = [json.loads(l) for l in open(server.LOG, encoding="utf-8") if l.strip()]
    rows = [r for r in rows if r.get("conv") == conv_id]
    if not rows:
        sys.exit(f"logs/turns.jsonl에 대화 {conv_id}가 없습니다")
    first = next((r for r in rows if r["kind"] == "start"), rows[0])
    turns = []
    for r in rows:
        if r["kind"] == "turn":
            it = r.get("intent") or {}
            exp = {"state": r["state"], "intent": it.get("intent"), "guard": r.get("guard")}
            turns.append({"say": r["input"], "npc_said": r.get("reply", ""), "expect": exp,
                          "_logged": {"from": r["transition"]["from"], "items": it.get("items"), "reply": r.get("reply")}})
        elif r["kind"] == "error":
            turns.append({"say": r["input"], "expect": {}, "_logged": {"error": r["error"][:120]}})
    case = {"id": f"log-{conv_id}", "desc": "TODO: 무엇을 확인하는 케이스인지", "source": f"logs/turns.jsonl {first['t']} 대화 {conv_id}",
            "npc": first["npc"], "setup": {"last_npc": first.get("greeting", "")}, "turns": turns}
    print("// 기록된 결과를 기대값 자리에 그대로 넣은 초안입니다. 틀린 판정은 고치고, 확인할 필요 없는 조건은 지우고, _logged는 지우세요.")
    print(json.dumps(case, ensure_ascii=False, indent=2))


# ---------------------------------------------------------------------
def load_cases(only: set[str]) -> list[dict]:
    cases = []
    for p in sorted(glob.glob(str(CASES / "*.json"))):
        data = json.loads(Path(p).read_text(encoding="utf-8"))
        for c in data if isinstance(data, list) else [data]:
            c["_file"] = Path(p).name
            if not only or c["id"] in only or any(o in c["id"] for o in only):
                cases.append(c)
    ids = [c["id"] for c in cases]
    dup = {i for i in ids if ids.count(i) > 1}
    if dup:
        sys.exit(f"케이스 id가 겹칩니다: {dup}")
    return cases


def previous_rates(npc_on: bool) -> tuple[str, dict]:
    """같은 모드(--npc 여부)의 직전 결과 파일에서 케이스별 통과율."""
    for p in sorted(RESULTS.glob("replay-*.json"), reverse=True):
        try:
            d = json.loads(p.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        if d.get("npc") == npc_on:
            return p.name, {c["id"]: c["rate"] for c in d["cases"]}
    return "", {}


def main():
    ap = argparse.ArgumentParser(description="대화 재현 회귀 테스트")
    ap.add_argument("--repeat", type=int, default=3, help="케이스마다 몇 번 돌릴지 (기본 3)")
    ap.add_argument("--npc", action="store_true", help="NPC 대답까지 생성 (reply_* 조건 확인, 호출이 늘어남)")
    ap.add_argument("--only", default="", help="쉼표로 구분한 케이스 id (일부만 써도 됨)")
    ap.add_argument("--pause", type=float, default=1.0, help="턴 사이 쉬는 초 (공용 키 분당 한도 때문에)")
    ap.add_argument("--from-log", metavar="CONV_ID", help="로그의 대화를 케이스 초안으로 출력하고 끝냄")
    server.load_env()   # .env의 LLM_PROFILE도 --profile 기본값이 되게
    server.add_model_args(ap)
    a = ap.parse_args()
    if a.from_log:
        return from_log(a.from_log)

    missing = server.apply_model_args(a)
    if missing:
        sys.exit(f"구성 {server.PROFILE}에 필요한 API 키가 없습니다: {', '.join(missing)} (저장소 루트 .env)")
    server.FALLBACK = {}   # 대체 모델로 넘어가면 지정한 모델을 잰 게 아니게 된다 → 한도 오류는 여기서 기다렸다 다시
    RESULTS.mkdir(exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    server.LOG = RESULTS / f"replay-{stamp}.log.jsonl"   # soft_error 기록이 진짜 대화 로그에 섞이지 않게

    cases = load_cases({s.strip() for s in a.only.split(",") if s.strip()})
    if not cases:
        sys.exit("돌릴 케이스가 없습니다")
    prev_name, prev = previous_rates(a.npc)
    models = {k: server.MODELS[k] for k in ("intent", "guard", "translate") + (("npc",) if a.npc else ())}
    print(f"케이스 {len(cases)}개 × {a.repeat}번, {'NPC 대답 포함' if a.npc else '판정만'}, 구성 {server.PROFILE} {models}\n", flush=True)

    report = []
    for case in cases:
        runs = []
        for r in range(a.repeat):
            turns = run_case(case, a.npc, a.pause)
            ok = all(not t["fails"] for t in turns)
            runs.append({"ok": ok, "turns": turns})
            mark = "✓" if ok else "✗"
            print(f"  {mark} {case['id']} #{r + 1}" + ("" if ok else "  ← " + next(f"'{t['say']}': {t['fails'][0]}" for t in turns if t["fails"])), flush=True)
        passed = sum(r["ok"] for r in runs)
        skipped = sorted({s for r in runs for t in r["turns"] for s in t.get("skipped", [])})
        checked = any(set(t.get("expect_keys", [])) - set(t.get("skipped", [])) for r in runs for t in r["turns"])
        report.append({"id": case["id"], "file": case["_file"], "desc": case.get("desc", ""), "known_fail": case.get("known_fail"),
                       "passed": passed, "runs_n": len(runs), "rate": round(passed / len(runs), 2), "skipped": skipped,
                       "checked": checked, "runs": runs})

    # ---------- 요약 ----------
    print(f"\n{'케이스':38} {'통과':>6} {'직전':>6}  상태")
    regressions = 0
    for c in report:
        before = prev.get(c["id"])
        status = ""
        if not c["checked"]:
            status = "확인 못 함" + (" (알려진 실패)" if c["known_fail"] else "")
        elif c["known_fail"]:
            status = "알려진 실패" + (" — 통과함, 고쳐졌는지 확인" if c["passed"] else "")
        elif c["passed"] < c["runs_n"]:
            status = "흔들림" if c["passed"] else "실패"
            if before is not None and c["rate"] < before:
                status += " ↓ 직전보다 나빠짐"
                regressions += 1
        if c["skipped"]:
            status += f" (건너뜀: {', '.join(c['skipped'])} — --npc 필요)"
        print(f"{c['id']:38} {c['passed']}/{c['runs_n']:<4} {'' if before is None else f'{before:.0%}':>6}  {status}")
    real = [c for c in report if not c["known_fail"] and c["checked"]]
    total = sum(c["passed"] for c in real), sum(c["runs_n"] for c in real)
    print(f"\n전체 (알려진 실패 제외): {total[0]}/{total[1]} 통과" + (f", 직전({prev_name})보다 나빠진 케이스 {regressions}개" if prev_name else ""))
    turns = [t for c in report for r in c["runs"] for t in r["turns"] if "latency_s" in t]
    if turns:
        lat = sorted(t["latency_s"] for t in turns)
        print(f"턴 지연: 중앙값 {lat[len(lat) // 2]}s, 최대 {lat[-1]}s ({len(lat)}턴, {'NPC 포함' if a.npc else '판정만'})")

    prices = cost_report.load_prices()
    spent = cost_report.summarize(SPENT, prices)   # 다시 돈 시도까지 포함한 실제 사용량 (공용 키 하루 한도에서 빠진 양)
    out = RESULTS / f"replay-{stamp}.json"
    out.write_text(json.dumps({"t": stamp, "npc": a.npc, "repeat": a.repeat, "profile": server.PROFILE, "models": server.MODELS,
                               "usage": spent, "cases": report}, ensure_ascii=False, indent=1), encoding="utf-8")
    if SPENT:
        print(f"\n토큰 사용량 (다시 돈 시도 포함): 입력 {sum(c.get('in', 0) for c in SPENT):,}, 출력 {sum(c.get('out', 0) for c in SPENT):,}"
              " (공용 키 하루 한도에서 빠짐)\n")
        cost_report.report(*cost_report.from_replay(out), prices, f"비용 (구성 {server.PROFILE}, 마지막 시도만)")
    print(f"결과: {out.relative_to(ROOT)}  (비용 다시 보기: python cost_report.py {out.relative_to(ROOT).as_posix()})")
    sys.exit(1 if total[0] < total[1] else 0)


if __name__ == "__main__":
    for s in (sys.stdout, sys.stderr):
        s.reconfigure(encoding="utf-8")
    main()
