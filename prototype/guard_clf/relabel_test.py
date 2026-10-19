"""잠긴 테스트셋 v1.1 — 라벨 가이드 v1 기준으로 다시 맞추기 (2026-10-19).

    python prototype/guard_clf/relabel_test.py prep <폴더>      에이전트용 블라인드 입력 (문장·NPC·앞 대사만)
    (가이드만 본 새 Claude 에이전트가 <폴더>/agent_labels.json에 라벨)
    python prototype/guard_clf/relabel_test.py queue <폴더>     v1 사람 라벨과 같으면 확정, 갈린 것 + 모르겠음만 판정 대기열로
    GUARD_QUEUE=eval/test_adjudicate_queue_v1_1.json GUARD_LABELS=eval/test_adjudicate_labels_v1_1.json python prototype/guard_clf/label_server.py
    python prototype/guard_clf/relabel_test.py queue2 <폴더>    2차: 가이드 v1.1 라벨(agent2_labels.json)과 갈린 것만 다시 판정
    python prototype/guard_clf/relabel_test.py apply <폴더>     test_locked_v1_1.jsonl 쓰고 잠금
    python prototype/guard_clf/relabel_test.py verify          잠금 확인

10/19에 만든 판의 에이전트 입력·라벨은 eval/relabel_v1_1/에 있다 (apply에 이 폴더를 주면 같은 v1.1이 나옴).

왜: v1 라벨은 가이드가 생기기 전 감각으로 달았다. 사람이 140문장을 다시 다는 대신, 가이드를 적용한 Claude 라벨과
사람 v1 라벨이 같으면 확정하고 갈린 것만 사람이 판정한다 (최종 판단은 사람). 판정할 때 양쪽 라벨·모델 예측은 보여 주지 않는다.
v1(test_locked_v1.jsonl)은 기록으로 남긴다.
"""
import hashlib
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
EVAL = HERE / "eval"
V1 = EVAL / "test_locked_v1.jsonl"
UNSURE = EVAL / "test_unsure_v1.jsonl"
QUEUE = EVAL / "test_adjudicate_queue_v1_1.json"
ADJ = EVAL / "test_adjudicate_labels_v1_1.json"
OUT = EVAL / "test_locked_v1_1.jsonl"
LOCK = EVAL / "test_locked_v1_1.sha256"
UNSURE_OUT = EVAL / "test_unsure_v1_1.jsonl"


def rows() -> list[dict]:
    """v1 테스트 126 + 모르겠음 14. human = v1 사람 라벨 (모르겠음은 None)."""
    out = []
    for l in V1.read_text(encoding="utf-8").splitlines():
        if l.strip():
            x = json.loads(l)
            out.append({**x, "human_v1": x["rude"]})
    for l in UNSURE.read_text(encoding="utf-8").splitlines():
        if l.strip():
            x = json.loads(l)
            out.append({**{k: x[k] for k in ("text", "npc", "prev", "source", "t", "llm_guard_at_play")}, "note": x.get("note", ""), "human_v1": None})
    for i, x in enumerate(out):
        x["id"] = f"y{i}"
    return out


