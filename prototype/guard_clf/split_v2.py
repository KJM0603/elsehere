"""무례 판정 v2 데이터 나누기 — 사람 단위 (2026-10-20, docs/ai-plan/README.md 5·6절).

    python prototype/guard_clf/split_v2.py people                         모인 사람·대화·문장 수 (문장은 찍지 않음)
    python prototype/guard_clf/split_v2.py assign --final eunji minsu     평가용(final) 사람을 정하고 잠금 — 라벨링 전에 (10/26)
    python prototype/guard_clf/split_v2.py queue dev                      개발용 라벨링 대기열 (게임 당시 LLM 판정은 숨김)
    $env:GUARD_QUEUE="eval/label_queue_v2_dev.json"; $env:GUARD_LABELS="eval/labels_v2_dev.json"; python prototype/guard_clf/label_server.py
    python prototype/guard_clf/split_v2.py queue dev --second             '모르겠음'만 두 번째 사람용 대기열 (labels_v2_dev_second.json)
    python prototype/guard_clf/split_v2.py apply dev                      라벨 → eval/dev_v2.jsonl
    (final도 같은 순서. final은 apply 때 해시로 잠그고 verify로 확인)

규칙
- 사람 = ~/data/playtest/<이름>-<YYYYMMDD>-<HHMM>/ 폴더의 <이름>. 같은 사람의 여러 zip(다른 날·다른 마이크)은 같은 쪽.
  사용자 본인 기록(prototype/mvp_web/logs)은 'me'로 늘 개발용.
- assign 뒤에 새로 온 사람은 assign을 다시 해야 들어간다 (이미 정한 사람은 바꾸지 않음).
- 문장 ID는 정규화한 문장의 해시(d-… / f-…): 대기열을 다시 만들어도 같은 문장은 같은 ID라 이미 단 라벨이 그대로 이어진다.
- 해시 잠금은 평가용 사람의 기록만. 개발용 본인 기록은 계속 늘어나며, 늘어난 문장은 다음 queue부터 대기열에 들어간다.
- 10/14 안내로 받은 zip(폴더 날짜 20261014)은 "평가에만 쓴다"는 약속 → eval_only. 개발 쪽이어도 학습(train)에는 안 쓰고 보정(calib)에만.
- 개발 쪽은 대화 단위로 train 70% / calib 30% (임계값·보정은 학습에 쓰지 않은 calib에서).
- 같은 문장(정규화 기준)은 한 번만. 개발 쪽·예전 셋(dev_v1_1, test_locked_v1_1)에 있는 문장은 final 대기열에서 뺀다.
- 대기열에는 학습자 문장·앞 NPC 대사만. 게임 당시 판정(guard, guard_raw)은 at_play_v2_<쪽>.jsonl에 따로 둬 기준선으로만 쓴다.
- 팀원 기록은 외부 LLM(Claude 포함)에 넣지 않는다 (수집 계약 5절): 이 스크립트는 문장을 화면에 찍지 않는다.
  만든 파일은 .gitignore로 Git에서 뺀다.
"""
import argparse
import hashlib
import json
import os
import re
import sys
from collections import Counter
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
EVAL = Path(os.environ.get("GUARD_V2_DIR") or HERE / "eval")                     # 시험할 때 다른 폴더로
PLAYTEST = Path(os.environ.get("GUARD_PLAYTEST") or Path.home() / "data/playtest")
MY_LOG = Path(os.environ.get("GUARD_MY_LOG") or ROOT / "prototype/mvp_web/logs/turns.jsonl")
OLD_SETS = [HERE / "eval/dev_v1_1.jsonl", HERE / "eval/test_locked_v1_1.jsonl"]
SPLIT = EVAL / "split_v2.json"
FOLDER = re.compile(r"(.+)-(\d{8})-(\d{4})$")
ACTION = re.compile(r"\*[^*\n]{1,200}\*")
EVAL_ONLY_DATES = {"20261014"}
CALIB_SHARE = 0.3


def strip(text: str) -> str:
    return re.sub(r"\s+", " ", ACTION.sub(" ", text)).strip()


def norm(text: str) -> str:
    return re.sub(r"[\W_]+", "", text.lower())


