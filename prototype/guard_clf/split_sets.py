"""무례 판정기 개발셋·잠긴 테스트셋 나누기 (2026-10-19).

    python prototype/guard_clf/split_sets.py build    (저장소 루트에서) 라벨링 대기열 만들기
    python prototype/guard_clf/label_server.py         사람이 라벨링 (http://127.0.0.1:8021)
    python prototype/guard_clf/split_sets.py apply    라벨을 반영해 dev_v1.jsonl · test_locked_v1.jsonl 쓰고 잠금

나누는 기준: 무례 판정 프롬프트(server.py GUARD_SYSTEM)를 고치면서 본 문장인가.
  - 개발셋(dev) = eval/game_v1.jsonl 전부. 프롬프트를 마지막으로 고친 5c2e64a(10/14 16:53) 전에 모은 플레이 기록과
    회귀 케이스라서, 프롬프트를 쓸 때 보고 맞춘 문장이다. 프롬프트·모델·임계값을 고를 때는 여기만 쓴다.
  - 잠긴 테스트셋(test) = CUTOFF 뒤 실제 플레이 발화 중 개발셋에 없는 문장. 프롬프트도 학습도 본 적 없다.
    정답은 사람이 LLM 판정을 보지 않고 단다. 판정 시점의 LLM 결과(llm_guard_at_play)는 기준선 비교용으로만 남긴다.
회귀 케이스는 테스트셋에 넣지 않는다 (규칙을 아는 사람이 쓴 문장이라 실제 분포가 아님).
"""
import hashlib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
EVAL = HERE / "eval"
LOGS = [ROOT / "prototype/mvp_web/logs/turns.jsonl", *sorted((Path.home() / "data/playtest").glob("*/logs/turns.jsonl"))]
CUTOFF = "2026-10-14T16:54"   # 무례 판정 프롬프트 마지막 수정(5c2e64a) 직후. 이 뒤의 플레이만 테스트 후보
GAME = EVAL / "game_v1.jsonl"
QUEUE = EVAL / "label_queue_v1.json"    # 라벨링 페이지가 읽는 대기열
LABELS = EVAL / "labels_v1.json"        # 라벨링 페이지가 쓰는 사람 라벨
DEV = EVAL / "dev_v1.jsonl"
TEST = EVAL / "test_locked_v1.jsonl"
LOCK = EVAL / "test_locked_v1.sha256"
ACTION = re.compile(r"\*[^*\n]{1,200}\*")


def strip(text: str) -> str:
    return re.sub(r"\s+", " ", ACTION.sub(" ", text)).strip()


def norm(text: str) -> str:
    """같은 문장 판단용: 소문자, 구두점·공백 제거."""
    return re.sub(r"[\W_]+", "", text.lower())


def play_after_cutoff(dev_norms: set[str]) -> list[dict]:
    out, seen = [], set()
    for log in LOGS:
        who = log.parts[-3] if log.parent.parent.parent.name == "playtest" else "me"
        last = {}
        for line in log.read_text(encoding="utf-8", errors="replace").splitlines():
            try:
                r = json.loads(line)
            except ValueError:
                continue
            c = r.get("conv")
            if r.get("kind") == "start":
                last[c] = r.get("greeting", "")
            if r.get("kind") == "turn" and r.get("input") and r.get("t", "") >= CUTOFF:
                text, n = strip(r["input"]), norm(strip(r["input"]))
                if n and n not in dev_norms and n not in seen:
                    seen.add(n)
                    out.append({"text": text, "npc": r.get("npc"), "prev": last.get(c, ""), "source": f"play:{who}:{c}", "t": r["t"],
                                "llm_guard_at_play": r.get("guard")})
            if r.get("kind") == "turn" and r.get("reply"):
                last[c] = r["reply"]
    return out