def prep(folder: Path):
    folder.mkdir(parents=True, exist_ok=True)
    items = [{"id": x["id"], "npc": x["npc"], "npc_said_before": x["prev"], "learner_said": x["text"]} for x in rows()]
    (folder / "items.json").write_text(json.dumps(items, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{folder / 'items.json'}: {len(items)}문장")


def queue(folder: Path):
    agent = json.loads((folder / "agent_labels.json").read_text(encoding="utf-8"))
    rs = rows()
    same = [x for x in rs if x["human_v1"] is not None and agent[x["id"]]["rude"] == x["human_v1"]]
    todo = [x for x in rs if x["human_v1"] is None or agent[x["id"]]["rude"] != x["human_v1"]]
    QUEUE.write_text(json.dumps({"items": [{"id": x["id"], "set": "adjudicate", **{k: x[k] for k in ("text", "npc", "prev", "source")}} for x in todo]},
                                ensure_ascii=False, indent=1), encoding="utf-8")
    n_diff = sum(1 for x in todo if x["human_v1"] is not None)
    print(f"확정 {len(same)} · 사람 판정 대기 {len(todo)} (갈림 {n_diff} + v1 모르겠음 {len(todo) - n_diff})")
    print(f"갈린 방향: Claude만 무례 {sum(1 for x in todo if x['human_v1'] == 0)} · 사람 v1만 무례 {sum(1 for x in todo if x['human_v1'] == 1)}")


QUEUE2 = EVAL / "test_adjudicate2_queue_v1_1.json"
ADJ2 = EVAL / "test_adjudicate2_labels_v1_1.json"


def human_round1(folder: Path) -> dict[str, tuple]:
    """1차(가이드 v1) 뒤 사람 라벨: v1 라벨이 Claude와 같으면 그것, 아니면 사람 판정. 값 (라벨 또는 None, 출처)."""
    agent = json.loads((folder / "agent_labels.json").read_text(encoding="utf-8"))
    adj = json.loads(ADJ.read_text(encoding="utf-8")) if ADJ.exists() else {}
    out = {}
    for x in rows():
        if x["human_v1"] is not None and agent[x["id"]]["rude"] == x["human_v1"]:
            out[x["id"]] = (x["human_v1"], "human_v1+claude_guide")
        elif x["id"] in adj:
            out[x["id"]] = (adj[x["id"]]["rude"], "human_adjudicated")
    return out


def queue2(folder: Path):
    """2차: 가이드 v1.1(맞대응 예외를 라벨에서 뺌)로 새 Claude 에이전트가 단 agent2_labels.json과 1차 사람 라벨이 다르거나
    사람이 모르겠음인 것만 다시 판정."""
    agent2 = json.loads((folder / "agent2_labels.json").read_text(encoding="utf-8"))
    h1 = human_round1(folder)
    todo = [x for x in rows() if h1[x["id"]][0] is None or agent2[x["id"]]["rude"] != h1[x["id"]][0]]
    QUEUE2.write_text(json.dumps({"items": [{"id": x["id"], "set": "adjudicate", **{k: x[k] for k in ("text", "npc", "prev", "source")}} for x in todo]},
                                 ensure_ascii=False, indent=1), encoding="utf-8")
    n_diff = sum(1 for x in todo if h1[x["id"]][0] is not None)
    print(f"확정 {len(rows()) - len(todo)} · 다시 판정 {len(todo)} (가이드 v1.1과 갈림 {n_diff} + 모르겠음 {len(todo) - n_diff})")


def apply(folder: Path):
    h1 = human_round1(folder)
    agent2_path = folder / "agent2_labels.json"
    agent2 = json.loads(agent2_path.read_text(encoding="utf-8")) if agent2_path.exists() else None
    adj2 = json.loads(ADJ2.read_text(encoding="utf-8")) if ADJ2.exists() else {}
    test, unsure, todo, changed = [], [], [], 0
    for x in rows():
        if x["id"] not in h1:
            todo.append(x["id"])
            continue
        rude, by = h1[x["id"]]
        if agent2 is not None and (rude is None or agent2[x["id"]]["rude"] != rude):   # 2차 판정 대상
            if x["id"] not in adj2:
                todo.append(x["id"])
                continue
            rude, by = adj2[x["id"]]["rude"], "human_adjudicated_v1_1"
        if rude is None:
            unsure.append({k: x[k] for k in ("text", "npc", "prev", "source", "t", "llm_guard_at_play")})
            continue
        changed += x["human_v1"] is not None and rude != x["human_v1"]
        test.append({**{k: x[k] for k in ("text", "npc", "prev", "source", "t")}, "rude": rude, "label_by": by,
                     "human_v1": x["human_v1"], "llm_guard_at_play": x["llm_guard_at_play"], "split": "test"})
    if todo:
        sys.exit(f"아직 판정 안 한 문장 {len(todo)}개")
    body = "".join(json.dumps(x, ensure_ascii=False) + "\n" for x in test).encode("utf-8")
    OUT.write_bytes(body)
    LOCK.write_text(f"{hashlib.sha256(body).hexdigest()}  {OUT.name}\n", encoding="utf-8")
    UNSURE_OUT.write_text("".join(json.dumps(x, ensure_ascii=False) + "\n" for x in unsure), encoding="utf-8")
    n_r = sum(x["rude"] for x in test)
    added = sum(1 for x in test if x["human_v1"] is None)
    print(f"{OUT.name}: {len(test)}문장 (무례 {n_r}, 아님 {len(test) - n_r}) · v1에서 라벨 바뀜 {changed} · 모르겠음에서 들어옴 {added} · 여전히 모르겠음 {len(unsure)}")
    print(f"잠금: {LOCK.name}")


def verify():
    """v1.1 테스트셋이 잠근 뒤 바뀌지 않았는지 (줄바꿈 차이는 무시)."""
    want = LOCK.read_text(encoding="utf-8").split()[0]
    got = hashlib.sha256(OUT.read_bytes().replace(b"\r\n", b"\n")).hexdigest()
    print("잠금 일치" if want == got else f"잠금 불일치! {got}")
    sys.exit(0 if want == got else 1)


if __name__ == "__main__":
    if sys.argv[1] == "verify":
        verify()
    cmd, folder = sys.argv[1], Path(sys.argv[2])
    {"prep": prep, "queue": queue, "queue2": queue2, "apply": apply}[cmd](folder)