def sha(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def sources() -> list[dict]:
    """[{person, folder, date, log}] — 사용자 본인 + 팀원 zip 폴더."""
    out = [{"person": "me", "folder": "mvp_web/logs", "date": None, "log": MY_LOG}] if MY_LOG.exists() else []
    for d in sorted(PLAYTEST.glob("*/")):
        m = FOLDER.match(d.name)
        log = d / "logs/turns.jsonl"
        if m and log.exists():
            out.append({"person": m.group(1), "folder": d.name, "date": m.group(2), "log": log})
    return out


def utterances(src: dict) -> list[dict]:
    """학습자 문장 + 바로 앞 NPC 대사. 행동 묘사만 있는 줄은 뺀다."""
    out, last = [], {}
    for line in src["log"].read_text(encoding="utf-8", errors="replace").splitlines():
        try:
            r = json.loads(line)
        except ValueError:
            continue
        c = r.get("conv")
        if r.get("kind") == "start":
            last[c] = r.get("greeting", "")
        if r.get("kind") == "turn" and r.get("input"):
            text = strip(r["input"])
            if norm(text):
                out.append({"text": text, "npc": r.get("npc"), "prev": last.get(c, ""), "conv": f"{src['folder']}:{c}",
                            "person": src["person"], "play_mode": r.get("play_mode"), "t": r.get("t"),
                            "eval_only": src["date"] in EVAL_ONLY_DATES,
                            "at_play": {"guard": r.get("guard"), "guard_error": r.get("guard_error"), "guard_raw": r.get("guard_raw"),
                                        "profile": r.get("profile")}})
        if r.get("kind") == "turn" and r.get("reply"):
            last[c] = r["reply"]
    return out


def load_split() -> dict:
    if not SPLIT.exists():
        sys.exit("아직 나누지 않았습니다. 먼저 assign으로 평가용 사람을 정하세요.")
    return json.loads(SPLIT.read_text(encoding="utf-8"))


def old_norms() -> set[str]:
    return {norm(json.loads(l)["text"]) for p in OLD_SETS if p.exists() for l in p.read_text(encoding="utf-8").splitlines() if l.strip()}


def side_items(side: str, split: dict) -> list[dict]:
    people = set(split[side])
    srcs = [s for s in sources() if s["person"] in people and s["folder"] in split["files"]]
    seen = set(old_norms())
    if side == "final":   # 개발 쪽 문장은 평가에서 뺀다
        seen |= {norm(u["text"]) for s in sources() if s["person"] in split["dev"] for u in utterances(s)}
    items = []
    for s in srcs:
        for u in utterances(s):
            n = norm(u["text"])
            if n in seen:
                continue
            seen.add(n)
            items.append(u)
    for u in items:
        # 문장 기준 ID: 본인 기록이 늘거나 사람이 추가돼 대기열을 다시 만들어도 같은 문장은 같은 ID (라벨이 ID로 이어지므로)
        u["id"] = f"{side[0]}-{hashlib.sha256(norm(u['text']).encode('utf-8')).hexdigest()[:12]}"
        if side == "dev":   # 대화 단위로 train/calib (같은 대화가 양쪽에 걸치지 않게)
            h = int(hashlib.sha256(u["conv"].encode()).hexdigest(), 16) % 1000 / 1000
            u["part"] = "calib" if u["eval_only"] or h < CALIB_SHARE else "train"
    return items


def cmd_people(_):
    split = json.loads(SPLIT.read_text(encoding="utf-8")) if SPLIT.exists() else {"dev": [], "final": []}
    rows = Counter()
    for s in sources():
        us = utterances(s)
        side = "dev" if s["person"] == "me" or s["person"] in split["dev"] else "final" if s["person"] in split["final"] else "미정"
        print(f"{s['person']:16} {s['folder']:34} {side:5} 대화 {len({u['conv'] for u in us}):3}  문장 {len(us):4}  "
              f"진상판 {sum(u['play_mode'] == 'troll' for u in us):4}  게임 판정 무례 {sum(bool(u['at_play']['guard']) for u in us):3}"
              + ("  (평가 전용 약속)" if s["date"] in EVAL_ONLY_DATES else ""))
        rows[s["person"]] += len(us)
    print(f"사람 {len(rows)}명 (본인 포함), 문장 {sum(rows.values())}")


def cmd_assign(a):
    old = json.loads(SPLIT.read_text(encoding="utf-8")) if SPLIT.exists() else {"dev": ["me"], "final": [], "files": {}}
    final = set(old["final"]) | set(a.final or [])
    moved = set(old["dev"]) & set(a.final or [])   # 개발용으로 정해진 사람을 평가용으로 (평가용 → 개발용은 --final에서 빼도 남음)
    if moved and not a.force:
        sys.exit(f"이미 정한 사람을 옮기려 합니다: {sorted(moved)} (라벨링 뒤에 옮기면 평가가 오염됨, 꼭 필요하면 --force)")
    if "me" in final:
        sys.exit("사용자 본인(me)은 개발용입니다")
    people = {s["person"] for s in sources()}
    unknown = set(a.final or []) - people
    if unknown:
        sys.exit(f"폴더에 없는 사람: {sorted(unknown)} (있는 사람: {sorted(people)})")
    dev = sorted(people - final)
    files = {s["folder"]: sha(s["log"]) for s in sources()}
    # 잠금은 평가용 사람의 기록만: 개발용 본인 기록(mvp_web/logs)은 플레이할 때마다 늘어나므로 해시가 바뀌는 게 정상
    final_folders = {s["folder"] for s in sources() if s["person"] in final}
    changed = [f for f, h in old["files"].items() if f in files and files[f] != h and f in final_folders]
    if changed:
        sys.exit(f"잠근 뒤 기록이 바뀐 폴더: {changed}")
    split = {"assigned_at": old.get("assigned_at") or datetime.now().isoformat(timespec="seconds"), "updated_at": datetime.now().isoformat(timespec="seconds"),
             "dev": dev, "final": sorted(final), "files": files}
    EVAL.mkdir(parents=True, exist_ok=True)
    SPLIT.write_text(json.dumps(split, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"개발 {dev} / 평가 {sorted(final)}  (폴더 {len(files)}개 해시 저장: {SPLIT.name})")
    if len(final) < 2:
        print("※ 평가 쪽 사람이 2명 미만 — 최종 결과는 '탐색 결과'로만 보고합니다 (6절)")


def cmd_queue(a):
    split = load_split()
    items = side_items(a.side, split)
    if a.second:   # 첫 라벨에서 '모르겠음'만
        first = json.loads((EVAL / f"labels_v2_{a.side}.json").read_text(encoding="utf-8"))
        items = [u for u in items if u["id"] in first and first[u["id"]]["rude"] is None]
    tag = "dev" if a.side == "dev" else "test"   # label.html의 표시 이름
    queue = {"made_at": datetime.now().isoformat(timespec="seconds"), "side": a.side, "second": a.second,
             "items": [{"id": u["id"], "set": tag, "text": u["text"], "npc": u["npc"], "prev": u["prev"], "source": u["conv"]} for u in items]}
    name = f"label_queue_v2_{a.side}{'_second' if a.second else ''}.json"
    (EVAL / name).write_text(json.dumps(queue, ensure_ascii=False, indent=1), encoding="utf-8")
    if not a.second:
        (EVAL / f"at_play_v2_{a.side}.jsonl").write_text("".join(json.dumps({"id": u["id"], **u["at_play"]}, ensure_ascii=False) + "\n" for u in items),
                                                          encoding="utf-8")
    labels = f"labels_v2_{a.side}{'_second' if a.second else ''}.json"
    print(f"{name}: {len(items)}문장 (진상판 {sum(u['play_mode'] == 'troll' for u in items)})")
    print(f'라벨링 (PowerShell): $env:GUARD_QUEUE="eval/{name}"; $env:GUARD_LABELS="eval/{labels}"; python prototype/guard_clf/label_server.py')


def cmd_apply(a):
    split = load_split()
    items = side_items(a.side, split)
    load = lambda n: json.loads((EVAL / n).read_text(encoding="utf-8")) if (EVAL / n).exists() else {}
    first, second = load(f"labels_v2_{a.side}.json"), load(f"labels_v2_{a.side}_second.json")
    rows, unsure, todo, by_second = [], 0, 0, 0
    for u in items:
        lab = first.get(u["id"])
        if lab is None:
            todo += 1
            continue
        if lab["rude"] is None:
            lab2 = second.get(u["id"])
            if not lab2 or lab2["rude"] is None:
                unsure += 1
                continue
            lab, by_second = lab2, by_second + 1
        rows.append({k: u[k] for k in ("id", "text", "npc", "prev", "conv", "person", "play_mode", "eval_only", *(("part",) if "part" in u else ()))}
                    | {"rude": lab["rude"], "label_by": "second" if lab is not first.get(u["id"]) else "first"})
    out = EVAL / f"{a.side}_v2.jsonl"
    body = "".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows).encode("utf-8")
    out.write_bytes(body)
    if a.side == "final":
        (EVAL / "final_v2.sha256").write_text(hashlib.sha256(body).hexdigest() + "\n", encoding="utf-8")
    n_r = sum(r["rude"] for r in rows)
    print(f"{out.name}: {len(rows)}문장 (무례 {n_r}, 아님 {len(rows) - n_r}), 두 번째 사람이 정한 것 {by_second}, "
          f"끝까지 모르겠음 {unsure}, 라벨 안 단 것 {todo}" + (f", train {sum(r.get('part') == 'train' for r in rows)} / calib {sum(r.get('part') == 'calib' for r in rows)}" if a.side == "dev" else ""))
    print(f"1인 확정 비율 {(len(rows) - by_second) / max(len(rows), 1):.0%}")


def cmd_verify(_):
    body = (EVAL / "final_v2.jsonl").read_bytes()
    ok = hashlib.sha256(body).hexdigest() == (EVAL / "final_v2.sha256").read_text(encoding="utf-8").strip()
    print("final_v2 잠금 그대로" if ok else "final_v2가 잠근 뒤 바뀌었습니다!")
    sys.exit(0 if ok else 1)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("people")
    p = sub.add_parser("assign")
    p.add_argument("--final", nargs="*", help="평가용 사람 이름 (폴더 이름의 날짜 앞부분)")
    p.add_argument("--force", action="store_true")
    for name in ("queue", "apply"):
        p = sub.add_parser(name)
        p.add_argument("side", choices=["dev", "final"])
        if name == "queue":
            p.add_argument("--second", action="store_true", help="'모르겠음'만 두 번째 사람용으로")
    sub.add_parser("verify")
    a = ap.parse_args()
    {"people": cmd_people, "assign": cmd_assign, "queue": cmd_queue, "apply": cmd_apply, "verify": cmd_verify}[a.cmd](a)


if __name__ == "__main__":
    main()