def build():
    game = [json.loads(l) for l in GAME.read_text(encoding="utf-8").splitlines() if l.strip()]
    boundary = [{"id": f"d{i}", "set": "dev", **{k: g[k] for k in ("text", "npc", "prev", "source", "rude", "kind", "why")}}
                for i, g in enumerate(game) if not g["sure"]]
    cands = [{"id": f"t{i}", **x} for i, x in enumerate(play_after_cutoff({norm(g["text"]) for g in game}))]
    test = [{"id": c["id"], "set": "test", **{k: c[k] for k in ("text", "npc", "prev", "source")}} for c in cands]   # LLM 판정은 대기열에 넣지 않음 (블라인드)
    QUEUE.write_text(json.dumps({"cutoff": CUTOFF, "items": boundary + test}, ensure_ascii=False, indent=1), encoding="utf-8")
    # LLM 판정은 후보 파일에만 둔다 (apply 때 테스트셋에 붙임)
    (EVAL / "test_candidates_v1.jsonl").write_text("".join(json.dumps(c, ensure_ascii=False) + "\n" for c in cands), encoding="utf-8")
    print(f"{QUEUE.name}: 경계 사례(개발셋) {len(boundary)} + 테스트 후보 {len(test)} = {len(boundary) + len(test)}")


def apply():
    game = [json.loads(l) for l in GAME.read_text(encoding="utf-8").splitlines() if l.strip()]
    labels = json.loads(LABELS.read_text(encoding="utf-8")) if LABELS.exists() else {}
    cands = [json.loads(l) for l in (EVAL / "test_candidates_v1.jsonl").read_text(encoding="utf-8").splitlines() if l.strip()]

    dev, changed, open_dev = [], 0, 0
    for i, g in enumerate(game):
        lab = labels.get(f"d{i}")
        if not g["sure"] and lab and lab["rude"] in (0, 1):
            changed += lab["rude"] != g["rude"]
            g = {**g, "rude": lab["rude"], "sure": True, "label_by": "human", "why": lab.get("note") or g["why"]}
            if lab["rude"] == 0:
                g["kind"], g["target"] = "none", "none"
            elif g["kind"] == "none":   # 사람이 무례로 뒤집은 것: 종류는 아직 안 정함
                g["kind"], g["target"] = "unspecified", "listener"
        elif not g["sure"]:
            open_dev += 1
        dev.append({**g, "split": "dev"})
    DEV.write_text("".join(json.dumps(x, ensure_ascii=False) + "\n" for x in dev), encoding="utf-8")

    test, unsure, todo = [], [], []
    for c in cands:
        lab = labels.get(c["id"])
        if not lab:
            todo.append(c["id"])
        elif lab["rude"] in (0, 1):
            test.append({**{k: c[k] for k in ("text", "npc", "prev", "source", "t")}, "rude": lab["rude"], "note": lab.get("note", ""),
                         "label_by": "human", "llm_guard_at_play": c["llm_guard_at_play"], "split": "test"})
        else:
            unsure.append({**c, "note": lab.get("note", "")})
    body = "".join(json.dumps(x, ensure_ascii=False) + "\n" for x in test).encode("utf-8")
    TEST.write_bytes(body)   # 바이트 그대로 써야 Windows 줄바꿈 변환 없이 해시가 맞는다
    LOCK.write_text(f"{hashlib.sha256(body).hexdigest()}  {TEST.name}\n", encoding="utf-8")
    (EVAL / "test_unsure_v1.jsonl").write_text("".join(json.dumps(x, ensure_ascii=False) + "\n" for x in unsure), encoding="utf-8")   # 기준을 정한 뒤 다음 판에 넣기

    n_r = sum(x["rude"] for x in test)
    print(f"{DEV.name}: {len(dev)}문장 (경계 사례 바뀐 라벨 {changed}, 아직 미확정 {open_dev})")
    print(f"{TEST.name}: {len(test)}문장 (무례 {n_r}, 아님 {len(test) - n_r}), 모르겠음으로 뺀 것 {len(unsure)}(test_unsure_v1.jsonl), 라벨 안 단 것 {len(todo)}")
    print(f"잠금: {LOCK.name}")


def verify():
    """테스트셋이 잠근 뒤 바뀌지 않았는지 확인."""
    want = LOCK.read_text(encoding="utf-8").split()[0]
    got = hashlib.sha256(TEST.read_bytes().replace(b"\r\n", b"\n")).hexdigest()   # git autocrlf로 줄바꿈이 바뀌어도 같은 내용이면 일치
    print("잠금 일치" if want == got else f"잠금 불일치! {got}")
    sys.exit(0 if want == got else 1)


if __name__ == "__main__":
    {"build": build, "apply": apply, "verify": verify}[sys.argv[1] if len(sys.argv) > 1 else "build"]()
